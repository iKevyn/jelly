import "server-only";
import { one, sql } from "./db";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const KEY_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const cleanKey = (k: unknown) => (typeof k === "string" && KEY_RE.test(k) ? k : null);
export const clip = (v: unknown, len: number) => (typeof v === "string" && v ? v.slice(0, len) : null);

export async function storeByPublicKey(store: unknown, key: unknown) {
  if (typeof store !== "string" || typeof key !== "string") return null;
  return one<{ id: string }>("select id from stores where id = $1 and public_key = $2", [store, key]);
}

/** Parses the value written in the cart: pl1:key:variant:sid:source:assisted */
export function parsePulse(v: string | null | undefined) {
  if (!v || !v.startsWith("pl1:")) return null;
  const [, key, variant, sid, source, assisted] = v.split(":");
  const k = cleanKey(key);
  if (!k) return null;
  return {
    key: k,
    variant: clip(variant, 20),
    sid: clip(sid, 32),
    source: clip(source, 40),
    assisted: (assisted || "").split(",").map(cleanKey).filter(Boolean) as string[],
  };
}

/** Finds a pulse value anywhere in a webhook payload (cart attributes, metadata, notes...). */
export function findPulse(obj: unknown, depth = 0): string | null {
  if (depth > 8 || obj == null) return null;
  if (typeof obj === "string") {
    const m = obj.match(/pl1:[a-z0-9_-]+:[^:\s"]*:[a-z0-9]*:[^:\s"]*:[a-z0-9_,-]*/);
    return m ? m[0] : null;
  }
  if (typeof obj !== "object") return null;
  for (const v of Array.isArray(obj) ? obj : Object.values(obj as object)) {
    const f = findPulse(v, depth + 1);
    if (f) return f;
  }
  return null;
}

const AB_RE = /^[a-z0-9_-]{1,60}:[AB](,[a-z0-9_-]{1,60}:[AB]){0,19}$/;
/** Theme A/B groups written in the cart attribute _ab ("pdp-bio:B,pdp-clareador:A"), anywhere in a webhook payload. */
export function findAb(obj: unknown, depth = 0): string | null {
  if (depth > 8 || obj == null || typeof obj !== "object") return null;
  const o = obj as any;
  for (const v of [(o.name === "_ab" || o.key === "_ab") ? o.value : null, o._ab]) {
    if (typeof v === "string" && AB_RE.test(v.trim())) return v.trim();
  }
  for (const v of Array.isArray(o) ? o : Object.values(o)) {
    const f = findAb(v, depth + 1);
    if (f) return f;
  }
  return null;
}

/** Last click of a session in the 24h before the purchase, used when the cart lost the mark. */
export async function lastClickFor(storeId: string, sid: string, before: Date) {
  return one<{ element_key: string; variant: string | null }>(
    `select element_key, variant from events
     where store_id = $1 and sid = $2 and kind in ('click','lead') and element_key is not null
       and ts <= $3 and ts > $3 - interval '24 hours'
     order by ts desc limit 1`,
    [storeId, sid, before],
  );
}

/** Line item properties that mark an item added by an offer (the theme's upsell snippet writes _oferta). */
const OFFER_PROPS = ["_oferta", "_jelly_offer"];
const isOffer = (v: unknown) => OFFER_PROPS.some((k) => JSON.stringify(v ?? "").includes(`"${k}"`));
const num = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

/**
 * Value of the items that came from an offer (post cart pop-up), not the whole order.
 * Shopify: line_items[].properties [{name:"_oferta"}]. Yampi: items with the same mark anywhere in them.
 * null = the payload has no item list, so we can not tell.
 */
export function offerTotal(platform: string, body: any): number | null {
  if (platform === "shopify") {
    const items = body?.line_items;
    if (!Array.isArray(items)) return null;
    return items
      .filter((i: any) => Array.isArray(i?.properties) && i.properties.some((p: any) => OFFER_PROPS.includes(p?.name)))
      .reduce((a: number, i: any) => a + num(i.price) * num(i.quantity || 1) - num(i.total_discount), 0);
  }
  if (platform === "yampi") {
    const r = body?.resource ?? body;
    const items = Array.isArray(r?.items?.data) ? r.items.data : Array.isArray(r?.items) ? r.items : null;
    if (!items) return null;
    return items
      .filter(isOffer)
      .reduce((a: number, i: any) => a + num(i.price ?? i.price_sale ?? i.value) * num(i.quantity || 1), 0);
  }
  return null;
}

export async function saveOrder(o: {
  store: string; id: string; total: number; ts: Date; via: string; offer?: number | null;
  pulse: ReturnType<typeof parsePulse>; sid?: string | null; source?: string | null; device?: string | null;
  alias?: string | null; ab?: string | null;
}) {
  // The thank you page may know the order by another id (Yampi's internal one). A webhook that
  // carries that alias adopts the thank you page row; a thank you page that arrives later joins it.
  if (o.via === "pixel") {
    const known = await one<{ order_id: string }>("select order_id from orders where store_id = $1 and alias = $2", [o.store, o.id]);
    if (known) o = { ...o, id: known.order_id };
  } else if (o.alias) {
    const px = await one<{ element_key: string | null; variant: string | null; assisted: string[] | null; sid: string | null; source: string | null; device: string | null }>(
      "delete from orders where store_id = $1 and order_id = $2 and via = 'pixel' returning element_key, variant, assisted, sid, source, device",
      [o.store, o.alias],
    );
    if (px && !o.pulse?.key && px.element_key) o = { ...o, pulse: { key: px.element_key, variant: px.variant, sid: px.sid, source: px.source, assisted: px.assisted ?? [] } };
    if (px) o = { ...o, sid: o.sid ?? px.sid, source: o.source ?? px.source, device: o.device ?? px.device };
  }
  let key = o.pulse?.key ?? null;
  let variant = o.pulse?.variant ?? null;
  const sid = o.pulse?.sid ?? o.sid ?? null;
  if (!key && sid) {
    const lc = await lastClickFor(o.store, sid, o.ts);
    if (lc) { key = lc.element_key; variant = lc.variant; }
  }
  // Webhooks are the source of truth for totals; the pixel only fills gaps.
  await sql(
    `insert into orders(store_id, order_id, total, element_key, variant, assisted, sid, source, device, via, ts, alias, offer_total, ab)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     on conflict (store_id, order_id) do update set
       total = case when excluded.via = 'pixel' then orders.total else excluded.total end,
       element_key = coalesce(orders.element_key, excluded.element_key),
       variant = coalesce(orders.variant, excluded.variant),
       assisted = coalesce(orders.assisted, excluded.assisted),
       sid = coalesce(orders.sid, excluded.sid),
       source = coalesce(orders.source, excluded.source),
       via = case when excluded.via = 'pixel' then orders.via else excluded.via end,
       alias = coalesce(orders.alias, excluded.alias),
       offer_total = greatest(orders.offer_total, excluded.offer_total),
       ab = coalesce(orders.ab, excluded.ab)`,
    [o.store, o.id, o.total, key, variant, o.pulse?.assisted ?? null, sid, o.pulse?.source ?? o.source ?? null, o.device ?? null, o.via, o.ts, o.alias ?? null, o.offer ?? null, o.ab ?? null],
  );
  return { key, variant };
}
