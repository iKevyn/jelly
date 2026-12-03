// Screenshot robot. Runs on any machine with Chrome (not on the Worker).
// Usage: PULSE_URL=https://YOUR-WORKER.workers.dev ROBOT_TOKEN=... node scripts/shots.mjs
// For each tracked element: opens the page as an iPhone, finds the selector, takes a photo of just that piece
// and sends it to the panel. If the element is not on the page, the panel shows "não apareceu hoje".
import { chromium, devices } from "playwright-core";

const API = process.env.PULSE_URL ?? "http://localhost:3000";
const TOKEN = process.env.ROBOT_TOKEN;
if (!TOKEN) throw new Error("ROBOT_TOKEN missing");
const auth = { Authorization: `Bearer ${TOKEN}` };

const all = (await (await fetch(`${API}/api/robot/elements`, { headers: auth })).json()).elements;
// ONLY=loja1,loja2 to run just some stores
const only = (process.env.ONLY ?? "").split(",").filter(Boolean);
const elements = only.length ? all.filter((e) => only.includes(e.store)) : all;
console.log(`${elements.length} elementos`);

// ---------- brand: main button color, accent color and the logo cut from the header ----------
const brandDone = new Set();
async function extractBrand(page, store) {
  const info = await page.evaluate(() => {
    const parse = (c) => {
      const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!m || (m[4] !== undefined && +m[4] < 0.6)) return null;
      return [+m[1], +m[2], +m[3]];
    };
    const hex = (a) => "#" + a.map((v) => v.toString(16).padStart(2, "0")).join("");
    const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
    const lum = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const hue = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx === mn) return -1; let h = mx === r ? (g - b) / (mx - mn) : mx === g ? 2 + (b - r) / (mx - mn) : 4 + (r - g) / (mx - mn); return (h * 60 + 360) % 360; };
    const score = {}, rgbOf = {}, blacks = {};
    const CTA = 'button, [type=submit], .btn, .button, a[class*="btn"], a[class*="button"], [class*="add-to-cart"], [class*="comprar"]';
    for (const e of document.querySelectorAll(CTA + ', [class*="badge"], [class*="tag"], [class*="label"], [class*="announcement"], [class*="pill"]')) {
      const r = e.getBoundingClientRect();
      if (r.width < 30 || r.height < 14) continue;
      const c = parse(getComputedStyle(e).backgroundColor);
      if (!c) continue;
      const L = lum(c);
      if (L > 0.93) continue; // white
      const k = hex(c);
      if (L < 0.08 && sat(c) < 0.25) { // plain black: only a fallback for black-button brands
        if (e.matches(CTA)) blacks[k] = (blacks[k] || 0) + 1;
        continue;
      }
      rgbOf[k] = c;
      score[k] = (score[k] || 0) + (e.matches(CTA) ? 3 : 1) * (1 + sat(c)) * Math.min(3, (r.width * r.height) / 4000 + 0.5);
    }
    const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    let primary = ranked[0] || Object.entries(blacks).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    if (!primary) {
      const t = document.querySelector('meta[name="theme-color"]')?.content;
      if (t && /^#[0-9a-f]{6}$/i.test(t)) {
        const n = parseInt(t.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        if (lum(c) < 0.85) primary = t;
      }
    }
    let accent = null;
    if (primary && rgbOf[primary]) {
      const h0 = hue(rgbOf[primary]);
      // accent must work as a highlighter: a real hue, not too dark
      accent = ranked.slice(1).find((k) => { const h = hue(rgbOf[k]); const L = lum(rgbOf[k]); return h >= 0 && L > 0.3 && sat(rgbOf[k]) > 0.25 && (h0 < 0 || Math.min(Math.abs(h - h0), 360 - Math.abs(h - h0)) > 25); }) || null;
    }
    // logo: first visible image or svg in the header / a link to home / anything called logo
    const cands = [...document.querySelectorAll('header [class*="logo" i] img, header [class*="logo" i] svg, [class*="logo" i] img, img[class*="logo" i], header a[href="/"] img, header a[href="/"] svg, a[href="/"] img, a[href="/"] svg, img[alt*="logo" i]')]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width >= 40 && r.height >= 12 && r.top < 200; });
    const logo = cands[0];
    let logoBg = null;
    if (logo) {
      logo.setAttribute("data-pl-logo", "");
      for (let n = logo.parentElement; n; n = n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c) { logoBg = hex(c); break; }
      }
      // hide pop-ups and overlays that are not the header itself
      for (const n of document.querySelectorAll("body *")) {
        if (n.contains(logo) || logo.contains(n)) continue;
        const pos = getComputedStyle(n).position;
        if ((pos === "fixed" || pos === "sticky") && n.offsetWidth * n.offsetHeight > innerWidth * innerHeight * 0.25) {
          n.setAttribute("data-pl-hid", ""); n.style.setProperty("visibility", "hidden", "important");
        }
      }
    }
    return { primary, accent, logoBg, hasLogo: !!logo };
  });
  let logo;
  if (info.hasLogo) {
    try {
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(400);
      logo = (await page.locator("[data-pl-logo]").first().screenshot({ type: "png", omitBackground: true, timeout: 8000 })).toString("base64");
    } catch (e) { console.log("  logo falhou", store, e.message.split("\n")[0]); }
    await page.evaluate(() => {
      document.querySelectorAll("[data-pl-hid]").forEach((n) => { n.style.removeProperty("visibility"); n.removeAttribute("data-pl-hid"); });
      document.querySelectorAll("[data-pl-logo]").forEach((n) => n.removeAttribute("data-pl-logo"));
    });
  }
  // A light logo sitting on a light page gets no background; otherwise keep the header color behind it.
  const logoBg = info.logoBg && info.logoBg.toLowerCase() !== "#ffffff" ? info.logoBg : null;
  await fetch(`${API}/api/robot/brand`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ store, primary: info.primary, accent: info.accent, logo, logoBg }),
  });
  console.log(`  marca  ${store} principal=${info.primary} destaque=${info.accent} logo=${logo ? "sim" : "não"} fundo=${logoBg ?? "-"}`);
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"], deviceScaleFactor: 2 });
const page = await ctx.newPage();
let lastUrl = "";

