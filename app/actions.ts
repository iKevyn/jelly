"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { one, sql } from "@/lib/db";
import { createSession, deleteSession } from "@/lib/session";

export type LoginState = { error?: string; email?: string } | undefined;

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Preencha e-mail e senha.", email };
  // 5 wrong passwords in 15 minutes lock the e-mail for the rest of that window.
  const fails = await one<{ c: number }>("select count(*)::int c from login_fails where email = $1 and ts > now() - interval '15 minutes'", [email]);
  if ((fails?.c ?? 0) >= 5) return { error: "Muitas tentativas. Espere 15 minutos e tente de novo.", email };
  const u = await one<{ id: number; password_hash: string; role: "admin" | "client"; store_id: string | null }>(
    "select id, password_hash, role, store_id from users where email = $1",
    [email],
  );
  // Compare even when the user does not exist, so timing does not reveal valid e-mails.
  const ok = await bcrypt.compare(password, u?.password_hash ?? "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv");
  if (!u || !ok) {
    await sql("insert into login_fails(email) values ($1)", [email]);
    await sql("delete from login_fails where ts < now() - interval '1 day'");
    return { error: "E-mail ou senha incorretos.", email };
  }
  await sql("delete from login_fails where email = $1", [email]);
  await createSession({ uid: u.id, role: u.role, store: u.store_id });
  redirect(u.role === "admin" ? "/admin" : `/loja/${u.store_id}`);
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
