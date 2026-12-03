"use client";
import { useActionState } from "react";
import { acceptInvite } from "./actions";

export default function SignupForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(acceptInvite, undefined);
  return (
    <form action={action} key={state?.error}>
      <input type="hidden" name="token" value={token} />
      <label className="field"><span>Nome</span><input name="name" autoComplete="name" required autoFocus defaultValue={state?.name} /></label>
      <label className="field"><span>E-mail</span><input name="email" type="email" autoComplete="email" required defaultValue={state?.email} /></label>
      <label className="field"><span>Senha</span><input name="password" type="password" autoComplete="new-password" minLength={8} required placeholder="mínimo 8 caracteres" /></label>
      <label className="field"><span>Repita a senha</span><input name="password2" type="password" autoComplete="new-password" minLength={8} required /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <button className="btn full" disabled={pending}>{pending ? "Criando..." : "Criar acesso"}</button>
    </form>
  );
}
