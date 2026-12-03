"use client";
import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/app/admin/actions";

/** Small wrapper: a form bound to a server action that shows its error or success message. */
export default function ActionForm({ action, children, submit, className, reset = true }: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  children: ReactNode; submit: string; className?: string; reset?: boolean;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className={className} key={reset && state?.ok ? state.ok : undefined}>
      {children}
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      {state?.ok && <p className="ok" role="status">{state.ok}</p>}
      <button className="btn sm" disabled={pending}>{pending ? "Salvando..." : submit}</button>
    </form>
  );
}
