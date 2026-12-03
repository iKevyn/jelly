import "server-only";
import { sql, one } from "./db";

export type ElementStat = {
  key: string;
  name: string;
  type: string;
  location: string | null;
  page_url: string | null;
  selector: string | null;
  active: boolean;
  last_seen: string | null;
  shot_at: string | null;
  shot_ok: boolean | null;
  has_shot: boolean;
  viewed: number;
  clicked: number;
  carted: number;
  leads: number;
  closed: number;
  orders: number;
  revenue: number;
  /** Upsell only: value of the offer items themselves (not the whole order). null = no item data yet. */
  added: number | null;
  addedOrders: number;
  /** Orders where the element was the last click or helped along the way. */
  assisted: number;
  /** Sales (last click) for every 1000 people who saw it. */
  rpm: number;
  /** Position by rpm among elements of the same type with enough data. */
  rank: number | null;
  rankOf: number;
  /** Share of visitors in the control group (0 = off). */
  holdout: number;
  hold: Holdout | null;
  action: Action;
  actionText: string;
  health: "good" | "warn" | "bad" | "ab" | "off" | "new";
  healthText: string;
  say: string;
};

export type Summary = {
  viewed: number;
  clicked: number;
  orders: number;
  revenue: number;
  storeRevenue: number;
  prev: { viewed: number; revenue: number };
};

export type Holdout = {
  on: { users: number; buyers: number; revenue: number };
  ctl: { users: number; buyers: number; revenue: number };
  /** Extra sales in the period that exist because of the element (can be negative). */
  extra: number;
  lift: number;
  confidence: number;
  decided: boolean;
};
export type Action = "manter" | "testar" | "desligar" | "consertar" | "esperar";
export const MIN_RANK = 300;

export type Alert = { kind: "good" | "warn" | "bad"; label: string; title: string; text: string; key: string };

export type Variant = { variant: string; viewed: number; clicked: number; orders: number; revenue: number };

const n = (v: unknown) => Number(v ?? 0);

// The purchase pixel is public. When a store has a signed webhook, only orders the webhook confirmed count.
const TRUSTED = `(via <> 'pixel' or not exists (select 1 from stores st where st.id = orders.store_id and st.webhook_secret is not null))`;
const TRUSTED_O = `(o.via <> 'pixel' or not exists (select 1 from stores st where st.id = o.store_id and st.webhook_secret is not null))`;

function windowOf(days: number) {
  const to = new Date();
  const from = new Date(to.getTime() - days * 86400_000);
  const prevFrom = new Date(from.getTime() - days * 86400_000);
  return { from, to, prevFrom };
}

export async function liveCount(storeId?: string) {
  const r = await one<{ c: number }>(
    `select count(distinct sid)::int c from events
     where ts > now() - interval '5 minutes' ${storeId ? "and store_id = $1" : ""}`,
    storeId ? [storeId] : [],
  );
  return n(r?.c);
}

export async function summary(storeId: string, days: number): Promise<Summary> {
  const { from, prevFrom } = windowOf(days);
  const ev = await one(
    `select
       count(distinct sid) filter (where kind = 'view' and ts >= $2)::int viewed,
       count(distinct sid) filter (where kind = 'click' and ts >= $2)::int clicked,
       count(distinct sid) filter (where kind = 'view' and ts >= $3 and ts < $2)::int pviewed
     from events where store_id = $1 and ts >= $3 and element_key is not null`,
    [storeId, from, prevFrom],
  );
  const od = await one(
    `select
       count(*) filter (where ts >= $2 and element_key is not null)::int orders,
       coalesce(sum(total) filter (where ts >= $2 and element_key is not null), 0) revenue,
       coalesce(sum(total) filter (where ts >= $2), 0) store_revenue,
       coalesce(sum(total) filter (where ts >= $3 and ts < $2 and element_key is not null), 0) prevenue
     from orders where store_id = $1 and ts >= $3 and ${TRUSTED}`,
    [storeId, from, prevFrom],
  );
  return {
    viewed: n(ev?.viewed),
    clicked: n(ev?.clicked),
    orders: n(od?.orders),
    revenue: n(od?.revenue),
    storeRevenue: n(od?.store_revenue),
    prev: { viewed: n(ev?.pviewed), revenue: n(od?.prevenue) },
  };
}

