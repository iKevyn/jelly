import { sql } from "@/lib/db";
import { robotOk } from "@/lib/robot";

const HEX = /^#[0-9a-f]{6}$/i;

// Body: { store, primary?, accent?, logo?: base64 png, logoBg? }. Skipped when an admin locked the brand.
export async function POST(req: Request) {
  if (!robotOk(req)) return new Response("unauthorized", { status: 401 });
  const b = await req.json();
  if (typeof b.store !== "string") return new Response("bad", { status: 400 });
  const logo = typeof b.logo === "string" ? Buffer.from(b.logo, "base64") : null;
  if (logo && logo.length > 600_000) return new Response("too big", { status: 413 });
  await sql(
    `update stores set
       brand_primary = coalesce($2, brand_primary),
       brand_accent = $3,
       brand_logo = coalesce($4, brand_logo),
       brand_logo_bg = case when $4::bytea is not null then $5 else brand_logo_bg end,
       brand_at = now()
     where id = $1 and not brand_locked`,
    [b.store, HEX.test(b.primary) ? b.primary : null, HEX.test(b.accent) ? b.accent : null, logo, HEX.test(b.logoBg) ? b.logoBg : null],
  );
  return Response.json({ ok: true });
}
