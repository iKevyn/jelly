import { sql } from "@/lib/db";
import { robotOk } from "@/lib/robot";

// Free Neon plan holds ~0.5 GB: raw events are kept for 15 days (enough for "7 dias" plus the
// previous 7 for comparison). Called every night by the worker cron (worker.ts).
export const KEEP_DAYS = 15;
// A/B test entries are one row per visitor per test and a test runs for weeks: keep them longer.
export const KEEP_AB_DAYS = 120;

export async function POST(req: Request) {
  if (!robotOk(req)) return new Response(null, { status: 401 });
  const rows = await sql<{ n: number }>(
    `with d as (delete from events
       where (kind <> 'ab' and ts < now() - make_interval(days => $1)) or (kind = 'ab' and ts < now() - make_interval(days => $2))
       returning 1) select count(*)::int n from d`,
    [KEEP_DAYS, KEEP_AB_DAYS],
  );
  return Response.json({ deleted: rows[0]?.n ?? 0, keepDays: KEEP_DAYS });
}