export async function elementStats(storeId: string, days: number): Promise<ElementStat[]> {
  const { from } = windowOf(days);
  const rows = await sql(
    `with ev as (
       select element_key k,
         count(distinct sid) filter (where kind = 'view')::int viewed,
         count(distinct sid) filter (where kind = 'click')::int clicked,
         count(distinct sid) filter (where kind = 'atc')::int carted,
         count(distinct sid) filter (where kind = 'lead')::int leads,
         count(distinct sid) filter (where kind = 'close')::int closed
       from events where store_id = $1 and ts >= $2 and element_key is not null
       group by element_key),
     od as (
       select element_key k, count(*)::int orders, coalesce(sum(total), 0) revenue
       from orders where store_id = $1 and ts >= $2 and element_key is not null and ${TRUSTED}
       group by element_key),
     ofr as (
       select u.k, coalesce(sum(o.offer_total), 0) added, count(*)::int n
       from orders o
       cross join lateral (select distinct x k from unnest(array[o.element_key] || coalesce(o.assisted, '{}'::text[])) x where x is not null) u
       where o.store_id = $1 and o.ts >= $2 and o.offer_total > 0 and ${TRUSTED_O}
       group by u.k),
     known as (select count(*)::int c from orders where store_id = $1 and ts >= $2 and offer_total is not null),
     part as (
       select u.k, count(*)::int n
       from orders o
       cross join lateral (select distinct x k from unnest(array[o.element_key] || coalesce(o.assisted, '{}'::text[])) x where x is not null) u
       where o.store_id = $1 and o.ts >= $2 and ${TRUSTED_O}
       group by u.k)
     select e.key, e.name, e.type, e.location, e.page_url, e.selector, e.active,
       e.last_seen, e.shot_at, e.shot_ok, (e.shot is not null) has_shot,
       coalesce(ev.viewed, 0) viewed, coalesce(ev.clicked, 0) clicked, coalesce(ev.carted, 0) carted,
       coalesce(ev.leads, 0) leads, coalesce(ev.closed, 0) closed,
       coalesce(od.orders, 0) orders, coalesce(od.revenue, 0) revenue,
       case when e.type = 'upsell' and (select c from known) > 0 then coalesce(ofr.added, 0) end added,
       coalesce(ofr.n, 0) added_orders, coalesce(part.n, 0) assisted, e.holdout
     from elements e
     left join ev on ev.k = e.key
     left join od on od.k = e.key
     left join ofr on ofr.k = e.key
     left join part on part.k = e.key
     where e.store_id = $1`,
    [storeId, from],
  );
  const alerts = await alertsFor(storeId);
  const byKey = new Map(alerts.map((a) => [a.key, a]));
  const abKeys = new Set((await abElements(storeId, days)).map((r) => r.key));
  const holds = await holdoutResults(storeId, days);

  const list = rows.map((r) => {
    const s = {
      ...r,
      viewed: n(r.viewed), clicked: n(r.clicked), carted: n(r.carted), leads: n(r.leads),
      closed: n(r.closed), orders: n(r.orders), revenue: n(r.revenue),
      added: r.added == null ? null : n(r.added), addedOrders: n(r.added_orders),
      assisted: n(r.assisted), holdout: n(r.holdout), hold: holds.get(r.key) ?? null,
      rpm: n(r.viewed) ? (n(r.revenue) / n(r.viewed)) * 1000 : 0, rank: null, rankOf: 0,
      action: "esperar", actionText: "",
    } as ElementStat;
    const a = byKey.get(s.key);
    if (!s.active) Object.assign(s, { health: "off", healthText: "Desligado", say: "Desligado no painel." });
    else if (a?.kind === "bad") Object.assign(s, { health: "bad", healthText: a.label, say: a.text });
    else if (a?.kind === "warn") Object.assign(s, { health: "warn", healthText: a.label, say: a.text });
    else if (abKeys.has(s.key)) Object.assign(s, { health: "ab", healthText: "Teste A/B", say: a?.text ?? "Teste rodando. Ainda sem vencedor." });
    else if (s.viewed < 30) Object.assign(s, { health: "new", healthText: "Coletando", say: "Juntando dados. Precisa de mais visitas para avaliar." });
    else Object.assign(s, { health: "good", healthText: "Indo bem", say: goodSay(s) });
    return s;
  });

  // Ranking inside each type (pop-ups against pop-ups...), by sales per 1000 viewers.
  for (const type of new Set(list.map((e) => e.type))) {
    const ranked = list.filter((e) => e.type === type && e.active && e.viewed >= MIN_RANK).sort((a, b) => b.rpm - a.rpm);
    ranked.forEach((e, i) => { e.rank = i + 1; e.rankOf = ranked.length; });
  }
  for (const e of list) Object.assign(e, recommend(e, list));
  return list;
}

