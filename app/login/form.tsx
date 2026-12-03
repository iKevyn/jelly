"use client";
import { useActionState } from "react";
import { login } from "../actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action}>
      <label className="field"><span>E-mail</span><input name="email" type="email" autoComplete="email" required autoFocus={!state?.email} defaultValue={state?.email} key={state?.email} /></label>
      <label className="field"><span>Senha</span><input name="password" type="password" autoComplete="current-password" required autoFocus={!!state?.email} /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <button className="btn full" disabled={pending}>{pending ? "Entrando..." : "Entrar"}</button>
    </form>
  );
}
