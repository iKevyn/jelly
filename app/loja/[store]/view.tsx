"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import type { Alert, ElementStat } from "@/lib/stats";
import { brl, fmt, pct, short, TYPE_LABEL } from "@/lib/format";
import Glyph from "@/components/Glyph";
import Tip from "@/components/Tip";
import { loadDetail } from "./actions";

type Recent = { kind: string; name: string; extra: string; ts: string; total: number };
type Detail = Awaited<ReturnType<typeof loadDetail>>;

const SORTS = {
  rpm: { label: "ranking justo (a cada mil que viram)", fn: (e: ElementStat) => (e.rank == null ? -1 : e.rpm) },
  rev: { label: "quem mais vendeu", fn: (e: ElementStat) => e.revenue },
  view: { label: "mais vistos", fn: (e: ElementStat) => e.viewed },
  conv: { label: "melhor conversão", fn: (e: ElementStat) => (e.viewed ? e.orders / e.viewed : 0) },
};

const TYPE_ONE: Record<string, [string, string]> = { popup: ["pop-up", "pop-ups"], upsell: ["upsell", "upsells"], secao: ["seção", "seções"], cta: ["botão", "botões"] };
const ACTION: Record<string, string> = { manter: "Manter", testar: "Testar outra versão", desligar: "Desligar", consertar: "Consertar", esperar: "Aguardar dados" };
const rankText = (e: ElementStat) => (e.rank == null || e.rankOf < 2 ? null : `${e.rank}º de ${e.rankOf} ${TYPE_ONE[e.type]?.[e.rankOf === 1 ? 0 : 1] ?? ""}`);

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  return `há ${Math.floor(s / 3600)} h`;
}
const shotTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "";

