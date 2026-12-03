import { one } from "@/lib/db";
import { canSeeStore } from "@/lib/dal";

/** ?kind=icon returns the store's square favicon instead of the wide logo. */
export async function GET(req: Request, ctx: RouteContext<"/api/brand/[store]/logo">) {
  const { store } = await ctx.params;
  if (!(await canSeeStore(store))) return new Response("not found", { status: 404 });
  const icon = new URL(req.url).searchParams.get("kind") === "icon";
  const r = await one<{ img: Uint8Array | null }>(`select ${icon ? "brand_icon" : "brand_logo"} img from stores where id = $1`, [store]);
  if (!r?.img) return new Response("not found", { status: 404 });
  return new Response(Buffer.from(r.img), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" } });
}
