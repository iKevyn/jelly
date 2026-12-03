import Link from "next/link";
import TopBar, { Period } from "@/components/TopBar";
import StoreIcon from "@/components/StoreIcon";
import AutoRefresh from "@/components/AutoRefresh";
import { requireAdmin } from "@/lib/dal";
import { liveCount, storesOverview } from "@/lib/stats";
import { brl, delta, parseDays } from "@/lib/format";

export default async function AdminHome({ searchParams }: PageProps<"/admin">) {
  const user = await requireAdmin();
  const days = parseDays((await searchParams).d);
  const [stores, live] = await Promise.all([storesOverview(days), liveCount()]);
  const total = stores.reduce((a, s) => a + s.revenue, 0);
  const prev = stores.reduce((a, s) => a + s.prev, 0);
  const d = delta(total, prev);
  const problems = stores.reduce((a, s) => a + s.problems, 0);

  return (
    <>
      <TopBar user={user} days={days} basePath="/admin" />
      <main>
        <div className="hello">
          <div><h1>Todas as lojas</h1><p>Como os elementos estão <mark>vendendo</mark> em cada cliente.</p></div>
          <div className="spacer" />
          <AutoRefresh />
          <span className="live"><i></i><span className="num">{live}</span> {live === 1 ? "pessoa nos sites" : "pessoas nos sites"} agora</span>
          <Period basePath="/admin" days={days} />
        </div>
        <div className="sum">
          <div><small>Vendas que passaram pelos elementos</small><b className="num">{brl(total)}</b>{d && <><span className={d.up ? "up" : "down"}>{d.text}</span> <span className="help">vs período anterior</span></>}</div>
          <div><small>Elementos no ar</small><b className="num">{stores.reduce((a, s) => a + s.elements, 0)}</b><span className="help">em {stores.length} {stores.length === 1 ? "loja" : "lojas"}</span></div>
          <div><small>Precisam de atenção</small><b className="num" style={{ color: problems ? "var(--bad)" : undefined }}>{problems}</b><span className="help">{problems ? "veja na lista abaixo" : "tudo certo"}</span></div>
        </div>
        {stores.length === 0 ? (
          <div className="empty"><b>Nenhuma loja ainda</b>Cadastre a primeira em <Link href="/admin/lojas" style={{ color: "var(--accent)" }}>Lojas e instalação</Link>.</div>
        ) : (
          <div className="tbl">
            <div className="tr h"><span>Loja</span><span>Agora</span><span>Faturou</span><span className="hide">vs período anterior</span><span className="hide">Situação</span><span></span></div>
            {stores.map((s) => {
              const dd = delta(s.revenue, s.prev);
              return (
                <Link key={s.id} href={`/loja/${s.id}?d=${days}`} className="tr r">
                  <div className="store"><StoreIcon s={s} size={36} /><div><b>{s.name}</b><small>{s.platform} · {s.elements} elementos</small></div></div>
                  <span className="num">{s.live} {s.live === 1 ? "pessoa" : "pessoas"}</span>
                  <b className="num">{brl(s.revenue)}</b>
                  <span className={"hide " + (dd ? (dd.up ? "up" : "down") : "help")}>{dd ? dd.text : "sem base"}</span>
                  <span className="hide"><span className={"badge " + (s.problems ? s.worst : "good")}>{s.problems ? (s.problems === 1 ? `1 aviso: ${s.firstProblem?.toLowerCase()}` : `${s.problems} avisos`) : "Tudo certo"}</span></span>
                  <span className="go">›</span>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
