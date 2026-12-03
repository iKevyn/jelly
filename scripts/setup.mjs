// Creates the first admin and, optionally, a sample store (Acme Beauty, fictional) with its elements.
// Usage:
//   node --env-file=.env.local scripts/setup.mjs admin "Nome" email@x.com "senha-forte"
//   node --env-file=.env.local scripts/setup.mjs sample
//   node --env-file=.env.local scripts/setup.mjs demo     (fake traffic, local testing only)
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { connect } from "./db.mjs";

const [cmd, ...args] = process.argv.slice(2);
const { q, close } = await connect();

if (cmd === "admin") {
  const [name, email, password] = args;
  if (!name || !email || !password || password.length < 8) throw new Error("uso: admin \"Nome\" email senha(8+)");
  await q(
    `insert into users(email, name, password_hash, role) values ($1,$2,$3,'admin')
     on conflict (email) do update set password_hash = excluded.password_hash, role = 'admin', store_id = null`,
    [email.toLowerCase(), name, await bcrypt.hash(password, 10)],
  );
  console.log("admin ok:", email);
}

if (cmd === "sample" || cmd === "demo") {
  await q(
    `insert into stores(id, name, platform, domain, color, public_key, shot_hide_css)
     values ('acme','Acme Beauty','shopify','acme.example','#ffc4e1',$1,$2) on conflict (id) do nothing`,
    ["pk_" + randomBytes(12).toString("hex"), '#chat-widget, .sticky-quiz { visibility: hidden !important }'],
  );
  const els = [
    ["popup-boas-vindas", "Pop-up de boas-vindas", "popup", "Todas as páginas, após alguns segundos", "/", "#promo-popup"],
    ["lembrete-cupom", "Lembrete do cupom", "popup", "Aparece ao fechar o pop-up", "/", "#promo-popup-tab"],
    ["roleta", "Roleta premiada", "popup", "Aba lateral", "/", "#wheel-tab"],
    ["upsell-carrinho", "Oferta pós-carrinho", "upsell", "Ao adicionar ao carrinho", "/products/serum", "#cart-upsell > *"],
    ["banner-principal", "Banner principal", "secao", "Home, topo", "/", "#hero"],
    ["quiz-home", "Quiz da home", "secao", "Home, segunda seção", "/", "#skin-quiz"],
    ["mais-vendidos", "Mais vendidos", "secao", "Home, vitrine", "/", "#best-sellers"],
    ["rotinas-prontas", "Rotinas prontas", "secao", "Home, kits com oferta", "/", "#bundles"],
    ["barra-quiz", "Barra fixa do quiz", "cta", "Home, rodapé do celular", "/", ".sticky-quiz"],
    ["compra-fixa", "Compra fixa no rodapé", "cta", "Página de produto, ao rolar", "/products/serum", "[data-sticky-buy]"],
    ["whatsapp", "Botão WhatsApp", "cta", "Flutuante, todas as páginas", "/", "#chat-widget"],
  ];
  for (const [key, name, type, location, page, selector] of els) {
    await q(
      `insert into elements(store_id, key, name, type, location, page_url, selector) values ('acme',$1,$2,$3,$4,$5,$6)
       on conflict (store_id, key) do nothing`,
      [key, name, type, location, page, selector],
    );
  }
  const s = (await q("select public_key from stores where id = 'acme'"))[0];
  console.log("acme ok, public key:", s.public_key);
}

if (cmd === "demo") {
  // Fake traffic so the screens can be checked locally. Never run against production.
  if (process.env.DATABASE_URL) throw new Error("demo only runs on the local database");
  const keys = (await q("select key, type from elements where store_id = 'acme'")).map((r) => r);
  const srcs = ["instagram", "facebook", "google", "direto", "whatsapp"];
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];
  let ev = [], orders = 0;
  for (let i = 0; i < 2500; i++) {
    const sid = "demo" + i;
    const back = Math.random() * 7 * 86400e3;
    const t = Date.now() - back;
    const dev = Math.random() < 0.8 ? "mobile" : "desktop";
    const src = rnd(srcs);
    ev.push(["acme", null, "pv", null, sid, dev, src, "/", new Date(t)]);
    for (const el of keys) {
      if (el.key === "roleta") continue;
      if (el.key === "barra-quiz" && back < 3 * 3600e3) { ev.push(["acme", el.key, "view", null, sid, dev, src, "/", new Date(t + 1000)]); continue; }
      if (Math.random() > 0.55) continue;
      const variant = el.key === "popup-black" ? (Math.random() < 0.5 ? "A" : "B") : null;
      ev.push(["acme", el.key, "view", variant, sid, dev, src, "/", new Date(t + 1000)]);
      const ctr = el.key === "banner-principal" && back < 3 * 86400e3 ? 0.03 : variant === "B" ? 0.2 : 0.1;
      if (Math.random() < ctr) {
        ev.push(["acme", el.key, "click", variant, sid, dev, src, "/", new Date(t + 5000)]);
        if (Math.random() < 0.4) ev.push(["acme", el.key, "atc", variant, sid, dev, src, "/", new Date(t + 9000)]);
        const buy = variant === "B" ? 0.22 : 0.12;
        if (Math.random() < buy) {
          orders++;
          await q(
            `insert into orders(store_id, order_id, total, element_key, variant, sid, source, device, via, ts)
             values ('acme',$1,$2,$3,$4,$5,$6,$7,'demo',$8) on conflict do nothing`,
            ["demo-" + i + el.key, 90 + Math.round(Math.random() * 200), el.key, variant, sid, src, dev, new Date(t + 60000)],
          );
        }
        break;
      }
    }
    if (Math.random() < 0.05) await q(`insert into orders(store_id, order_id, total, via, ts) values ('acme',$1,$2,'demo',$3) on conflict do nothing`, ["demo-x" + i, 150, new Date(t)]);
    if (ev.length > 400) { await flush(ev); ev = []; }
  }
  await flush(ev);
  await q("update elements set last_seen = now() where store_id = 'acme' and key <> 'roleta'");
  console.log("demo ok, orders:", orders);
}

async function flush(rows) {
  if (!rows.length) return;
  const vals = rows.map((_, i) => `(${Array.from({ length: 9 }, (_, j) => `$${i * 9 + j + 1}`).join(",")})`).join(",");
  await q(`insert into events(store_id, element_key, kind, variant, sid, device, source, path, ts) values ${vals}`, rows.flat());
}

await close();