/** One clear next step per element, with the reason in plain words. */
function recommend(e: ElementStat, all: ElementStat[]): { action: Action; actionText: string } {
  const brlS = (v: number) => "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
  if (!e.active) return { action: "esperar", actionText: "Desligado no painel." };
  if (e.health === "bad") return { action: "consertar", actionText: e.say };
  if (e.hold?.decided) {
    return e.hold.extra > 0
      ? { action: "manter", actionText: `Comprovado: gera ${brlS(e.hold.extra)} a mais no período.` }
      : { action: "desligar", actionText: `Quem não viu comprou mais. Sem ele a loja venderia ${brlS(e.hold.extra)} a mais.` };
  }
  if (e.viewed < MIN_RANK) return { action: "esperar", actionText: "Ainda juntando dados para comparar." };
  const peers = all.filter((x) => x.type === e.type && x.rank != null);
  if (e.rank != null && peers.length >= 3) {
    const med = [...peers].sort((a, b) => a.rpm - b.rpm)[Math.floor(peers.length / 2)].rpm;
    if (e.rank === peers.length && e.rpm < med * 0.5) {
      return { action: "testar", actionText: `Último entre ${peers.length}: vende menos da metade da média do grupo. Vale testar outra versão.` };
    }
  }
  if (e.health === "warn") return { action: "testar", actionText: e.say };
  if (e.hold && !e.hold.decided) return { action: "esperar", actionText: "Grupo de controle rodando. Ainda sem resposta segura." };
  if (e.rank === 1 && (peers.length ?? 0) >= 2) return { action: "manter", actionText: `O que mais vende entre ${peers.length} do mesmo tipo.` };
  return { action: "manter", actionText: e.say };
}

