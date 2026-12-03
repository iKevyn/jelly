import { sql } from "@/lib/db";
import { robotOk } from "@/lib/robot";

// Body: { store, key, ok, image?: base64 jpeg }
export async function POST(req: Request) {
  if (!robotOk(req)) return new Response("unauthorized", { status: 401 });
  const b = await req.json();
  if (typeof b.store !== "string" || typeof b.key !== "string") return new Response("bad", { status: 400 });
  if (b.ok && typeof b.image === "string") {
    const buf = Buffer.from(b.image, "base64");
    if (buf.length > 1_500_000) return new Response("too big", { status: 413 });
    await sql("update elements set shot = $3, shot_at = now(), shot_ok = true where store_id = $1 and key = $2", [b.store, b.key, buf]);
  } else if (b.ok === null) {
    // On the page but only shows after an action: not a problem, keep the last photo.
    await sql("update elements set shot_at = now(), shot_ok = null where store_id = $1 and key = $2", [b.store, b.key]);
  } else {
    await sql("update elements set shot_at = now(), shot_ok = false where store_id = $1 and key = $2", [b.store, b.key]);
  }
  return Response.json({ ok: true });
}
