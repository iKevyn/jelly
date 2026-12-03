import { sql } from "@/lib/db";
import { CORS } from "@/lib/ingest";

// Public: only the selectors the script needs to tag elements, and the share of visitors kept
// without the element (control group). No metrics here.
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("s") ?? "";
  const rows = await sql<{ key: string; selector: string; holdout: number }>(
    "select key, selector, holdout from elements where store_id = $1 and active and selector is not null",
    [s],
  );
  return Response.json({ elements: rows }, { headers: { ...CORS, "Cache-Control": "public, max-age=300" } });
}