/** Control group results: visitors who could see the element against those who could not. */
export async function holdoutResults(storeId: string, days: number, key?: string) {
  const { from } = windowOf(days);
  const rows = await sql(
    `with el as materialized (
       select element_key k, sid, min(ts) ts, min(variant) g
       from events
       where store_id = $1 and kind = 'elig' and ts >= $2 ${key ? "and element_key = $3" : ""}
       group by element_key, sid
       having count(distinct variant) = 1),
     od as materialized (
       select o.sid, o.ts, o.total from orders o
       where o.store_id = $1 and o.sid is not null and o.ts >= $2 and ${TRUSTED_O}),
     buy as materialized (
       select el.k, el.sid, count(*)::int n, coalesce(sum(od.total), 0) rev
       from el join od on od.sid = el.sid and od.ts >= el.ts
       group by el.k, el.sid)
     select el.k, el.g, count(*)::int users, count(buy.sid)::int buyers, coalesce(sum(buy.rev), 0) rev
     from el left join buy on buy.k = el.k and buy.sid = el.sid
     group by el.k, el.g`,
    key ? [storeId, from, key] : [storeId, from],
  );
  const by = new Map<string, Holdout>();
  for (const r of rows) {
    const h = by.get(r.k) ?? { on: { users: 0, buyers: 0, revenue: 0 }, ctl: { users: 0, buyers: 0, revenue: 0 }, extra: 0, lift: 0, confidence: 0, decided: false };
    const g = r.g === "ctl" ? h.ctl : h.on;
    g.users = n(r.users); g.buyers = n(r.buyers); g.revenue = n(r.rev);
    by.set(r.k, h);
  }
  for (const h of by.values()) {
    const rOn = h.on.users ? h.on.revenue / h.on.users : 0;
    const rCtl = h.ctl.users ? h.ctl.revenue / h.ctl.users : 0;
    h.extra = (rOn - rCtl) * h.on.users;
    const cOn = h.on.buyers / Math.max(h.on.users, 1), cCtl = h.ctl.buyers / Math.max(h.ctl.users, 1);
    h.lift = cCtl ? (cOn - cCtl) / cCtl : 0;
    const p = (h.on.buyers + h.ctl.buyers) / Math.max(h.on.users + h.ctl.users, 1);
    const se = Math.sqrt(p * (1 - p) * (1 / Math.max(h.on.users, 1) + 1 / Math.max(h.ctl.users, 1)));
    h.confidence = se ? Math.min(0.99, Math.max(0, normalCdf(Math.abs(cOn - cCtl) / se) * 2 - 1)) : 0;
    h.decided = h.ctl.users >= 300 && h.on.users >= 300 && h.confidence >= 0.95;
  }
  return by;
}

/** Median across all stores, per element type (only elements with enough data). */
export async function benchmarks(days: number) {
  const { from } = windowOf(days);
  const rows = await sql(
    `with ev as (
       select store_id, element_key k,
         count(distinct sid) filter (where kind = 'view')::int viewed,
         count(distinct sid) filter (where kind = 'click')::int clicked
       from events where ts >= $1 and element_key is not null group by 1, 2),
     od as (
       select store_id, element_key k, coalesce(sum(total), 0) revenue
       from orders where ts >= $1 and element_key is not null and ${TRUSTED} group by 1, 2)
     select e.type,
       percentile_cont(0.5) within group (order by coalesce(od.revenue, 0) * 1000.0 / ev.viewed) rpm,
       percentile_cont(0.5) within group (order by ev.clicked * 1.0 / ev.viewed) ctr,
       count(*)::int n, count(distinct ev.store_id)::int stores
     from ev
     join elements e on e.store_id = ev.store_id and e.key = ev.k and e.active
     left join od on od.store_id = ev.store_id and od.k = ev.k
     where ev.viewed >= ${MIN_RANK}
     group by e.type`,
    [from],
  );
  return Object.fromEntries(rows.map((r) => [r.type, { rpm: n(r.rpm), ctr: n(r.ctr), n: n(r.n), stores: n(r.stores) }])) as Record<string, { rpm: number; ctr: number; n: number; stores: number }>;
}

function goodSay(s: ElementStat) {
  if (s.leads > 0) return `${s.leads.toLocaleString("pt-BR")} contatos novos no período.`;
  if (s.orders > 0) return `Valor médio de R$ ${Math.round(s.revenue / s.orders).toLocaleString("pt-BR")} por pedido.`;
  if (s.clicked > 0) return `${Math.round((s.clicked / Math.max(s.viewed, 1)) * 100)}% de quem viu clicou.`;
  return "Estável. Nada a fazer.";
}

async function abElements(storeId: string, days: number) {
  const { from } = windowOf(days);
  return sql<{ key: string }>(
    `select element_key key from events
     where store_id = $1 and ts >= $2 and kind = 'view' and variant is not null and element_key is not null
     group by element_key having count(distinct variant) > 1`,
    [storeId, from],
  );
}

