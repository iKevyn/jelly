import { createHmac, timingSafeEqual } from "node:crypto";
import { one } from "@/lib/db";
import { findAb, findPulse, offerTotal, parsePulse, saveOrder } from "@/lib/ingest";

/**
 * Order webhooks.
 * Shopify: topic orders/paid  ->  /api/webhooks/shopify/<store>
 * Yampi:   event order.paid   ->  /api/webhooks/yampi/<store>
 * Orders are keyed by the number the customer sees. Yampi creates the Shopify order with the
 * same number, so the Yampi webhook, the Shopify webhook and the thank you page land on one row.
 * Signature: HMAC SHA256 (base64) of the raw body with the store's webhook secret.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/webhooks/[platform]/[store]">) {
  const { platform, store } = await ctx.params;
  const s = await one<{ id: string; webhook_secret: string | null }>("select id, webhook_secret from stores where id = $1", [store]);
  if (!s) return new Response("unknown store", { status: 404 });
  // Webhook created before its secret was saved in the panel: answer 200 (ignored) so the
  // platform does not give up and remove the subscription after repeated failures.
  if (!s.webhook_secret) return new Response("secret not configured, ignored", { status: 202 });

  const raw = await req.text();
  const header =
    platform === "shopify" ? req.headers.get("x-shopify-hmac-sha256")
    : platform === "yampi" ? req.headers.get("x-yampi-hmac-sha256")
    : null;
  if (!header) return new Response("missing signature", { status: 401 });
  const expected = createHmac("sha256", s.webhook_secret).update(raw, "utf8").digest("base64");
  const a = Buffer.from(expected), b = Buffer.from(header);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return new Response("bad signature", { status: 401 });

  let body: any;
  try { body = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }

  let id: string | undefined, total = 0, ts = new Date(), alias: string | null = null;
  if (platform === "shopify") {
    id = body.order_number != null ? String(body.order_number) : body.name ? String(body.name).replace(/^#/, "") : undefined;
    total = Number(body.current_total_price ?? body.total_price ?? 0);
    ts = new Date(body.processed_at ?? body.created_at ?? Date.now());
    // Orders created by Yampi say "Pedido Yampi <id>" in the note: the id the thank you page sends.
    alias = String(body.note ?? "").match(/Pedido Yampi (\d+)/i)?.[1] ?? null;
  } else if (platform === "yampi") {
    const r = body.resource ?? body;
    id = r.number != null ? String(r.number) : r.id != null ? String(r.id) : undefined;
    total = Number(r.value_total ?? r.total ?? r.value ?? 0);
    ts = new Date(r.created_at?.date ?? r.created_at ?? Date.now());
  }
  if (!id) return new Response("no order id", { status: 400 });
  if (Number.isNaN(ts.getTime())) ts = new Date();

  const r = await saveOrder({ store: s.id, id, total: Number.isFinite(total) ? total : 0, ts, via: platform, pulse: parsePulse(findPulse(body)), alias, offer: offerTotal(platform, body), ab: findAb(body) });
  return Response.json({ ok: true, element: r.key });
}
