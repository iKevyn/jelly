import Link from "next/link";
import TopBar from "@/components/TopBar";
import AutoRefresh from "@/components/AutoRefresh";
import { requireStore } from "@/lib/dal";
import { abTests, type AbGroup, type AbSeg, type AbTest } from "@/lib/ab";
import { brl, fmt, pct } from "@/lib/format";

const MIN = 300; // visits per version before a verdict can be trusted
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const title = (s: string) => s.replace(/[-_]+/g, " ").replace(/\bpdp\b/gi, "PDP").replace(/^\w/, (c) => c.toUpperCase());
const LABEL = { A: "Página atual (A)", B: "Página nova (B)" } as const;

function Verdict({ t }: { t: AbTest }) {
  const v = t.verdict;
  const missing = Math.max(0, MIN - Math.min(t.a.visitors, t.b.visitors));
  const both0 = !t.a.orders && !t.b.orders;
  if (missing > 0 || both0 || !v) {
    return (
      <div className="verdict wait">
        <b>Ainda cedo para decidir</b>
        <p>{missing > 0 ? `Faltam cerca de ${fmt(missing)} visitas em cada versão para a resposta ser confiável.` : "Ainda não houve vendas suficientes nas duas versões."} Deixe o teste rodando.</p>
      </div>
    );
  }
  const win = v.winner as "A" | "B";
  const lift = Math.round(v.lift * 100);
  const conf = Math.round(v.confidence * 100);
  if (v.decided) {
    return (
      <div className="verdict">
        <b>{LABEL[win]} vende {lift}% mais</b>
        <p>Resultado confiável ({conf}% de certeza). {win === "B" ? "Pode colocar a página nova para todos." : "Mantenha a página atual."}</p>
      </div>
    );
  }
  return (
    <div className="verdict wait">
      <b>{LABEL[win]} está na frente por {lift}%</b>
      <p>Mas ainda pode ser sorte ({conf}% de certeza, o ideal é 95%). Deixe rodando mais alguns dias.</p>
    </div>
  );
}

