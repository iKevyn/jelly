import { sql } from "@/lib/db";
import { robotOk } from "@/lib/robot";

export async function GET(req: Request) {
  if (!robotOk(req)) return new Response("unauthorized", { status: 401 });
  const rows = await sql(
    `select e.store_id store, e.key, e.selector, coalesce(e.page_url, '/') page_url, s.domain, s.shot_hide_css
     from elements e join stores s on s.id = e.store_id
     where e.active and e.selector is not null order by e.store_id, e.page_url`,
  );
  return Response.json({ elements: rows });
}
