// Pulls each store's official favicon (square icon) into stores.brand_icon.
// Run: node --env-file=.env.prod scripts/icons.mjs   (ONLY=store to limit)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connect } from "./db.mjs";

const { q } = await connect();
const tmp = mkdtempSync(join(tmpdir(), "jelly-icons-"));
const UA = { "User-Agent": "Mozilla/5.0 (Macintosh) JellyIcons/1.0" };
const stores = await q("select id, domain from stores where brand_locked = false" + (process.env.ONLY ? " and id = $1" : ""), process.env.ONLY ? [process.env.ONLY] : []);

for (const s of stores) {
  try {
    const base = `https://${s.domain.replace(/^https?:\/\//, "")}/`;
    const html = await (await fetch(base, { headers: UA, redirect: "follow" })).text();
    const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0])
      .map((t) => ({ rel: (t.match(/rel=["']([^"']+)/i) || [])[1] || "", href: (t.match(/href=["']([^"']+)/i) || [])[1] }))
      .filter((l) => l.href && /icon/i.test(l.rel));
    links.sort((a, b) => (/apple/i.test(b.rel) ? 1 : 0) - (/apple/i.test(a.rel) ? 1 : 0));
    let url = links[0]?.href ?? "/favicon.ico";
    url = new URL(url.startsWith("//") ? "https:" + url : url, base).toString();
    if (/\/cdn\/shop\//.test(url)) { const u = new URL(url); u.searchParams.set("width", "192"); u.searchParams.set("height", "192"); url = u.toString(); }
    const buf = Buffer.from(await (await fetch(url, { headers: UA })).arrayBuffer());
    const src = join(tmp, s.id + "-src"), out = join(tmp, s.id + ".png");
    writeFileSync(src, buf);
    execFileSync("sips", ["-s", "format", "png", "-Z", "128", src, "--out", out], { stdio: "ignore" });
    const png = readFileSync(out);
    await q("update stores set brand_icon = $2, brand_at = now() where id = $1", [s.id, png]);
    console.log(`ok  ${s.id}  ${png.length}B  ${url.slice(0, 90)}`);
  } catch (e) {
    console.log(`err ${s.id}  ${e.message}`);
  }
}
process.exit(0);
