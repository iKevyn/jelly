"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { one, sql } from "@/lib/db";
import { createSession } from "@/lib/session";

export type SignupState = { error?: string; email?: string; name?: string } | undefined;

export async function acceptInvite(_: SignupState, f: FormData): Promise<SignupState> {
  const token = String(f.get("token") ?? "");
  const name = String(f.get("name") ?? "").trim();
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const password = String(f.get("password") ?? "");
  const back = { email, name };
  if (!name || !email.includes("@")) return { error: "Preencha nome e e-mail.", ...back };
  if (password.length < 8) return { error: "A senha precisa ter pelo menos 8 caracteres.", ...back };
  if (password !== String(f.get("password2") ?? "")) return { error: "As senhas não são iguais.", ...back };
  const inv = await one<{ store_id: string }>("select store_id from invites where token = $1 and used_at is null and expires_at > now()", [token]);
  if (!inv) return { error: "Este link já foi usado ou expirou. Peça um novo.", ...back };
  if (await one("select 1 from users where email = $1", [email])) return { error: "Já existe um acesso com esse e-mail. Entre pela tela de login.", ...back };
  // Claim the invite first so the same link cannot create two users.
  const claimed = await one("update invites set used_at = now() where token = $1 and used_at is null and expires_at > now() returning 1", [token]);
  if (!claimed) return { error: "Este link já foi usado ou expirou. Peça um novo.", ...back };
  const u = await one<{ id: number }>(
    "insert into users(email, name, password_hash, role, store_id) values ($1,$2,$3,'client',$4) returning id",
    [email, name, await bcrypt.hash(password, 10), inv.store_id],
  );
  await sql("update invites set used_by = $2 where token = $1", [token, u!.id]);
  await createSession({ uid: u!.id, role: "client", store: inv.store_id });
  redirect(`/loja/${inv.store_id}`);
}
