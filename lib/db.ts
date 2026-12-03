import "server-only";

type Row = Record<string, any>;
type QueryFn = (text: string, params?: unknown[]) => Promise<Row[]>;

import { SCHEMA } from "./schema.mjs";

let ready: Promise<QueryFn> | null = null;

async function connect(): Promise<QueryFn> {
  const url = process.env.DATABASE_URL;
  let q: QueryFn;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    q = (text, params = []) => sql.query(text, params as any[]) as Promise<Row[]>;
    for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) await q(stmt);
  } else {
    // Local development: embedded Postgres saved in .data/
    const { PGlite } = await import("@electric-sql/pglite");
    const g = globalThis as any;
    g.__pglite ??= new PGlite(process.cwd() + "/.data/pglite");
    const db = g.__pglite;
    await db.exec(SCHEMA);
    q = async (text, params = []) => (await db.query(text, params)).rows as Row[];
  }
  return q;
}

export async function sql<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  ready ??= connect().catch((e) => {
    ready = null;
    throw e;
  });
  const q = await ready;
  return (await q(text, params)) as T[];
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await sql<T>(text, params);
  return rows[0] ?? null;
}
