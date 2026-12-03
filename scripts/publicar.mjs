// Publishes Jelly on Cloudflare: writes each store's element config as a static file
// (public/c/<store>.json, read by pulse.js without costing a worker request), builds and deploys.
// Run after changing selectors or control groups in the panel:  npm run publicar
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { connect } from "./db.mjs";

const { q, close } = await connect();
const rows = await q("select store_id, key, selector, holdout from elements where active and selector is not null order by store_id, key");
const stores = await q("select id from stores");
await close();
rmSync("public/c", { recursive: true, force: true });
mkdirSync("public/c", { recursive: true });
for (const { id } of stores) {
  const elements = rows.filter((r) => r.store_id === id).map(({ key, selector, holdout }) => ({ key, selector, holdout }));
  writeFileSync(`public/c/${id}.json`, JSON.stringify({ elements }));
}
console.log(`config: ${stores.length} lojas, ${rows.length} elementos`);
if (!process.argv.includes("--so-config")) {
  execSync("npx opennextjs-cloudflare build && npx wrangler deploy", { stdio: "inherit" });
}
