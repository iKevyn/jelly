import { sql } from "@/lib/db";
import { CORS, clip, cleanKey, storeByPublicKey } from "@/lib/ingest";

// elig = the element was on the page for this visitor; variant "on" (saw it) or "ctl" (control group, hidden).
// ab = the visitor landed in group A or B of a theme A/B test (element_key "ab-<test>", not an element).
const KINDS = new Set(["pv", "view", "click", "close", "atc", "lead", "elig", "ab"]);
const TYPES = new Set(["popup", "upsell", "secao", "cta"]);

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 20_000) return new Response(null, { status: 413, headers: CORS });
  let b: any;
  try { b = JSON.parse(raw); } catch { return new Response(null, { status: 400, headers: CORS }); }

  const store = await storeByPublicKey(b.s, b.k);
  if (!store) return new Response(null, { status: 403, headers: CORS });
  const sid = clip(b.sid, 32);
  if (!sid || !Array.isArray(b.e)) return new Response(null, { status: 400, headers: CORS });

  const device = b.d === "mobile" || b.d === "desktop" ? b.d : null;
  const source = clip(b.src, 40);
  const path = clip(b.p, 200);
  const now = Date.now();

  const rows: unknown[][] = [];
  const reg = new Map<string, { n: string | null; t: string | null }>();
  for (const e of b.e.slice(0, 50)) {
    if (!Array.isArray(e) || !KINDS.has(e[0])) continue;
    const key = e[0] === "pv" ? null : cleanKey(e[1]);
    if (e[0] === "ab" && (!key?.startsWith("ab-") || (e[2] !== "A" && e[2] !== "B"))) continue;
    if (e[0] !== "pv" && !key) continue;
    const ts = Number(e[3]);
    // Trust the browser clock only for delays up to 12h in the past (batched sends); never in the future.
    const when = new Date(Number.isFinite(ts) && ts <= now && now - ts < 432e5 ? ts : now);
    rows.push([store.id, key, e[0], clip(e[2], 20), sid, device, source, path, when]);
    if (key && e[0] !== "ab") reg.set(key, { n: clip(e[4]?.n, 80), t: TYPES.has(e[4]?.t) ? e[4].t : null });
  }
  if (!rows.length) return new Response(null, { status: 204, headers: CORS });

  // New elements register themselves (capped per store).
  for (const [key, m] of reg) {
    await sql(
      `insert into elements(store_id, key, name, type, location, page_url, last_seen)
       select $1, $2, $3, $4, $5, $5, now()
       where (select count(*) from elements where store_id = $1) < 300
       on conflict (store_id, key) do update set last_seen = now(),
         name = case when elements.name = elements.key and $6::text is not null then $6 else elements.name end`,
      [store.id, key, m.n ?? key, m.t ?? "secao", path, m.n],
    );
  }

  const values = rows.map((_, i) => `($${i * 9 + 1},$${i * 9 + 2},$${i * 9 + 3},$${i * 9 + 4},$${i * 9 + 5},$${i * 9 + 6},$${i * 9 + 7},$${i * 9 + 8},$${i * 9 + 9}::timestamptz)`).join(",");
  await sql(
    `insert into events(store_id, element_key, kind, variant, sid, device, source, path, ts)
     select v.* from (values ${values}) v(store_id, element_key, kind, variant, sid, device, source, path, ts)
     where v.element_key is null or v.kind = 'ab' or exists (select 1 from elements e where e.store_id = v.store_id and e.key = v.element_key)`,
    rows.flat(),
  );
  return new Response(null, { status: 204, headers: CORS });
}
