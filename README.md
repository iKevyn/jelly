<p align="center">
  <img src="assets/jelly.png" alt="Jelly mascot" width="120">
</p>

<h1 align="center">Jelly</h1>

<p align="center">Element analytics for online stores: for every pop-up, banner, upsell and button,<br>who saw it, who clicked, who bought and how much it sold.</p>

<p align="center">
  <img src="docs/screenshots/store.jpg" alt="Store dashboard" width="860">
</p>

> The interface is in Brazilian Portuguese. Screenshots use a fictional store (Acme Beauty) with generated data.

## Why

Stores keep adding pop-ups, upsells, quizzes and sticky buttons, but the analytics tools report pages and campaigns, not the pieces on the page. Jelly answers the question the team actually asks: *is this element worth keeping?*

## What it does

- **Tracks any element.** A small script (`public/pulse.js`) marks elements by CSS selector (set in the panel) or by a `data-pulse` attribute in the theme. It counts real views (50% visible for 0.8 s), clicks, closes and add to cart.
- **Attributes sales.** On click, the element is written to the cart (a hidden line attribute on Shopify) and to a root domain cookie, so it survives checkouts on a subdomain. The paid order webhook (Shopify, Yampi) credits the **last clicked element**; without webhooks, `Pulse.purchase()` on the thank you page does it.
- **Shows the element, not a name.** A screenshot robot (`scripts/shots.mjs`, headless Chrome) captures each element as it looks on the live site and warns when one disappears.
- **Tells you what to do.** Elements are ranked by revenue per thousand views, flagged when clicks drop or stop, and compared with similar elements in other stores. Optional control groups measure real lift.
- **A/B tests.** Splits visitors between two page versions and reports revenue per visit, monthly projection and a verdict, by source and device.
- **Weekly summary.** A ready to paste WhatsApp message with what sold, what needs attention and one suggestion.
- **Client access.** Admins see every store; each client sees only their own (enforced on the server in `lib/dal.ts`). Clients join through a one-time invite link.

<p align="center">
  <img src="docs/screenshots/elements.jpg" alt="Element detail with screenshot and recommendation" width="49%">
  <img src="docs/screenshots/weekly.jpg" alt="Weekly summary" width="49%">
</p>

## Architecture

```
 Store theme ── pulse.js ──▶  Jelly (Next.js on Cloudflare Workers) ──▶ Postgres (Neon)
                                ▲  /api/collect   events                local dev: PGlite
 Shopify / Yampi ── webhooks ──┘  /api/webhooks   paid orders
 Screenshot robot (any machine with Chrome) ── /api/robot/* ── element images
```

- **App**: Next.js 16 (App Router, server actions) built with OpenNext for Cloudflare Workers. A nightly cron in `worker.ts` trims raw events older than 15 days; daily aggregates are kept.
- **Database**: Postgres through `@neondatabase/serverless`. Without `DATABASE_URL` it falls back to an embedded PGlite database in `.data/`, so it runs locally with no setup.
- **Static config**: `npm run publicar` writes each store's selectors to `public/c/<store>.json`, so the tracking script reads them without a Worker request.

## Stack

Next.js 16, React 19, TypeScript, Postgres (Neon / PGlite), Cloudflare Workers + OpenNext, `jose` sessions, bcrypt, Playwright for screenshots, vanilla JS tracking script (no dependencies).

## Run locally

```bash
npm install
echo "AUTH_SECRET=$(openssl rand -hex 32)" > .env.local
echo "ROBOT_TOKEN=$(openssl rand -hex 24)" >> .env.local
node --env-file=.env.local scripts/setup.mjs admin "You" you@example.com "a-strong-password"
node --env-file=.env.local scripts/setup.mjs demo     # fictional store with fake traffic (local only)
npm run dev
```

## Deploy (Cloudflare Workers)

```bash
npx wrangler secret put DATABASE_URL
npx wrangler secret put AUTH_SECRET
npx wrangler secret put ROBOT_TOKEN
npm run publicar     # writes store config, builds with OpenNext and deploys
```

Install the script in the store theme, before `</body>`:

```html
<script src="https://YOUR-WORKER.workers.dev/pulse.js" data-store="STORE_ID" data-key="PUBLIC_KEY" defer></script>
```

Stores and elements can be created in the admin panel or imported from a JSON file (see `scripts/stores.example.json`). Screenshots: `PULSE_URL=https://YOUR-WORKER.workers.dev ROBOT_TOKEN=... node scripts/shots.mjs`.

## Known limits

- The collect endpoint is public by design (the script runs in the visitor's browser); the public key only keeps stores apart.
- Nuvemshop has no order webhook yet; use `Pulse.purchase()` on the thank you page.