export async function variants(storeId: string, key: string, days: number): Promise<Variant[]> {
  const { from } = windowOf(days);
  const rows = await sql(
    `with ev as (
       select variant v,
         count(distinct sid) filter (where kind = 'view')::int viewed,
         count(distinct sid) filter (where kind = 'click')::int clicked
       from events where store_id = $1 and element_key = $2 and ts >= $3 and variant is not null
       group by variant),
     od as (
       select variant v, count(*)::int orders, coalesce(sum(total), 0) revenue
       from orders where store_id = $1 and element_key = $2 and ts >= $3 and variant is not null and ${TRUSTED}
       group by variant)
     select ev.v variant, ev.viewed, ev.clicked, coalesce(od.orders, 0) orders, coalesce(od.revenue, 0) revenue
     from ev left join od on od.v = ev.v order by ev.v`,
    [storeId, key, from],
  );
  return rows.map((r) => ({ variant: r.variant, viewed: n(r.viewed), clicked: n(r.clicked), orders: n(r.orders), revenue: n(r.revenue) }));
}

/** Two proportion z test on purchases per viewer. Returns winner and confidence (0..1). */
export function abVerdict(vs: Variant[]) {
  if (vs.length < 2) return null;
  const [a, b] = [...vs].sort((x, y) => y.orders / Math.max(y.viewed, 1) - x.orders / Math.max(x.viewed, 1));
  const p1 = a.orders / Math.max(a.viewed, 1);
  const p2 = b.orders / Math.max(b.viewed, 1);
  const p = (a.orders + b.orders) / Math.max(a.viewed + b.viewed, 1);
  const se = Math.sqrt(p * (1 - p) * (1 / Math.max(a.viewed, 1) + 1 / Math.max(b.viewed, 1)));
  const z = se ? (p1 - p2) / se : 0;
  const confidence = normalCdf(z) * 2 - 1;
  const lift = p2 ? (p1 - p2) / p2 : 0;
  const enough = a.viewed >= 300 && b.viewed >= 300;
  return { winner: a.variant, loser: b.variant, lift, confidence: Math.min(0.99, Math.max(0, confidence)), decided: enough && confidence >= 0.95 };
}

