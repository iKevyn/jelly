/*! Jelly · pulse.js
 * Install before </body>:
 * <script src="https://YOUR-WORKER.workers.dev/pulse.js" data-store="STORE_ID" data-key="PUBLIC_KEY" defer></script>
 *
 * Mark an element in the theme (optional, selectors can also be set in the panel):
 *   <div data-pulse="popup-black" data-pulse-name="Pop-up Black" data-pulse-type="popup" data-pulse-variant="B">
 * Types: popup, upsell, secao, cta
 *
 * Purchase on the thank you page: see "thank you page" below, or call
 *   Pulse.purchase({ id: "12345", total: 189.9 })   // id = order number shown to the customer
 */
(function () {
  "use strict";
  var S = document.currentScript;
  if (!S || window.Pulse) return;
  var API = new URL(S.src).origin;
  var STORE = S.getAttribute("data-store");
  var KEY = S.getAttribute("data-key");
  if (!STORE || !KEY) return;

  var VIEW_MS = 800;        // element must stay visible this long to count as viewed
  var CLICK_TTL = 864e5;    // last click is valid for 24h
  var ATC_TTL = 18e5;       // add to cart counts for the last clicked element within 30 min
  var queue = [];
  var seen = {};

  /* ---------- cookies on the root domain so checkout subdomains share the session ---------- */
  function rootDomain() {
    var h = location.hostname.split(".");
    if (h.length <= 2) return location.hostname;
    var two = h[h.length - 1].length === 2 && /^(com|net|org|gov|edu|art|blog)$/.test(h[h.length - 2]);
    return h.slice(two ? -3 : -2).join(".");
  }
  var DOMAIN = /^[\d.]+$|localhost/.test(location.hostname) ? "" : "; domain=." + rootDomain();
  function getC(n) {
    var m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function setC(n, v, ms) {
    document.cookie = n + "=" + encodeURIComponent(v) + "; path=/; max-age=" + Math.round(ms / 1000) + "; samesite=lax" + DOMAIN;
  }
  function rid() {
    return (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(0, 16);
  }

  var sid = getC("_pls") || rid();
  setC("_pls", sid, CLICK_TTL);

  var src = getC("_plsrc");
  if (!src) {
    var q = new URLSearchParams(location.search);
    var ref = "";
    try { ref = document.referrer ? new URL(document.referrer).hostname : ""; } catch (e) {}
    src = q.get("utm_source") || (ref && ref.indexOf(rootDomain()) === -1 ? ref.replace(/^www\./, "") : "direto");
    src = String(src).toLowerCase().slice(0, 40);
    setC("_plsrc", src, CLICK_TTL);
  }
  var device = window.matchMedia("(max-width: 760px)").matches ? "mobile" : "desktop";

  /* ---------- thank you page: report the order and stop ----------
   * Nuvemshop (conversion code):  data-order="{{order.number}}" data-total="{{order.total / 100}}"
   * Yampi (Scripts e Meta Tags):  data-thanks  (order read from the page) */
  var ORDER = S.getAttribute("data-order");
  if (ORDER != null || S.hasAttribute("data-thanks")) {
    var tries = 0;
    (function find() {
      // The page text has no total: give the dataLayer a few seconds first.
      var o = ORDER ? { id: ORDER, total: S.getAttribute("data-total") } : orderFromPage(tries >= 6);
      if (o && o.id) return sendPurchase(o);
      if (++tries < 30) setTimeout(find, 1000);
    })();
    window.Pulse = { purchase: sendPurchase, sid: sid };
    return;
  }
  function num(v) {
    if (typeof v === "string") {
      v = v.replace(/[^\d,.-]/g, "");
      if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, "").replace(",", ".");
    }
    return +v || 0;
  }
  function orderFromPage(useText) {
    var dl = window.dataLayer || [];
    for (var i = dl.length - 1; i >= 0; i--) {
      var d = dl[i] || {};
      if (d[0] === "event" && d[1] === "purchase" && d[2]) d = d[2];
      var e = d.ecommerce || {}, af = (e.purchase && e.purchase.actionField) || {};
      var id = d.transaction_id || d.transactionId || e.transaction_id || af.id;
      if (id) return { id: id, total: d.value || d.transactionTotal || e.value || af.revenue };
    }
    if (!useText) return null;
    var m = ((document.body && document.body.innerText) || "").match(/pedido\s*(?:n[º°o.]*\s*)?#?\s*(\d{4,})/i);
    return m ? { id: m[1], total: 0 } : null;
  }
  function sendPurchase(o) {
    if (!o || !o.id) return;
    var id = String(o.id).replace(/^#/, "").trim().slice(0, 64);
    var done = (getC("_plo") || "").split(",");
    if (!id || done.indexOf(id) > -1) return;   // reloads of the thank you page count once
    setC("_plo", done.concat(id).slice(-5).join(","), CLICK_TTL);
    var body = JSON.stringify({ s: STORE, k: KEY, sid: sid, src: src, d: device, id: id, total: num(o.total), platform: o.platform || S.getAttribute("data-platform") || "", pulse: pulseValue() });
    if (!(navigator.sendBeacon && navigator.sendBeacon(API + "/api/purchase", body))) {
      fetch(API + "/api/purchase", { method: "POST", body: body, keepalive: true, mode: "no-cors" }).catch(function () {});
    }
  }

  /* ---------- sending ---------- */
  function push(kind, key, variant, meta) {
    // A close marks the session: the next pages are counted to see if the visitor kept browsing.
    if (kind === "close") setC("_plx", "1", CLICK_TTL);
    queue.push([kind, key || null, variant || null, Date.now(), meta || null]);
    if (queue.length >= 40) flush();
  }
  function flush() {
    if (!queue.length) return;
    var body = JSON.stringify({ s: STORE, k: KEY, sid: sid, d: device, src: src, p: location.pathname.slice(0, 200), e: queue.splice(0, 50) });
    var url = API + "/api/collect";
    if (!(navigator.sendBeacon && navigator.sendBeacon(url, body))) {
      fetch(url, { method: "POST", body: body, keepalive: true, mode: "no-cors" }).catch(function () {});
    }
  }
  // Batched: one request when the page is left (or every 40 events). Keeps the panel inside the free plan.
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(); });
  window.addEventListener("pagehide", flush);

  /* ---------- elements ---------- */
  function info(el) {
    var vEl = el.hasAttribute("data-pulse-variant") ? el : el.querySelector("[data-pulse-variant]");
    return {
      key: el.getAttribute("data-pulse"),
      variant: vEl ? vEl.getAttribute("data-pulse-variant") : null,
      meta: { n: el.getAttribute("data-pulse-name"), t: el.getAttribute("data-pulse-type") },
    };
  }

  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      var el = en.target;
      if (en.isIntersecting && en.intersectionRatio >= 0.5) {
        el.__plT = setTimeout(function () {
          var i = info(el);
          if (!i.key || seen[i.key]) return;
          seen[i.key] = 1;
          push("view", i.key, i.variant, i.meta);
        }, VIEW_MS);
      } else clearTimeout(el.__plT);
    });
  }, { threshold: [0, 0.5] }) : null;

  function watch(root) {
    var list = (root || document).querySelectorAll("[data-pulse]");
    for (var i = 0; i < list.length; i++) {
      if (list[i].__pl) continue;
      list[i].__pl = 1;
      if (io) io.observe(list[i]);
    }
  }

  /* ---------- control group ----------
   * An element with holdout N (%) stays hidden for N% of visitors, always the same ones (hash of
   * session + element). Comparing who could see it with who could not gives the real extra sales.
   * Preview on the site: ?pulse_hold=<element key> (or "all"), ?pulse_hold=off to go back. */
  var HOLD = {}, ELIG = {}, holdCss = null;
  var forced = new URLSearchParams(location.search).get("pulse_hold");
  if (forced) setC("_plhold", forced, 36e5);
  forced = getC("_plhold");
  if (forced === "off") forced = null;
  function bucket(key) {
    var h = 0, s = sid + ":" + key;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h) % 100;
  }
  function setupHold(list) {
    var css = "";
    list.forEach(function (c) {
      var hold = +c.holdout || 0;
      if (!hold && forced !== c.key) return;
      c.test = true;
      if (forced === c.key || forced === "all" || bucket(c.key) < hold) {
        HOLD[c.key] = 1;
        css += c.selector + "{display:none!important;visibility:hidden!important}";
      }
    });
    if (!css) return;
    holdCss = document.createElement("style");
    holdCss.textContent = css;
    (document.head || document.documentElement).appendChild(holdCss);
    // Hidden modals would still block the page: close them as soon as they open.
    setInterval(closeHeld, 400);
  }
  function closeHeld() {
    selectors.forEach(function (c) {
      if (!HOLD[c.key]) return;
      try {
        var els = document.querySelectorAll(c.selector);
        for (var i = 0; i < els.length; i++) {
          var d = [els[i]].concat([].slice.call(els[i].querySelectorAll("dialog[open]")));
          d.forEach(function (x) { if (x.tagName === "DIALOG" && x.open && x.close) x.close(); });
        }
      } catch (e) {}
    });
  }

  var selectors = [];
  function applySelectors() {
    selectors.forEach(function (c) {
      try {
        var els = document.querySelectorAll(c.selector);
        for (var i = 0; i < els.length; i++) if (!els[i].hasAttribute("data-pulse")) els[i].setAttribute("data-pulse", c.key);
        // Both groups are counted the same way: the element was on the page.
        // Previews (?pulse_hold=...) never count.
        if (c.test && !forced && els.length && !ELIG[c.key]) {
          ELIG[c.key] = 1;
          push("elig", c.key, HOLD[c.key] ? "ctl" : "on");
        }
      } catch (e) {}
    });
    watch();
  }
  // Static file first (served free, refreshed when the panel publishes); the API is the fallback.
  function getConfig(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw r; return r.json(); });
  }
  getConfig(API + "/c/" + encodeURIComponent(STORE) + ".json")
    .catch(function () { return getConfig(API + "/api/config?s=" + encodeURIComponent(STORE)); })
    .catch(function () { return { elements: [] }; })
    .then(function (c) {
      selectors = (c.elements || []).filter(function (x) { return x.selector; });
      setupHold(selectors);
      applySelectors();
    })
    .catch(function () {});

  var mt;
  new MutationObserver(function () {
    clearTimeout(mt);
    mt = setTimeout(applySelectors, 300);
  }).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- clicks, closes, leads ---------- */
  var CLOSE = '[data-pulse-close],[aria-label*="echar" i],[aria-label*="close" i],[class*="close" i]';
  document.addEventListener("click", function (ev) {
    var t = ev.target;
    var el = t && t.closest && t.closest("[data-pulse]");
    if (!el) return;
    var i = info(el);
    var closeBtn = t.closest(CLOSE);
    if (closeBtn && el.contains(closeBtn) && closeBtn !== el) return push("close", i.key, i.variant);
    push("click", i.key, i.variant, i.meta);
    remember(i.key, i.variant);
  }, true);

  document.addEventListener("submit", function (ev) {
    var f = ev.target;
    var el = f && f.closest && f.closest("[data-pulse]");
    if (el && !ADD_RE.test(f.action || "")) {
      var i = info(el);
      push("lead", i.key, i.variant);
      remember(i.key, i.variant);
    }
  }, true);

  /* ---------- attribution: last click lives in a cookie and in the cart ---------- */
  function remember(key, variant) {
    var assisted = (getC("_plas") || "").split(",").filter(Boolean);
    if (assisted.indexOf(key) === -1) assisted.push(key);
    setC("_plas", assisted.slice(-6).join(","), CLICK_TTL);
    setC("_plc", [key, variant || "", Date.now()].join("|"), CLICK_TTL);
    tagCart();
  }
  function lastClick() {
    var c = (getC("_plc") || "").split("|");
    if (!c[0]) return null;
    return { key: c[0], variant: c[1] || null, at: +c[2] || 0 };
  }
  function pulseValue() {
    var c = lastClick();
    if (!c) return null;
    // pl1:key:variant:sid:source:assisted
    return ["pl1", c.key, c.variant || "", sid, src.replace(/:/g, ""), (getC("_plas") || "").replace(/:/g, "")].join(":");
  }
  var cartT;
  function tagCart() {
    if (!(window.Shopify && window.Shopify.shop)) return;
    clearTimeout(cartT);
    cartT = setTimeout(function () {
      var v = pulseValue();
      if (!v) return;
      origFetch("/cart/update.js", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attributes: { _pulse: v } }),
      }).catch(function () {});
    }, 400);
  }

  /* ---------- add to cart: credit the last clicked element ---------- */
  var lastAdd = 0;
  function onAdd() {
    // Themes often fire both a form submit and a fetch for one add to cart: count once.
    if (Date.now() - lastAdd < 3000) return;
    lastAdd = Date.now();
    var c = lastClick();
    if (c && Date.now() - c.at < ATC_TTL) push("atc", c.key, c.variant);
    tagCart();
  }
  // Shopify: /cart/add(.js)  Nuvemshop: /comprar/
  var ADD_RE = /\/cart\/add(\.js)?(\?|$)|\/comprar\/?(\?|$)/;
  var origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      var u = typeof input === "string" ? input : input && input.url;
      if (u && ADD_RE.test(u)) setTimeout(onAdd, 0);
    } catch (e) {}
    return origFetch.apply(window, arguments);
  };
  var xo = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) {
    try { if (ADD_RE.test(u)) setTimeout(onAdd, 0); } catch (e) {}
    return xo.apply(this, arguments);
  };
  document.addEventListener("submit", function (ev) {
    if (ADD_RE.test((ev.target && ev.target.action) || "")) onAdd();
  }, true);

  /* ---------- public API ---------- */
  window.Pulse = {
    purchase: sendPurchase,
    sid: sid,
  };

  /* ---------- theme A/B tests: the theme pushes {event:"ab_view", ab_test, ab_variant} to the dataLayer ----------
   * One "ab" entry per visitor and test (cookie _plab = sid#marks). The order carries the group in
   * the cart attribute _ab, written by the theme. */
  (function abScan() {
    var dl = window.dataLayer || [], c = (getC("_plab") || "").split("#");
    var sent = c[0] === sid ? c[1] || "" : "", before = sent;
    for (var i = 0; i < dl.length; i++) {
      var e = dl[i];
      if (!e || e.event !== "ab_view" || !e.ab_test || (e.ab_variant !== "A" && e.ab_variant !== "B")) continue;
      var k = "ab-" + String(e.ab_test).toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 60);
      var mark = k + "=" + e.ab_variant;
      if (("|" + sent + "|").indexOf("|" + mark + "|") > -1) continue;
      sent = sent ? sent + "|" + mark : mark;
      push("ab", k, e.ab_variant);
    }
    if (sent !== before) setC("_plab", sid + "#" + sent, CLICK_TTL);
  })();

  // Page views are only needed after a close (did the visitor keep browsing?).
  if (getC("_plx")) push("pv");
  watch();
})();
