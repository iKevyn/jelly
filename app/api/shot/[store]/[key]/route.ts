import { one } from "@/lib/db";
import { canSeeStore } from "@/lib/dal";

// Screenshots are private: same access rule as the dashboard.
export async function GET(_req: Request, ctx: RouteContext<"/api/shot/[store]/[key]">) {
  const { store, key } = await ctx.params;
  if (!(await canSeeStore(store))) return new Response("not found", { status: 404 });
  const r = await one<{ shot: Uint8Array | null }>("select shot from elements where store_id = $1 and key = $2", [store, key]);
  if (!r?.shot) return new Response("not found", { status: 404 });
  return new Response(Buffer.from(r.shot), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300" } });
}
