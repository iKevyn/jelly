"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const SEEN = "jelly-tour-v1";

type Step = { eyebrow: string; title: string; text: string[]; art: React.ReactNode };

const STEPS: Step[] = [
  {
    eyebrow: "Bem-vindo",
    title: "O Jelly mostra o que cada parte da sua loja traz",
    text: [
      "Pop-ups, banners, upsells e botões: para cada um você vê quem viu, quem clicou, quem colocou no carrinho e quanto vendeu.",
      "Assim fica claro o que vale manter, o que trocar e o que tirar do ar.",
    ],
    art: (
      <div className="tv-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/jelly-256.png" alt="" width={110} height={110} />
      </div>
    ),
  },
  {
    eyebrow: "Como os dados chegam",
    title: "Um contador leve dentro do site",
    text: [
      "Um script pequeno no tema percebe quando um elemento aparece na tela (pelo menos metade dele, por quase 1 segundo), quando alguém clica, fecha, deixa o contato ou coloca no carrinho.",
      "O Jelly não guarda nome, e-mail nem telefone. Cada visitante vira só um código aleatório.",
    ],
    art: (
      <div className="tv-events">
        {["Viu o pop-up", "Clicou no banner", "Colocou no carrinho", "Comprou"].map((t, i) => (
          <span key={t} style={{ animationDelay: `${i * 0.35}s` }}><i />{t}</span>
        ))}
      </div>
    ),
  },
  {
    eyebrow: "O caminho de cada elemento",
    title: "Viram, clicaram, carrinho, compraram",
    text: [
      "Cada elemento tem o seu caminho. A porcentagem entre uma etapa e outra mostra onde as pessoas desistem.",
      "Clique em qualquer elemento da lista para abrir os detalhes: print, versões, celular ou computador e de onde vieram as compras.",
    ],
    art: (
      <div className="tv-funnel">
        {[["Viram", 100], ["Clicaram", 46], ["Carrinho", 22], ["Compraram", 9]].map(([l, w]) => (
          <div key={l as string}><span>{l}</span><b style={{ width: `${w}%` }} /></div>
        ))}
      </div>
    ),
  },
  {
    eyebrow: "De onde vem a venda",
    title: "A venda vai para o último clique",
    text: [
      "Quando um pedido chega da Shopify, Yampi ou Nuvemshop, o Jelly credita a venda ao último elemento que a pessoa clicou nas 24 horas antes de comprar.",
      "Com a Shopify ligada, só contam pedidos pagos, com o valor final do pedido.",
    ],
    art: (
      <div className="tv-attr">
        <span className="a1">Pop-up Black</span>
        <span className="a2">Upsell do carrinho</span>
        <span className="a3">Pedido R$ 206,82</span>
      </div>
    ),
  },
  {
    eyebrow: "Precisa da sua atenção",
    title: "Avisos que aparecem sozinhos",
    text: [
      "Parou: o elemento deixou de aparecer. Sem cliques: aparece, mas ninguém clica. Caindo: os cliques caíram nos últimos dias. Sumiu: o robô dos prints não achou o elemento no site.",
      "Teste decidido: em um teste A/B, uma versão vende mais com segurança estatística.",
    ],
    art: (
      <div className="tv-alerts">
        <span className="badge bad">Parou</span>
        <span className="badge warn">Caindo</span>
        <span className="badge good">Teste decidido</span>
      </div>
    ),
  },
  {
    eyebrow: "Período e atualização",
    title: "Hoje ou 7 dias",
    text: [
      "Escolha o período no topo. A comparação com o período anterior só aparece quando já existe volume suficiente para ela fazer sentido.",
      "Os números se atualizam sozinhos a cada 5 minutos, e o robô tira um print novo de cada elemento todo dia.",
    ],
    art: (
      <div className="tv-seg">
        <span>Hoje</span><span className="on">7 dias</span>
      </div>
    ),
  },
];

/** "Como funciona" button + a macOS style welcome sheet. Opens by itself on the first visit. */
export default function Tour() {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);

  const show = useCallback(() => { setI(0); setOpen(true); }, []);
  const close = useCallback(() => {
    setOpen(false);
    try { localStorage.setItem(SEEN, "1"); } catch {}
  }, []);

  useEffect(() => {
    let seen = "1";
    try { seen = localStorage.getItem(SEEN) ?? ""; } catch {}
    if (!seen) { const t = setTimeout(show, 600); return () => clearTimeout(t); }
  }, [show]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setI((x) => Math.min(x + 1, STEPS.length - 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(x - 1, 0));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);

  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <>
      <button type="button" className="tour-btn" onClick={show}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M6.2 6.3a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /><circle cx="8" cy="11.6" r=".9" fill="currentColor" /></svg>
        <span>Como funciona</span>
      </button>
      <dialog ref={ref} className="tour" aria-labelledby="tour-title" onClose={close} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div className="tour-in">
          <button type="button" className="tour-x" onClick={close} aria-label="Fechar">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          </button>
          <div className="tour-art" key={`a${i}`}>{s.art}</div>
          <div className="tour-copy" key={`c${i}`}>
            <small>{s.eyebrow}</small>
            <h2 id="tour-title">{s.title}</h2>
            {s.text.map((t) => <p key={t}>{t}</p>)}
          </div>
          <div className="tour-foot">
            <div className="tour-dots" role="tablist" aria-label="Passos">
              {STEPS.map((x, n) => (
                <button key={x.title} type="button" role="tab" aria-selected={n === i} aria-label={`Passo ${n + 1}`} className={n === i ? "on" : ""} onClick={() => setI(n)} />
              ))}
            </div>
            <div className="tour-nav">
              {i === 0 ? <button type="button" className="btn ghost sm" onClick={close}>Pular</button>
                : <button type="button" className="btn ghost sm" onClick={() => setI(i - 1)}>Voltar</button>}
              <button type="button" className="btn sm" autoFocus onClick={() => (last ? close() : setI(i + 1))}>{last ? "Pronto" : "Continuar"}</button>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
