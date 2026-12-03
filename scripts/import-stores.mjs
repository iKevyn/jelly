// Creates stores and their elements from a JSON file. Existing rows are left as they are.
// Usage: node --env-file=.env.prod scripts/import-stores.mjs scripts/stores.example.json
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { connect } from "./db.mjs";

const stores = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { q } = await connect();
for (const s of stores) {
  await q(
    `insert into stores(id, name, platform, domain, color, public_key, shot_hide_css) values ($1,$2,$3,$4,$5,$6,$7)
     on conflict (id) do nothing`,
    [s.id, s.name, s.platform, s.domain, s.color, "pk_" + randomBytes(12).toString("hex"), s.hide ?? null],
  );
  for (const [key, name, type, location, page, selector] of s.elements) {
    await q(
      `insert into elements(store_id, key, name, type, location, page_url, selector) values ($1,$2,$3,$4,$5,$6,$7)
       on conflict (store_id, key) do nothing`,
      [s.id, key, name, type, location, page, selector],
    );
  }
  const k = (await q("select public_key from stores where id = $1", [s.id]))[0].public_key;
  console.log(`${s.id}\t${k}\t${s.elements.length} elementos`);
}