export default function StoreView({ store, days, isAdmin, elements, alerts, recent }: {
  store: { id: string; domain: string }; days: number; isAdmin: boolean;
  elements: ElementStat[]; alerts: Alert[]; recent: Recent[];
}) {
  const [type, setType] = useState("all");
  const [sort, setSort] = useState<keyof typeof SORTS>("rpm");
  const [open, setOpen] = useState<string | null>(null);

  const types = useMemo(() => Object.keys(TYPE_LABEL).filter((t) => elements.some((e) => e.type === t)), [elements]);
  const list = useMemo(
    () => elements.filter((e) => type === "all" || e.type === type).sort((a, b) => Number(b.active) - Number(a.active) || SORTS[sort].fn(b) - SORTS[sort].fn(a)),
    [elements, type, sort],
  );
  const current = elements.find((e) => e.key === open) ?? null;

  if (!elements.length) {
    return (
      <div className="empty">
        <b>Ainda não chegou nenhum dado</b>
        Assim que o script estiver no tema e alguém visitar a loja, os elementos aparecem aqui sozinhos.
      </div>
    );
  }

  return (
    <>
      {alerts.length > 0 && (
        <>
          <h2>Precisa da sua atenção <span className="count">{alerts.length}</span></h2>
          <div className="todo">
            {alerts.slice(0, 3).map((a) => (
              <div key={a.key + a.label} className={"task " + a.kind}>
                <span className="k">{a.label}</span>
                <b>{a.title}</b>
                <p>{a.text}</p>
                <button className="act" onClick={() => setOpen(a.key)}>Ver detalhes →</button>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="elhead">
        <h2>Elementos</h2>
        <div className="chips" role="group" aria-label="Filtrar por tipo">
          <button className={"chip " + (type === "all" ? "on" : "")} onClick={() => setType("all")}>Todos</button>
          {types.map((t) => (
            <button key={t} className={"chip " + (type === t ? "on" : "")} onClick={() => setType(t)}>{TYPE_LABEL[t]}</button>
          ))}
        </div>
        <div className="spacer" />
        <label className="sort">Ordenar por{" "}
          <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}>
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
      </div>

      <Tip id="els">Clique num elemento para ver o print, as versões e de onde vieram as compras.</Tip>
      <div className="els">
        {list.map((e) => (
          <button key={e.key} className={"ec " + (e.active ? "" : "off")} data-type={e.type} onClick={() => setOpen(e.key)}>
            <div className="pvw-wrap">
              <Preview store={store.id} e={e} />
              {rankText(e) && <span className={"rank" + (e.rank === 1 ? " top" : "")}>{rankText(e)}</span>}
              {e.holdout > 0 && <span className="holdtag">Grupo de controle {e.holdout}%</span>}
            </div>
            <div className="ec-in">
              <div className="ec-top">
                <span className="ec-ic" aria-hidden="true"><Glyph name={e.type} /></span>
                <div><b>{e.name}</b><small>{e.location ?? e.page_url ?? ""}</small></div>
                <span className={"badge " + (e.health === "new" ? "off" : e.health)}>{e.healthText}</span>
              </div>
              <div className="flow">
                <div><b className="num">{short(e.viewed)}</b><small>viram</small></div><em>›</em>
                <div><b className="num">{short(e.clicked)}</b><small>{e.type === "popup" && e.leads > e.clicked ? "deixaram contato" : "clicaram"}</small></div><em>›</em>
                <div><b className="num">{fmt(e.orders)}</b><small>compraram</small></div>
              </div>
              <div className="ec-money"><b className="num">{brl(e.revenue)}</b><small>{e.viewed ? `${pct(e.orders, e.viewed)} de quem viu comprou` : ""}</small></div>
              <div className="ec-kpis">
                <span><b className="num">{brl(e.rpm)}</b> a cada mil que viram</span>
                <span>esteve em <b className="num">{fmt(e.assisted)}</b> {e.assisted === 1 ? "pedido" : "pedidos"}</span>
              </div>
              {e.type === "upsell" && (
                <div className="ec-added"><span>Itens da oferta</span><b className="num">{e.added == null ? "aguardando pedidos" : brl(e.added)}</b></div>
              )}
              <div className={"ec-act a-" + e.action}><span>{ACTION[e.action]}</span>{e.actionText}</div>
            </div>
          </button>
        ))}
      </div>

      <div className="livebox">
        <h2 style={{ marginBottom: 6 }}>Últimos acontecimentos <span className="count">atualiza a cada 5 min</span></h2>
        <div className="ticker">
          {recent.length === 0 && <p className="help" style={{ padding: "10px 4px" }}>Nada nas últimas 24 horas.</p>}
          {recent.map((r, i) => (
            <div className="tk" key={i}>
              <span className={"e k-" + r.kind} aria-hidden="true"><Glyph name={r.kind === "order" ? "order" : r.kind === "atc" ? "atc" : r.kind === "lead" ? "lead" : "click"} size={18} /></span>
              <div>
                {r.kind === "order" ? <>Compra de <b>{brl(r.total)}</b> {r.name && <span>depois de {r.name}</span>}</>
                  : r.kind === "atc" ? <>Colocou no carrinho <span>depois de {r.name}</span></>
                  : r.kind === "lead" ? <>Deixou o contato em <b>{r.name}</b></>
                  : <>Clique em <b>{r.name}</b></>}{" "}
                {r.extra && <span>· {r.extra}</span>}
              </div>
              <time dateTime={r.ts} suppressHydrationWarning>{ago(r.ts)}</time>
            </div>
          ))}
        </div>
      </div>

      <Drawer store={store} days={days} isAdmin={isAdmin} e={current} onClose={() => setOpen(null)} />
    </>
  );
}

function Preview({ store, e }: { store: string; e: ElementStat }) {
  if (!e.has_shot) {
    return <div className="pvw none">{e.shot_ok === false ? <>Sem print<br />não apareceu no site hoje</> : e.shot_at ? <>Aparece só depois de uma ação<br />(rolar, fechar pop-up, carrinho)</> : <>Print ainda não tirado</>}</div>;
  }
  const small = ["cta"].includes(e.type);
  return (
    <div className={"pvw " + (small ? "small" : "")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/shot/${store}/${e.key}?v=${encodeURIComponent(e.shot_at ?? "")}`} alt={`Print do elemento ${e.name}`} loading="lazy" />
      <span className="stamp">{e.shot_ok === false ? "Último print" : <><i></i>No ar</>} · {shotTime(e.shot_at)}</span>
    </div>
  );
}

function Drawer({ store, days, isAdmin, e, onClose }: {
  store: { id: string; domain: string }; days: number; isAdmin: boolean; e: ElementStat | null; onClose: () => void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [, start] = useTransition();

  useEffect(() => {
    setDetail(null);
    if (!e) return;
    start(async () => setDetail(await loadDetail(store.id, e.key, days)));
  }, [e, store.id, days]);

  useEffect(() => {
    const k = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);

  const siteUrl = e ? `https://${store.domain}${e.page_url ?? "/"}${(e.page_url ?? "").includes("?") ? "&" : "?"}pulse=${e.key}` : "#";
  const steps = e ? [["Viram", e.viewed], ["Clicaram", e.clicked], ["Colocaram no carrinho", e.carted], ["Compraram", e.orders]] as const : [];
  const v = detail?.verdict;
  const totalDev = detail?.devices.reduce((a, d) => a + d.count, 0) ?? 0;
  const totalSrc = detail?.sources.reduce((a, d) => a + d.count, 0) ?? 0;

  return (
    <div className={e ? "open" : ""}>
      <div className="shade" onClick={onClose} />
      <aside className="drawer" aria-label="Detalhe do elemento" aria-hidden={!e}>
        {e && (
          <>
            <div className="dh">
              <span className="ec-ic" aria-hidden="true"><Glyph name={e.type} /></span>
              <div><b>{e.name}</b><small>{e.location ?? e.page_url}</small></div>
              <button className="x" onClick={onClose} aria-label="Fechar">✕</button>
            </div>
            <div className="db">
              <div className="dprev">
                {e.has_shot ? (
                  <div className={"phone " + (e.type === "cta" ? "small" : "")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/shot/${store.id}/${e.key}?v=${encodeURIComponent(e.shot_at ?? "")}`} alt={`Print do elemento ${e.name}`} />
                  </div>
                ) : <p className="help">Ainda sem print deste elemento.</p>}
                <a className="btn go" href={siteUrl} target="_blank" rel="noopener noreferrer">Ver no site ↗</a>
                <div className="meta">{e.shot_at && <><span>Print de {shotTime(e.shot_at)}, celular</span><span>·</span></>}<span>abre a página onde ele aparece</span></div>
              </div>

              {e.health === "bad" || e.health === "warn" ? (
                <div className="verdict" style={{ background: e.health === "bad" ? "var(--bad-soft)" : "var(--warn-soft)" }}>
                  <b style={{ color: e.health === "bad" ? "var(--bad)" : "var(--warn)" }}>{e.healthText}</b><p>{e.say}</p>
                </div>
              ) : null}

              {detail && detail.variants.length > 1 && (
                <>
                  {v && (
                    <div className="verdict" style={v.decided ? undefined : { background: "var(--bg-2)" }}>
                      <b style={v.decided ? undefined : { color: "var(--text)" }}>
                        {v.decided ? `A versão ${v.winner} vende ${Math.round(v.lift * 100)}% mais` : "Teste ainda sem vencedor"}
                      </b>
                      <p>{v.decided ? `Com ${Math.round(v.confidence * 100)}% de certeza.` : `Hoje a versão ${v.winner} está na frente, com ${Math.round(v.confidence * 100)}% de certeza. Precisa de 95% e pelo menos 300 pessoas em cada versão.`}</p>
                    </div>
                  )}
                  <div><h3>As versões</h3><div className="abg">
                    {detail.variants.map((x) => (
                      <div key={x.variant} className={"vv " + (v?.decided && v.winner === x.variant ? "win" : "")}>
                        <b style={v?.decided && v.winner === x.variant ? { color: "var(--good)" } : undefined}>Versão {x.variant}{v?.decided && v.winner === x.variant ? " · Vencedora" : ""}</b>
                        <dl style={{ marginTop: 10 }}>
                          <dt>Viram</dt><dd>{fmt(x.viewed)}</dd>
                          <dt>Clicaram</dt><dd>{pct(x.clicked, x.viewed)}</dd>
                          <dt>Compraram</dt><dd>{fmt(x.orders)}</dd>
                          <dt>Faturou</dt><dd>{brl(x.revenue)}</dd>
                        </dl>
                      </div>
                    ))}
                  </div></div>
                </>
              )}

              <div className={"next a-" + e.action}>
                <small>O que fazer</small>
                <b>{ACTION[e.action]}</b>
                <p>{e.actionText}</p>
              </div>

              <div>
                <h3>Impacto real</h3>
                {e.hold || detail?.hold ? <HoldBox h={(detail?.hold ?? e.hold)!} /> : (
                  <p className="help">Ainda sem grupo de controle. Com ele, uma parte dos visitantes não vê este elemento e dá para medir quanto ele vende <b>a mais</b> de verdade, sem contar quem compraria de qualquer jeito.{isAdmin ? " Ligue em Lojas, no elemento." : " Peça para a agência ligar."}</p>
                )}
              </div>

              <div>
                <h3>Comparação</h3>
                <div className="money2">
                  <div><small>A cada mil que viram</small><b className="num">{brl(e.rpm)}</b><em>{rankText(e) ?? "precisa de 300 pessoas para entrar no ranking"}</em></div>
                  <div><small>Média das lojas</small><b className="num">{detail?.bench[e.type] && detail.bench[e.type].n >= 3 ? brl(detail.bench[e.type].rpm) : "sem base"}</b><em>{detail?.bench[e.type] && detail.bench[e.type].n >= 3 ? `${detail.bench[e.type].n} ${TYPE_ONE[e.type]?.[1] ?? ""} em ${detail.bench[e.type].stores} lojas` : "precisa de 3 elementos parecidos"}</em></div>
                </div>
                <p className="help" style={{ marginTop: 10 }}>Esteve no caminho de <b>{fmt(e.assisted)}</b> {e.assisted === 1 ? "pedido" : "pedidos"} (último clique ou ajudou antes); é o último clique em <b>{fmt(e.orders)}</b>.</p>
              </div>

              {e.type === "upsell" && (
                <div><h3>Aceite da oferta</h3><div className="money2">
                  <div><small>Aceitaram</small><b className="num">{pct(e.carted, e.viewed)}</b><em>{fmt(e.carted)} de {fmt(e.viewed)} que viram</em></div>
                  <div><small>Pedido médio com a oferta</small><b className="num">{detail && detail.aov.nWith ? brl(detail.aov.withOffer) : "sem dados"}</b><em>{detail && detail.aov.nWith && detail.aov.withoutOffer ? `sem a oferta: ${brl(detail.aov.withoutOffer)}` : "aparece com os próximos pedidos"}</em></div>
                </div></div>
              )}

              {e.type === "popup" && detail && (detail.exit.closed > 0 || detail.leads.leads > 0) && (
                <div><h3>Custo e retorno do pop-up</h3><div className="money2">
                  <div><small>Fecharam e saíram do site</small><b className="num">{pct(detail.exit.left, detail.exit.closed)}</b><em>{fmt(detail.exit.left)} de {fmt(detail.exit.closed)} que fecharam</em></div>
                  <div><small>Contatos que viraram compra</small><b className="num">{detail.leads.leads ? pct(detail.leads.bought, detail.leads.leads) : "sem contatos"}</b><em>{detail.leads.leads ? `${fmt(detail.leads.bought)} de ${fmt(detail.leads.leads)} em até 30 dias, mesmo aparelho` : "nenhum contato no período"}</em></div>
                </div></div>
              )}

              <div>
                <h3>Caminho de quem viu</h3>
                <div className="fun">
                  {steps.map(([label, val], j) => (
                    <div key={label}>
                      {j > 0 && <div className="drop">{steps[j - 1][1] ? Math.round((val / steps[j - 1][1]) * 100) : 0}% seguiram para cá</div>}
                      <div className="fs"><span>{label}</span><div className="tr2"><i style={{ width: `${e.viewed ? (val / e.viewed) * 100 : 0}%` }} /></div><b className="num">{fmt(val)}</b></div>
                    </div>
                  ))}
                </div>
              </div>

              {e.type === "upsell" && (
                <div><h3>Quanto a oferta trouxe</h3><div className="money2">
                  <div><small>Pedidos inteiros</small><b className="num">{brl(e.revenue)}</b><em>tudo que estava no carrinho</em></div>
                  <div><small>Só os itens da oferta</small><b className="num">{e.added == null ? "sem dados" : brl(e.added)}</b><em>{e.added == null ? "aparece com os próximos pedidos" : `em ${fmt(e.addedOrders)} ${e.addedOrders === 1 ? "pedido" : "pedidos"}`}</em></div>
                </div>
                <p className="help" style={{ marginTop: 10 }}>Exemplo: carrinho de R$ 200 + oferta de R$ 60. O pedido inteiro conta R$ 260; os itens da oferta contam R$ 60.</p></div>
              )}

              <div><h3>Resultado</h3><div className="abg">
                <div className="vv"><dl><dt>Faturou</dt><dd>{brl(e.revenue)}</dd><dt>Pedidos</dt><dd>{fmt(e.orders)}</dd><dt>Valor médio</dt><dd>{e.orders ? brl(e.revenue / e.orders) : "R$ 0"}</dd></dl></div>
                <div className="vv"><dl>
                  <dt>Fecharam</dt><dd>{fmt(e.closed)}</dd>
                  <dt>Deixaram contato</dt><dd>{fmt(e.leads)}</dd>
                  <dt>Visto por último</dt><dd suppressHydrationWarning>{e.last_seen ? ago(new Date(e.last_seen).toISOString()) : "nunca"}</dd>
                </dl></div>
              </div></div>

              {detail && totalDev > 0 && (
                <div><h3>Celular ou computador</h3><div className="split">
                  {detail.devices.map((d) => (
                    <div className="sp" key={d.label}><span>{d.label === "mobile" ? "Celular" : d.label === "desktop" ? "Computador" : "Outro"}</span><div className="tr2"><i style={{ width: `${(d.count / totalDev) * 100}%` }} /></div><b>{Math.round((d.count / totalDev) * 100)}%</b></div>
                  ))}
                </div></div>
              )}
              {detail && totalSrc > 0 && (
                <div><h3>De onde vieram as compras</h3><div className="split">
                  {detail.sources.map((d) => (
                    <div className="sp" key={d.label}><span>{d.label}</span><div className="tr2"><i style={{ width: `${(d.count / totalSrc) * 100}%` }} /></div><b>{Math.round((d.count / totalSrc) * 100)}%</b></div>
                  ))}
                </div></div>
              )}

              <p className="help"><b>Como contamos a venda:</b> quando a pessoa clica no elemento, ele fica marcado no carrinho e essa marca vai junto com o pedido. A venda é do último elemento clicado antes da compra. Se a marca se perder no caminho, vale clique e compra em até 24h no mesmo aparelho. Esse número mostra por onde a venda passou; quanto o elemento vende <b>a mais</b> só o grupo de controle responde.</p>
              {isAdmin && <p className="help">Para editar nome, seletor ou página do print, vá em Lojas e instalação.</p>}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

function HoldBox({ h }: { h: NonNullable<ElementStat["hold"]> }) {
  const rOn = h.on.users ? h.on.revenue / h.on.users : 0;
  const rCtl = h.ctl.users ? h.ctl.revenue / h.ctl.users : 0;
  return (
    <>
      <div className={"verdict" + (h.decided ? (h.extra > 0 ? "" : " neg") : " wait")}>
        <b>{h.decided ? (h.extra > 0 ? `Gera ${brl(h.extra)} a mais no período` : `Sem ele a loja venderia ${brl(-h.extra)} a mais`) : "Teste rodando, ainda sem resposta segura"}</b>
        <p>{h.decided ? `Com ${Math.round(h.confidence * 100)}% de certeza.` : `Hoje: ${Math.round(h.confidence * 100)}% de certeza. Precisa de 95% e pelo menos 300 pessoas em cada grupo (agora ${fmt(h.ctl.users)} sem o elemento).`}</p>
      </div>
      <div className="abg" style={{ marginTop: 12 }}>
        <div className="vv"><b>Viram</b><dl style={{ marginTop: 10 }}><dt>Pessoas</dt><dd>{fmt(h.on.users)}</dd><dt>Compraram</dt><dd>{pct(h.on.buyers, h.on.users)}</dd><dt>Por pessoa</dt><dd>{brl(rOn)}</dd></dl></div>
        <div className="vv"><b>Não viram</b><dl style={{ marginTop: 10 }}><dt>Pessoas</dt><dd>{fmt(h.ctl.users)}</dd><dt>Compraram</dt><dd>{pct(h.ctl.buyers, h.ctl.users)}</dd><dt>Por pessoa</dt><dd>{brl(rCtl)}</dd></dl></div>
      </div>
    </>
  );
}