const brl2 = (n: number) => "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rpv = (g: AbGroup) => (g.visitors ? g.revenue / g.visitors : 0);
const SEG_MIN = 30;
const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`; // visits per version in a slice before showing who is ahead

/** Three numbers the CEO reads first: value of each visit, money at stake, how close the answer is. */
function Hero({ t }: { t: AbTest }) {
  const ra = rpv(t.a), rb = rpv(t.b);
  const days = Math.max((new Date(t.last).getTime() - new Date(t.start).getTime()) / 864e5, 1 / 24);
  const minV = Math.min(t.a.visitors, t.b.visitors);
  const progress = Math.min(1, minV / MIN);
  const perDay = Math.min(t.a.visitors, t.b.visitors) / days;
  const daysLeft = perDay > 0 ? Math.ceil((MIN - minV) / perDay) : null;
  const monthVisits = ((t.a.visitors + t.b.visitors) / days) * 30;
  const extra = (rb - ra) * monthVisits;
  const enoughForMoney = minV >= 100 && t.a.orders + t.b.orders >= 10 && days >= 1;
  // Only paint a leader once both pages have some traffic; 1 sale early on is noise.
  const better = minV < SEG_MIN || t.a.orders + t.b.orders < 3 || ra === rb ? null : rb > ra ? "B" : "A";
  return (
    <div className="abhero">
      <div>
        <small>Cada visita gera</small>
        <div className="rpv">
          <span className={better === "A" ? "on" : ""}><em>A</em>{brl2(ra)}</span>
          <span className={better === "B" ? "on" : ""}><em>B</em>{brl2(rb)}</span>
        </div>
        <p>Faturamento dividido pelas visitas de cada página. Junta conversão e ticket num número só.</p>
      </div>
      <div className={enoughForMoney && extra > 0 ? "money" : ""}>
        <small>Se a página nova fosse pra todos</small>
        {enoughForMoney ? (
          <>
            <b className={extra >= 0 ? "up" : "down"}>{extra >= 0 ? "+" : "−"}{brl(Math.abs(extra))}<i>/mês</i></b>
            <p>{t.verdict?.decided ? "Com o volume atual de visitas nesses produtos." : "Estimativa com o volume atual. Ainda pode mudar até o teste fechar."}</p>
          </>
        ) : (
          <>
            <b className="muted">em breve</b>
            <p>Aparece com pelo menos 100 visitas em cada página e 10 vendas no teste.</p>
          </>
        )}
      </div>
      <div>
        <small>Até a resposta final</small>
        <b>{Math.round(progress * 100)}%</b>
        <div className="prog"><i style={{ width: `${Math.max(progress * 100, 2)}%` }} /></div>
        <p>
          {progress >= 1
            ? t.verdict?.decided ? "Visitas suficientes e resultado confiável." : "Visitas suficientes. Falta a diferença ficar clara."
            : days < 0.5 || daysLeft == null ? `${fmt(minV)} de ${MIN} visitas em cada página. A previsão de dias aparece com algumas horas de teste.`
            : `${fmt(minV)} de ${MIN} visitas em cada página. Previsão: cerca de ${daysLeft} ${daysLeft === 1 ? "dia" : "dias"}.`}
        </p>
      </div>
    </div>
  );
}

function SegTable({ title: h, segs }: { title: string; segs: AbSeg[] }) {
  if (!segs.length) return null;
  return (
    <div className="segt">
      <h3>{h}</h3>
      <div className="sr h"><span /><span>Página atual (A)</span><span>Página nova (B)</span><span>Quem vende mais</span></div>
      {segs.map((s) => {
        const ca = s.a.visitors ? s.a.orders / s.a.visitors : 0;
        const cb = s.b.visitors ? s.b.orders / s.b.visitors : 0;
        const few = Math.min(s.a.visitors, s.b.visitors) < SEG_MIN || s.a.orders + s.b.orders < 3;
        const lead = cb === ca ? null : cb > ca ? "B" : "A";
        const lift = lead && Math.min(ca, cb) > 0 ? Math.round((Math.max(ca, cb) / Math.min(ca, cb) - 1) * 100) : null;
        const cell = (g: AbGroup) => (
          <span><b>{g.visitors ? pct(g.orders, g.visitors) : "–"}</b><small>{plural(g.visitors, "visita", "visitas")} · {plural(g.orders, "venda", "vendas")}</small></span>
        );
        return (
          <div className="sr" key={s.dim + s.key}>
            <span className="sk">{s.key}</span>
            {cell(s.a)}
            {cell(s.b)}
            <span>
              {few ? <em className="badge">poucos dados</em>
                : !lead ? <em className="badge">empate</em>
                : <em className={"badge " + (lead === "B" ? "good" : "bad")}>{lead === "B" ? "Nova" : "Atual"}{lift != null ? ` +${lift}%` : ""}</em>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Group({ g, win }: { g: AbGroup; win: boolean }) {
  return (
    <div className={"vv" + (win ? " win" : "")}>
      <b>{LABEL[g.group]}</b>
      <dl style={{ marginTop: 10 }}>
        <dt>Visitas</dt><dd className="num">{fmt(g.visitors)}</dd>
        <dt>Vendas</dt><dd className="num">{fmt(g.orders)}</dd>
        <dt>Conversão</dt><dd className="num">{pct(g.orders, g.visitors)}</dd>
        <dt>Ticket médio</dt><dd className="num">{brl(g.orders ? g.revenue / g.orders : 0)}</dd>
        <dt>Faturou</dt><dd className="num">{brl(g.revenue)}</dd>
      </dl>
    </div>
  );
}

export default async function Testes({ params }: { params: Promise<{ store: string }> }) {
  const { store: id } = await params;
  const { user, store } = await requireStore(id);
  const tests = await abTests(id);
  return (
    <>
      <TopBar user={user} current={id} />
      <main>
        <div className="hello">
          <div><h1>Testes A/B</h1><p>Metade das pessoas vê a <mark>página atual</mark>, metade vê a <mark>página nova</mark>. Aqui você vê qual vende mais.</p></div>
          <div className="spacer" />
          <AutoRefresh />
          <Link href={`/loja/${id}`} className="btn ghost sm">Voltar ao painel</Link>
        </div>
        {!tests.length && (
          <div className="empty">
            <b>Nenhum teste rodando em {store.name}</b>
            Ligue um teste no tema (Configurações do tema, Testes A/B). As primeiras visitas aparecem aqui em poucos minutos.
          </div>
        )}
        {tests.map((t) => {
          const win = t.verdict?.decided && Math.min(t.a.visitors, t.b.visitors) >= MIN ? t.verdict.winner : null;
          return (
            <section className="panel" key={t.name}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
                <h2 style={{ margin: 0 }}>{title(t.name)}</h2>
                <span className="vs">{t.live ? "rodando" : "parado"} · desde {day(t.start)}</span>
              </div>
              <Hero t={t} />
              <Verdict t={t} />
              <div className="abg" style={{ marginTop: 12 }}>
                <Group g={t.a} win={win === "A"} />
                <Group g={t.b} win={win === "B"} />
              </div>
              <div className="segs">
                <SegTable title="Por origem do tráfego" segs={t.segs.filter((s) => s.dim === "origem")} />
                <SegTable title="Por aparelho" segs={t.segs.filter((s) => s.dim === "aparelho")} />
              </div>
            </section>
          );
        })}
      </main>
    </>
  );
}
