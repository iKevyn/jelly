import TopBar from "@/components/TopBar";
import ActionForm from "@/components/Forms";
import { requireAdmin } from "@/lib/dal";
import { sql } from "@/lib/db";
import { createStore, updateBrand, updateStore, upsertElement } from "../actions";
import { headers } from "next/headers";

export default async function Stores() {
  const me = await requireAdmin();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const stores = await sql<{ id: string; name: string; platform: string; domain: string; public_key: string; webhook_secret: string | null; shot_hide_css: string | null; brand_primary: string | null; brand_accent: string | null; brand_logo_bg: string | null; has_logo: boolean; brand_locked: boolean; brand_at: string | null }>(
    "select id, name, platform, domain, public_key, webhook_secret, shot_hide_css, brand_primary, brand_accent, brand_logo_bg, (brand_logo is not null) has_logo, brand_locked, brand_at from stores order by name",
  );
  const els = await sql<{ store_id: string; key: string; name: string; type: string; location: string | null; page_url: string | null; selector: string | null; active: boolean }>(
    "select store_id, key, name, type, location, page_url, selector, active, holdout from elements order by store_id, name",
  );
  return (
    <>
      <TopBar user={me} section="config" />
      <main>
        <div className="hello"><div><h1>Lojas e instalação</h1><p>Cadastre a loja, cole o script no tema e diga quais elementos acompanhar.</p></div></div>

        <section className="panel">
          <h3>Nova loja</h3>
          <ActionForm action={createStore} submit="Criar loja">
            <div className="grid-form">
              <label className="field"><span>Nome</span><input name="name" required placeholder="Acme Beauty" /></label>
              <label className="field"><span>Identificador</span><input name="id" placeholder="acme (opcional)" /></label>
              <label className="field"><span>Domínio</span><input name="domain" required placeholder="acme.example" /></label>
              <label className="field"><span>Plataforma</span><select name="platform"><option value="shopify">Shopify</option><option value="nuvemshop">Nuvemshop</option><option value="outra">Outra</option></select></label>
              <label className="field"><span>Cor</span><input name="color" type="color" defaultValue="#ffc4e1" /></label>
            </div>
          </ActionForm>
        </section>

        {stores.map((s) => (
          <section className="panel" key={s.id}>
            <h3>{s.name} <span className="help">· {s.domain}</span></h3>
            <p className="help">1. Cole antes do &lt;/body&gt; no tema (theme.liquid na Shopify):</p>
            <pre className="code">{`<script src="${origin}/pulse.js" data-store="${s.id}" data-key="${s.public_key}" defer></script>`}</pre>
            <h4 className="steps-h">Vendas {s.webhook_secret ? <span className="badge good" style={{ marginLeft: 8 }}>webhook ligado</span> : null}</h4>
            {s.platform === "nuvemshop" ? (
              <>
                <p className="help">2. Nuvemshop: Configurações → Códigos externos → Códigos de conversão → campo da <b>página de finalização</b>. Cole:</p>
                <pre className="code">{`<script src="${origin}/pulse.js" data-store="${s.id}" data-key="${s.public_key}" data-platform="nuvemshop" data-order="{{order.number}}" data-total="{{order.total / 100}}"></script>`}</pre>
              </>
            ) : (
              <>
                <p className="help">2. Yampi: Checkout → Scripts e Meta Tags (roda só na página de obrigado). Cole:</p>
                <pre className="code">{`<script src="${origin}/pulse.js" data-store="${s.id}" data-key="${s.public_key}" data-platform="yampi" data-thanks></script>`}</pre>
                <p className="help">3. Shopify: Configurações → Notificações → Webhooks → Criar webhook. Evento <b>Pagamento do pedido</b>, formato JSON, versão mais recente, URL abaixo. Depois copie o código que aparece em &quot;Seus webhooks serão assinados com&quot; e salve em &quot;Segredo do webhook&quot;. Com ele ligado, só contam vendas pagas.</p>
                <pre className="code">{`${origin}/api/webhooks/shopify/${s.id}`}</pre>
              </>
            )}
            <details className="edit-el">
              <summary>Identidade visual {s.brand_locked ? "(travada)" : "(automática)"}</summary>
              <div className="brandpv">
                {s.has_logo && (
                  <span className={"brandlogo" + (s.brand_logo_bg ? "" : " plain")} style={{ "--logo-bg": s.brand_logo_bg ?? "transparent" } as React.CSSProperties}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/brand/${s.id}/logo?v=${encodeURIComponent(String(s.brand_at ?? ""))}`} alt={`Logo ${s.name}`} />
                  </span>
                )}
                <span className="swatch" style={{ background: s.brand_primary ?? "var(--lime)" }} title="Cor principal" />
                <span className="swatch" style={{ background: s.brand_accent ?? "var(--yellow)" }} title="Cor de destaque" />
                <span className="help">{s.brand_primary ? "Puxado do site pelo robô dos prints." : "Ainda não puxado. Roda no próximo robô."}</span>
              </div>
              <ActionForm action={updateBrand} submit="Salvar identidade" reset={false}>
                <input type="hidden" name="id" value={s.id} />
                <div className="grid-form">
                  <label className="field"><span>Cor principal (botões)</span><input name="brand_primary" type="color" defaultValue={s.brand_primary ?? "#96f564"} /></label>
                  <label className="field"><span>Cor de destaque</span><input name="brand_accent" type="color" defaultValue={s.brand_accent ?? "#fff769"} /></label>
                </div>
                <label className="check"><input type="checkbox" name="brand_locked" defaultChecked={s.brand_locked} /> Travar (o robô não muda mais)</label>
              </ActionForm>
            </details>
            <details className="edit-el">
              <summary>Segredo do webhook e prints</summary>
              <ActionForm action={updateStore} submit="Salvar" reset={false}>
                <input type="hidden" name="id" value={s.id} />
                <label className="field"><span>Segredo do webhook</span><input name="webhook_secret" defaultValue={s.webhook_secret ?? ""} /></label>
                <label className="field"><span>CSS para esconder coisas nos prints (menu fixo, chat...)</span><textarea name="shot_hide_css" rows={2} defaultValue={s.shot_hide_css ?? ""} placeholder='[id$="__header"], .whatsapp-widget-safe { visibility: hidden !important }' /></label>
              </ActionForm>
            </details>

            <h3 style={{ marginTop: 22 }}>Elementos ({els.filter((e) => e.store_id === s.id).length})</h3>
            <div className="list">
              {els.filter((e) => e.store_id === s.id).map((e) => (
                <div className="li" key={e.key}>
                  <div className="grow"><b>{e.name}</b><small>{e.key} · {e.selector ?? "marcado no tema"}{e.active ? "" : " · desligado"}</small></div>
                  <details className="edit-el">
                    <summary>Editar</summary>
                    <ElementForm store={s.id} domain={s.domain} el={e} />
                  </details>
                </div>
              ))}
            </div>
            <details className="edit-el" style={{ marginTop: 14 }}>
              <summary>Adicionar elemento</summary>
              <ElementForm store={s.id} />
            </details>
          </section>
        ))}
      </main>
    </>
  );
}

function ElementForm({ store, domain, el }: { store: string; domain?: string; el?: { key: string; name: string; type: string; location: string | null; page_url: string | null; selector: string | null; active: boolean; holdout?: number } }) {
  const preview = el && domain ? `https://${domain}${el.page_url ?? "/"}${(el.page_url ?? "").includes("?") ? "&" : "?"}pulse_hold=${el.key}` : null;
  return (
    <ActionForm action={upsertElement} submit="Salvar elemento" reset={!el}>
      <input type="hidden" name="store" value={store} />
      {el && <input type="hidden" name="key" value={el.key} />}
      <div className="grid-form">
        <label className="field"><span>Nome</span><input name="name" defaultValue={el?.name} required placeholder="Pop-up Black" /></label>
        <label className="field"><span>Tipo</span>
          <select name="type" defaultValue={el?.type ?? "popup"}><option value="popup">Pop-up</option><option value="upsell">Upsell</option><option value="secao">Banner ou seção</option><option value="cta">Botão</option></select>
        </label>
        <label className="field"><span>Onde aparece</span><input name="location" defaultValue={el?.location ?? ""} placeholder="Todas as páginas, após 8s" /></label>
        <label className="field"><span>Página para o print</span><input name="page_url" defaultValue={el?.page_url ?? "/"} placeholder="/" /></label>
        <label className="field"><span>Seletor CSS</span><input name="selector" defaultValue={el?.selector ?? ""} placeholder="#promo-popup" /></label>
      </div>
      <label className="check"><input type="checkbox" name="active" defaultChecked={el?.active ?? true} /> Acompanhar este elemento</label>
      <div className="grid-form">
        <label className="field"><span>Grupo de controle (esconde para uma parte dos visitantes)</span>
          <select name="holdout" defaultValue={String(el?.holdout ?? 0)}>
            <option value="0">Desligado</option><option value="5">5% não veem</option><option value="10">10% não veem</option><option value="20">20% não veem</option><option value="50">50% não veem</option>
          </select>
        </label>
      </div>
      <p className="help" style={{ margin: "-6px 0 14px" }}>
        Antes de ligar, confira no site como fica sem o elemento (pop-up que trava a rolagem ou seção que deixa buraco não serve).
        {preview && <> <a href={preview} target="_blank" rel="noopener noreferrer">Ver o site sem ele ↗</a> (depois abra com <code>?pulse_hold=off</code> para voltar).</>}
      </p>
    </ActionForm>
  );
}
