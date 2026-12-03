"use server";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { sql, one } from "@/lib/db";
import { requireAdmin, requireStore } from "@/lib/dal";

export type FormState = { error?: string; ok?: string } | undefined;
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const slug = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

export async function createUser(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const email = s(f, "email").toLowerCase(), name = s(f, "name"), password = s(f, "password");
  const role = s(f, "role") === "admin" ? "admin" : "client";
  const store = role === "client" ? s(f, "store") : null;
  if (!email.includes("@") || !name) return { error: "Preencha nome e e-mail." };
  if (password.length < 8) return { error: "A senha precisa ter pelo menos 8 caracteres." };
  if (role === "client" && !(await one("select 1 from stores where id = $1", [store]))) return { error: "Escolha a loja do cliente." };
  if (await one("select 1 from users where email = $1", [email])) return { error: "Já existe um usuário com esse e-mail." };
  await sql("insert into users(email, name, password_hash, role, store_id) values ($1,$2,$3,$4,$5)", [email, name, await bcrypt.hash(password, 10), role, store]);
  revalidatePath("/admin/usuarios");
  return { ok: `${name} já pode entrar com ${email}.` };
}

export async function resetPassword(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const id = Number(s(f, "id")), password = s(f, "password");
  if (password.length < 8) return { error: "Mínimo de 8 caracteres." };
  await sql("update users set password_hash = $2 where id = $1", [id, await bcrypt.hash(password, 10)]);
  return { ok: "Senha trocada." };
}

export async function deleteUser(f: FormData) {
  const me = await requireAdmin();
  const id = Number(s(f, "id"));
  if (id === me.id) return;
  await sql("delete from users where id = $1", [id]);
  revalidatePath("/admin/usuarios");
}

export async function createStore(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const name = s(f, "name");
  const id = slug(s(f, "id") || name);
  const domain = s(f, "domain").replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase();
  const platform = ["shopify", "nuvemshop", "outra"].includes(s(f, "platform")) ? s(f, "platform") : "shopify";
  const color = /^#[0-9a-f]{6}$/i.test(s(f, "color")) ? s(f, "color") : "#e8e8ed";
  if (!name || !id || !domain) return { error: "Preencha nome e domínio." };
  if (await one("select 1 from stores where id = $1", [id])) return { error: "Já existe uma loja com esse identificador." };
  await sql(
    "insert into stores(id, name, platform, domain, color, public_key, webhook_secret) values ($1,$2,$3,$4,$5,$6,$7)",
    [id, name, platform, domain, color, "pk_" + randomBytes(12).toString("hex"), s(f, "webhook_secret") || null],
  );
  revalidatePath("/admin/lojas");
  return { ok: `${name} criada. Agora instale o script no tema.` };
}

export async function updateStore(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const id = s(f, "id");
  await sql("update stores set webhook_secret = $2, shot_hide_css = $3 where id = $1", [id, s(f, "webhook_secret") || null, s(f, "shot_hide_css") || null]);
  revalidatePath("/admin/lojas");
  return { ok: "Salvo." };
}

export async function updateBrand(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const hex = (k: string) => (/^#[0-9a-f]{6}$/i.test(s(f, k)) ? s(f, k) : null);
  await sql("update stores set brand_primary = $2, brand_accent = $3, brand_locked = $4, brand_at = now() where id = $1",
    [s(f, "id"), hex("brand_primary"), hex("brand_accent"), f.get("brand_locked") !== null]);
  revalidatePath("/admin/lojas");
  revalidatePath(`/loja/${s(f, "id")}`);
  return { ok: "Identidade salva." };
}

export async function upsertElement(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const store = s(f, "store");
  await requireStore(store);
  const key = slug(s(f, "key") || s(f, "name"));
  const type = ["popup", "upsell", "secao", "cta"].includes(s(f, "type")) ? s(f, "type") : "secao";
  if (!key || !s(f, "name")) return { error: "Dê um nome ao elemento." };
  await sql(
    `insert into elements(store_id, key, name, type, location, page_url, selector, active, holdout)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     on conflict (store_id, key) do update set name = $3, type = $4, location = $5, page_url = $6, selector = $7, active = $8, holdout = $9`,
    [store, key, s(f, "name"), type, s(f, "location") || null, s(f, "page_url") || "/", s(f, "selector") || null, f.get("active") !== null,
     [0, 5, 10, 20, 50].includes(Number(s(f, "holdout"))) ? Number(s(f, "holdout")) : 0],
  );
  revalidatePath(`/loja/${store}`);
  revalidatePath("/admin/lojas");
  return { ok: "Elemento salvo." };
}

export type InviteState = { error?: string; ok?: string; link?: string } | undefined;

/** Single-use link that lets a client create their own login, locked to one store. Valid 7 days. */
export async function createInvite(_: InviteState, f: FormData): Promise<InviteState> {
  const me = await requireAdmin();
  const store = s(f, "store");
  if (!(await one("select 1 from stores where id = $1", [store]))) return { error: "Escolha a loja." };
  const token = randomBytes(18).toString("base64url");
  await sql("insert into invites(token, store_id, label, created_by, expires_at) values ($1,$2,$3,$4, now() + interval '7 days')",
    [token, store, s(f, "label") || null, me.id]);
  revalidatePath("/admin/usuarios");
  return { ok: "Link criado. Vale 7 dias e só pode ser usado uma vez.", link: `/convite/${token}` };
}

export async function revokeInvite(f: FormData) {
  await requireAdmin();
  await sql("delete from invites where token = $1 and used_at is null", [s(f, "token")]);
  revalidatePath("/admin/usuarios");
}