function normalCdf(z: number) {
  // Abramowitz and Stegun approximation
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

/** Rules that produce the "Precisa da sua atenção" cards. */
export async function alertsFor(storeId: string): Promise<Alert[]> {
  const out: Alert[] = [];
  const names = new Map(
    (await sql<{ key: string; name: string }>("select key, name from elements where store_id = $1 and active", [storeId])).map((r) => [r.key, r.name]),
  );

  // Stopped showing or stopped getting clicks in the last 3 hours, compared with the 24 hours before.
  const recent = await sql(
    `select element_key k,
       count(*) filter (where kind = 'view' and ts > now() - interval '3 hours')::int v3,
       count(*) filter (where kind = 'click' and ts > now() - interval '3 hours')::int c3,
       count(*) filter (where kind = 'view' and ts <= now() - interval '3 hours')::int v24,
       count(*) filter (where kind = 'click' and ts <= now() - interval '3 hours')::int c24
     from events where store_id = $1 and element_key is not null and ts > now() - interval '27 hours'
     group by element_key`,
    [storeId],
  );
  for (const r of recent) {
    const name = names.get(r.k);
    if (!name) continue;
    const v3 = n(r.v3), c3 = n(r.c3), v24 = n(r.v24), c24 = n(r.c24);
    if (v24 >= 40 && v3 === 0) {
      out.push({ kind: "bad", label: "Parou", key: r.k, title: `${name} parou de aparecer`, text: "Nenhuma visualização nas últimas 3 horas. Antes aparecia normalmente." });
    } else if (v3 >= 40 && c3 === 0 && c24 / Math.max(v24, 1) >= 0.02) {
      out.push({ kind: "bad", label: "Sem cliques", key: r.k, title: `Ninguém clica em ${name} há 3 horas`, text: "Continua aparecendo, mas os cliques zeraram. Pode ter algo por cima ou o botão quebrou." });
    }
  }

  // Click rate dropping: last 3 days against the 7 days before.
  const trend = await sql(
    `select element_key k,
       count(distinct sid) filter (where kind = 'view' and ts > now() - interval '3 days')::int v_new,
       count(distinct sid) filter (where kind = 'click' and ts > now() - interval '3 days')::int c_new,
       count(distinct sid) filter (where kind = 'view' and ts <= now() - interval '3 days')::int v_old,
       count(distinct sid) filter (where kind = 'click' and ts <= now() - interval '3 days')::int c_old
     from events where store_id = $1 and element_key is not null and ts > now() - interval '10 days'
     group by element_key`,
    [storeId],
  );
  for (const r of trend) {
    const name = names.get(r.k);
    if (!name || out.some((a) => a.key === r.k)) continue;
    const vn = n(r.v_new), vo = n(r.v_old);
    if (vn < 200 || vo < 200) continue;
    const rn = n(r.c_new) / vn, ro = n(r.c_old) / vo;
    if (ro > 0 && rn < ro * 0.7) {
      const drop = Math.round((1 - rn / ro) * 100);
      out.push({ kind: "warn", label: "Caindo", key: r.k, title: `Menos gente clicando em ${name}`, text: `Cliques caíram ${drop}% nos últimos 3 dias.` });
    }
  }

  // A/B tests with a clear winner.
  for (const { key } of await abElements(storeId, 14)) {
    const name = names.get(key);
    if (!name) continue;
    const v = abVerdict(await variants(storeId, key, 14));
    if (v?.decided && v.lift > 0) {
      out.push({ kind: "good", label: "Teste decidido", key, title: `Versão ${v.winner} de ${name} vende ${Math.round(v.lift * 100)}% mais`, text: `Com ${Math.round(v.confidence * 100)}% de certeza.` });
    }
  }

  // Screenshot robot could not find the element today.
  const missing = await sql(
    `select key from elements where store_id = $1 and active and shot_ok = false and shot_at > now() - interval '1 day'`,
    [storeId],
  );
  for (const r of missing) {
    const name = names.get(r.key);
    if (!name || out.some((a) => a.key === r.key)) continue;
    out.push({ kind: "warn", label: "Sumiu", key: r.key, title: `${name} não apareceu no site hoje`, text: "O robô dos prints não encontrou o elemento na página. Vale conferir se está ligado." });
  }

  const order = { bad: 0, good: 1, warn: 2 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}

export async function elementDetail(storeId: string, key: string, days: number) {
  const { from } = windowOf(days);
  const devices = await sql(
    `select coalesce(device, 'outro') d, count(distinct sid)::int c from events
     where store_id = $1 and element_key = $2 and kind = 'view' and ts >= $3 group by 1 order by 2 desc`,
    [storeId, key, from],
  );
  const sources = await sql(
    `select coalesce(source, 'direto') s, count(*)::int c from orders
     where store_id = $1 and element_key = $2 and ts >= $3 and ${TRUSTED} group by 1 order by 2 desc limit 5`,
    [storeId, key, from],
  );
  const vs = await variants(storeId, key, days);
  // Pop-up cost: closed it and did not open another page in the next 30 minutes.
  const exit = await one(
    `with c as materialized (select sid, min(ts) ts from events where store_id = $1 and element_key = $2 and kind = 'close' and ts >= $3 group by sid),
     stayed as materialized (
       select distinct c.sid from c
       join events p on p.store_id = $1 and p.kind = 'pv' and p.ts >= $3 and p.sid = c.sid
         and p.ts > c.ts and p.ts < c.ts + interval '30 minutes')
     select (select count(*) from c)::int closed, ((select count(*) from c) - (select count(*) from stayed))::int left_site`,
    [storeId, key, from],
  );
  // Contacts left in the element that turned into a purchase within 30 days (same device).
  const leads = await one(
    `with l as materialized (select sid, min(ts) ts from events where store_id = $1 and element_key = $2 and kind = 'lead' and ts >= $3 group by sid),
     od as materialized (select o.sid, o.ts from orders o where o.store_id = $1 and o.sid is not null and o.ts >= $3 and ${TRUSTED_O}),
     b as materialized (select distinct l.sid from l join od on od.sid = l.sid and od.ts >= l.ts and od.ts < l.ts + interval '30 days')
     select (select count(*) from l)::int leads, (select count(*) from b)::int bought`,
    [storeId, key, from],
  );
  // Upsell: average order with and without offer items.
  const aov = await one(
    `select avg(total) filter (where offer_total > 0) with_offer, avg(total) filter (where offer_total = 0) without_offer,
       count(*) filter (where offer_total > 0)::int n_with
     from orders where store_id = $1 and ts >= $2 and offer_total is not null and ${TRUSTED}`,
    [storeId, from],
  );
  const bench = (await benchmarks(days));
  const hold = (await holdoutResults(storeId, days, key)).get(key) ?? null;
  return {
    exit: { closed: n(exit?.closed), left: n(exit?.left_site) },
    leads: { leads: n(leads?.leads), bought: n(leads?.bought) },
    aov: { withOffer: n(aov?.with_offer), withoutOffer: n(aov?.without_offer), nWith: n(aov?.n_with) },
    bench,
    hold,
    devices: devices.map((r) => ({ label: r.d, count: n(r.c) })),
    sources: sources.map((r) => ({ label: r.s, count: n(r.c) })),
    variants: vs,
    verdict: abVerdict(vs),
  };
}

export async function recentActivity(storeId: string) {
  const ev = await sql(
    `select e.kind, e.element_key, el.name, e.device, e.source, e.ts from events e
     left join elements el on el.store_id = e.store_id and el.key = e.element_key
     where e.store_id = $1 and e.kind in ('click','atc','lead') and e.ts > now() - interval '1 day'
     order by e.ts desc limit 6`,
    [storeId],
  );
  const od = await sql(
    `select o.total, o.element_key, el.name, o.source, o.ts from orders o
     left join elements el on el.store_id = o.store_id and el.key = o.element_key
     where o.store_id = $1 and o.ts > now() - interval '1 day' and ${TRUSTED_O} order by o.ts desc limit 4`,
    [storeId],
  );
  const items = [
    ...ev.map((r) => ({ kind: r.kind as string, name: (r.name ?? r.element_key) as string, extra: [r.device === "mobile" ? "celular" : r.device === "desktop" ? "computador" : null, r.source].filter(Boolean).join(" · "), ts: new Date(r.ts).toISOString(), total: 0 })),
    ...od.map((r) => ({ kind: "order", name: (r.name ?? "") as string, extra: r.source ?? "", ts: new Date(r.ts).toISOString(), total: n(r.total) })),
  ];
  return items.sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 6);
}

export async function storesOverview(days: number) {
  const { from, prevFrom } = windowOf(days);
  const rows = await sql(
    `select s.id, s.name, s.platform, s.color, (s.brand_icon is not null) has_icon, s.brand_at::text brand_at,
       (select count(*)::int from elements e where e.store_id = s.id and e.active) elements,
       (select count(distinct sid)::int from events ev where ev.store_id = s.id and ev.ts > now() - interval '5 minutes') live,
       (select coalesce(sum(total), 0) from orders o where o.store_id = s.id and o.element_key is not null and o.ts >= $1 and ${TRUSTED_O}) revenue,
       (select coalesce(sum(total), 0) from orders o where o.store_id = s.id and o.element_key is not null and o.ts >= $2 and o.ts < $1 and ${TRUSTED_O}) prev
     from stores s order by s.name`,
    [from, prevFrom],
  );
  const out = [];
  for (const r of rows) {
    const alerts = await alertsFor(r.id);
    out.push({
      id: r.id as string, name: r.name as string, platform: r.platform as string, color: r.color as string,
      has_icon: !!r.has_icon, brand_at: (r.brand_at as string | null) ?? null,
      elements: n(r.elements), live: n(r.live), revenue: n(r.revenue), prev: n(r.prev),
      problems: alerts.filter((a) => a.kind !== "good").length,
      worst: alerts.some((a) => a.kind === "bad") ? "bad" : "warn",
      firstProblem: alerts.find((a) => a.kind !== "good")?.label ?? null,
    });
  }
  return out;
}