for (const el of elements) {
  const url = `https://${el.domain}${el.page_url}`;
  let ok = false, image;
  try {
    if (url !== lastUrl) {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForTimeout(9000); // pop-ups and lazy sections
      lastUrl = url;
      const title = await page.title();
      if (/just a moment|verify you are human|attention required/i.test(title)) {
        console.log("  bloqueado (Cloudflare), pulando", el.store, el.key);
        lastUrl = "";
        continue;
      }
      if (!brandDone.has(el.store) && el.page_url === "/") {
        brandDone.add(el.store);
        await extractBrand(page, el.store);
      }
    }
    const loc = page.locator(el.selector).first();
    const visible = async () => (await loc.count()) && (await loc.isVisible());
    if (!(await loc.count())) {
      // Before calling it missing: wait, then reload once (slow pages, lazy sections).
      await page.waitForTimeout(4000);
      if (!(await loc.count())) {
        await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
        await page.waitForTimeout(9000);
      }
    }
    if ((await loc.count()) && !(await visible())) {
      // Sticky bars show up after scrolling.
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight * 0.45));
      await page.waitForTimeout(1500);
    }
    if (!(await loc.count())) ok = false;
    else if (!(await visible())) ok = null; // exists but needs an action (add to cart, close pop-up...)
    else {
      const fixed = await loc.evaluate((n) => ["fixed", "sticky"].includes(getComputedStyle(n).position) || n.offsetHeight > innerHeight * 0.85);
      if (!fixed) {
        await loc.scrollIntoViewIfNeeded({ timeout: 5000 });
        await page.waitForTimeout(1200);
      } else {
        // Sticky bars usually animate in while the page is scrolling.
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(300);
        await page.evaluate(() => scrollTo(0, Math.max(1400, document.body.scrollHeight * 0.4)));
        await page.waitForTimeout(1800);
      }
      // Only for this photo: hide every fixed/sticky layer that is not the element
      // (headers, chat buttons, cookie bars, pop-up backdrops), load its images, finish animations.
      const anim = await page.addStyleTag({ content: "*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important;animation-duration:0s!important;animation-delay:0s!important}" });
      await loc.evaluate(async (target) => {
        for (const n of document.querySelectorAll("body *")) {
          if (n === target || n.contains(target) || target.contains(n)) continue;
          const pos = getComputedStyle(n).position;
          if (pos === "fixed" || pos === "sticky") {
            n.setAttribute("data-pl-hid", "");
            n.style.setProperty("visibility", "hidden", "important");
          }
        }
        // Scroll-reveal content waits invisible and shifted: show it for the photo.
        for (const n of [target, ...target.querySelectorAll("*")]) {
          const cs = getComputedStyle(n);
          if (+cs.opacity < 0.95 && (cs.transform !== "none" || cs.translate !== "none" || n.className.toString().match(/reveal|anim|fade|aos/i))) {
            n.setAttribute("data-pl-hid", "");
            n.style.setProperty("opacity", "1", "important");
            n.style.setProperty("transform", "none", "important");
            n.style.setProperty("translate", "none", "important");
          }
        }
        const imgs = [...target.querySelectorAll("img")];
        imgs.forEach((i) => { i.loading = "eager"; });
        await Promise.race([
          Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))),
          new Promise((r) => setTimeout(r, 6000)),
        ]);
      });
      if (!fixed) {
        // Nudge the page so scroll-reveal observers fire, then come back.
        await page.evaluate(() => scrollBy(0, 120));
        await page.waitForTimeout(400);
        await loc.scrollIntoViewIfNeeded({ timeout: 5000 });
      }
      await page.waitForTimeout(1500);
      // Hide what covers the element (menu, chat, other pop-ups) only during the photo.
      const others = elements.filter((o) => o.store === el.store && o.key !== el.key).map((o) => o.selector).join(",");
      const css = [
        el.shot_hide_css,
        others && `:is(${others}):not(:has(${el.selector})) { visibility: hidden !important }`,
        `:is(${el.selector}), :is(${el.selector}) * { visibility: visible !important }`,
      ].filter(Boolean).join("\n");
      const style = await page.addStyleTag({ content: css });
      const box = await loc.boundingBox();
      if (box && box.width > 10 && box.height > 10) {
        const tall = box.height > 2200;
        const buf = tall
          ? await page.screenshot({ type: "jpeg", quality: 80, fullPage: true, clip: { x: box.x, y: box.y + (await page.evaluate(() => scrollY)), width: box.width, height: 1100 } })
          : await loc.screenshot({ type: "jpeg", quality: 80, timeout: 10000 });
        image = buf.toString("base64");
        ok = true;
      }
      await style.evaluate((n) => n.remove());
      await anim.evaluate((n) => n.remove());
      await page.evaluate(() => document.querySelectorAll("[data-pl-hid]").forEach((n) => { ["visibility", "opacity", "transform", "translate"].forEach((p) => n.style.removeProperty(p)); n.removeAttribute("data-pl-hid"); }));
    }
  } catch (e) {
    console.log("  erro", el.store, el.key, e.message.split("\n")[0]);
  }
  await fetch(`${API}/api/robot/shots`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ store: el.store, key: el.key, ok, image }),
  });
  console.log(ok ? "  ok    " : ok === null ? "  acao  " : "  sumiu ", el.store, el.key);
}
await browser.close();
