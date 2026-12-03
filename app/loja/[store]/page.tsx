import Link from "next/link";
import TopBar, { Period } from "@/components/TopBar";
import AutoRefresh from "@/components/AutoRefresh";
import StoreView from "./view";
import { requireStore } from "@/lib/dal";
import { alertsFor, elementStats, liveCount, recentActivity, summary } from "@/lib/stats";
import { brl, delta, fmt, parseDays, pct } from "@/lib/format";

export default async function StorePage({ params, searchParams }: PageProps<"/loja/[store]">) {
  const { store: id } = await params;
  const { user, store } = await requireStore(id);
  const days = parseDays((await searchParams).d);
  const [sum, els, alerts, recent, live] = await Promise.all([
    summary(id, days), elementStats(id, days), alertsFor(id), recentActivity(id), liveCount(id),
  ]);
  const dv = delta(sum.viewed, sum.prev.viewed);
  const dr = delta(sum.revenue, sum.prev.revenue);
  const decided = els.filter((e) => e.hold?.decided);
  const proven = { n: decided.length, extra: decided.reduce((a, e) => a + Math.max(0, e.hold!.extra), 0) };
  const period = days === 1 ? "nas últimas 24 horas" : `nos últimos ${days} dias`;

  return (
    <div className="branded">
      <TopBar user={user} current={id} days={days} basePath={`/loja/${id}`} brand={store} />
      <main>
        <div className="hello">
          <div><h1>{store.name}</h1><p>O que cada <mark>pop-up, banner e botão</mark> trouxe {period}.</p></div>
          <div className="spacer" />
          <AutoRefresh />
          <span className="live"><i></i><span className="num">{live}</span> {live === 1 ? "pessoa" : "pessoas"} no site agora</span>
          <Period basePath={`/loja/${id}`} days={days} />
          <Link href={`/loja/${id}/testes`} className="btn ghost sm">Testes A/B</Link>
          <Link href={`/loja/${id}/resumo`} className="btn ghost sm">Resumo da semana</Link>
        </div>

        <div className="story">
          <div className="st"><small>Viram algum elemento</small><b className="num">{fmt(sum.viewed)}</b><span className="vs">{dv ? <><span className={dv.up ? "up" : "down"}>{dv.text}</span> vs período anterior</> : "pessoas diferentes"}</span></div>
          <div className="st"><small>Clicaram</small><b className="num">{fmt(sum.clicked)}</b><span className="vs">{sum.viewed ? `${pct(sum.clicked, sum.viewed)} de quem viu` : "ainda sem dados"}</span></div>
          <div className="st"><small>Compraram</small><b className="num">{fmt(sum.orders)}</b><span className="vs">{sum.clicked ? `${pct(sum.orders, sum.clicked)} de quem clicou` : "ainda sem dados"}</span></div>
          <div className="st money"><small>Vendas que passaram pelos elementos</small><b className="num">{brl(sum.revenue)}</b><span className="vs">{dr && <><span className={dr.up ? "up" : "down"}>{dr.text}</span> · </>}{sum.storeRevenue ? `${pct(sum.revenue, sum.storeRevenue)} do faturamento total` : "aguardando pedidos"}</span></div>
          {proven.n > 0 && (
            <div className="st proven"><small>Venda extra comprovada</small><b className="num">{brl(proven.extra)}</b><span className="vs">grupo de controle em {proven.n} {proven.n === 1 ? "elemento" : "elementos"}</span></div>
          )}
        </div>

        <StoreView
          store={{ id: store.id, domain: store.domain }}
          days={days}
          isAdmin={user.role === "admin"}
          elements={els}
          alerts={alerts}
          recent={recent}
        />
      </main>
    </div>
  );
}
