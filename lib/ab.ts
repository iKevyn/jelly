import "server-only";
import { sql } from "./db";
import { abVerdict } from "./stats";

export type AbGroup = { group: "A" | "B"; visitors: number; orders: number; revenue: number };
export type AbSeg = { dim: "origem" | "aparelho"; key: string; a: AbGroup; b: AbGroup };
export type AbTest = {
  name: string; start: string; last: string; live: boolean;
  a: AbGroup; b: AbGroup; segs: AbSeg[];
  verdict: ReturnType<typeof abVerdict>;
};

const TRUSTED_O = `(o.via <> 'pixel' or not exists (select 1 from stores st where st.id = o.store_id and st.webhook_secret is not null))`;
const n = (v: unknown) => Number(v) || 0;
// Traffic source buckets the traffic manager thinks in.
const SRC = (c: string) =>
  `case when ${c} is null or ${c} = '' then 'Sem origem' when ${c} ~* '(meta|facebook|instagram|^fb$|^ig$)' then 'Meta' when ${c} ~* '(google|youtube)' then 'Google' when ${c} = 'direto' then 'Direto' else 'Outros' end`;
const DEV = (c: string) => `case when ${c} = 'mobile' then 'Celular' when ${c} = 'desktop' then 'Computador' else 'Sem aparelho' end`;

/**
 * Theme A/B tests, from the first visitor on. Visitors = distinct sessions that landed in a group
 * (events kind 'ab'); orders = orders whose cart attribute _ab says "<test>:<group>", placed after the
 * test started.
 */
export async function abTests(storeId: string): Promise<AbTest[]> {
  const rows = await sql(
    `with ev as materialized (
       select substr(element_key, 4) name, variant g, count(distinct sid)::int visitors, min(ts) start, max(ts) last
       from events where store_id = $1 and kind = 'ab' and variant in ('A','B')
       group by 1, 2),
     st as materialized (select name, min(start) start from ev group by name),
     od as materialized (
       select split_part(x, ':', 1) name, split_part(x, ':', 2) g, count(*)::int orders, coalesce(sum(o.total), 0) revenue
       from orders o cross join lateral unnest(string_to_array(o.ab, ',')) x
       join st on st.name = split_part(x, ':', 1) and o.ts >= st.start
       where o.store_id = $1 and o.ab is not null and ${TRUSTED_O}
       group by 1, 2)
     select ev.name, ev.g, ev.visitors, ev.start, ev.last, coalesce(od.orders, 0) orders, coalesce(od.revenue, 0) revenue
     from ev left join od on od.name = ev.name and od.g = ev.g
     order by ev.name, ev.g`,
    [storeId],
  );
  // Same numbers split by traffic source and device. Orders take the source/device of the order,
  // falling back to the visitor's A/B entry (same session id).
  const segRows = await sql(
    `with ab as materialized (
       select distinct on (sid, substr(element_key, 4)) sid, substr(element_key, 4) name, variant g, source, device, ts
       from events where store_id = $1 and kind = 'ab' and variant in ('A','B')
       order by sid, substr(element_key, 4), ts),
     st as materialized (select name, min(ts) start from ab group by name),
     vis as (select name, g, ${SRC("source")} s, ${DEV("device")} d, count(*)::int visitors from ab group by 1, 2, 3, 4),
     od as (
       select split_part(x, ':', 1) name, split_part(x, ':', 2) g,
         ${SRC("coalesce(o.source, ab.source)")} s, ${DEV("coalesce(o.device, ab.device)")} d,
         count(*)::int orders, coalesce(sum(o.total), 0) revenue
       from orders o cross join lateral unnest(string_to_array(o.ab, ',')) x
       join st on st.name = split_part(x, ':', 1) and o.ts >= st.start
       left join ab on ab.sid = o.sid and ab.name = split_part(x, ':', 1)
       where o.store_id = $1 and o.ab is not null and ${TRUSTED_O}
       group by 1, 2, 3, 4)
     select coalesce(vis.name, od.name) name, coalesce(vis.g, od.g) g, coalesce(vis.s, od.s) s, coalesce(vis.d, od.d) d,
       coalesce(vis.visitors, 0) visitors, coalesce(od.orders, 0) orders, coalesce(od.revenue, 0) revenue
     from vis full join od on od.name = vis.name and od.g = vis.g and od.s = vis.s and od.d = vis.d`,
    [storeId],
  );
  const segsOf = (name: string): AbSeg[] => {
    const acc = new Map<string, AbSeg>();
    for (const r of segRows) {
      if (r.name !== name || (r.g !== "A" && r.g !== "B")) continue;
      for (const [dim, key] of [["origem", r.s], ["aparelho", r.d]] as const) {
        const id = dim + "|" + key;
        const s = acc.get(id) ?? { dim, key, a: { group: "A", visitors: 0, orders: 0, revenue: 0 }, b: { group: "B", visitors: 0, orders: 0, revenue: 0 } };
        const grp = r.g === "A" ? s.a : s.b;
        grp.visitors += n(r.visitors); grp.orders += n(r.orders); grp.revenue += n(r.revenue);
        acc.set(id, s);
      }
    }
    return [...acc.values()].sort((x, y) => y.a.visitors + y.b.visitors - (x.a.visitors + x.b.visitors));
  };

  const by = new Map<string, any[]>();
  for (const r of rows) by.set(r.name, [...(by.get(r.name) ?? []), r]);
  const out: AbTest[] = [];
  for (const [name, rs] of by) {
    const g = (k: "A" | "B"): AbGroup => {
      const r = rs.find((x) => x.g === k);
      return { group: k, visitors: n(r?.visitors), orders: n(r?.orders), revenue: n(r?.revenue) };
    };
    const a = g("A"), b = g("B");
    const last = new Date(Math.max(...rs.map((r) => new Date(r.last).getTime())));
    out.push({
      name,
      start: new Date(Math.min(...rs.map((r) => new Date(r.start).getTime()))).toISOString(),
      last: last.toISOString(),
      live: Date.now() - last.getTime() < 864e5,
      a, b, segs: segsOf(name),
      verdict: abVerdict([a, b].map((x) => ({ variant: x.group, viewed: x.visitors, clicked: 0, orders: x.orders, revenue: x.revenue }))),
    });
  }
  return out.sort((x, y) => Number(y.live) - Number(x.live) || y.last.localeCompare(x.last));
}
