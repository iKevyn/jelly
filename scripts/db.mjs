// Database connection for command line scripts (same rules as lib/db.ts).
import { SCHEMA } from "../lib/schema.mjs";

export async function connect() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    const q = (t, p = []) => sql.query(t, p);
    for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) await q(stmt);
    return { q, close: async () => {} };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(process.cwd() + "/.data/pglite");
  await db.exec(SCHEMA);
  return { q: async (t, p = []) => (await db.query(t, p)).rows, close: () => db.close() };
}
