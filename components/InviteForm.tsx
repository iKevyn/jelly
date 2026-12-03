"use client";
import { useActionState, useEffect, useState } from "react";
import { createInvite, type InviteState } from "@/app/admin/actions";

export default function InviteForm({ stores }: { stores: { id: string; name: string }[] }) {
  const [state, run, pending] = useActionState<InviteState, FormData>(createInvite, undefined);
  const [full, setFull] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (state?.link) { setFull(location.origin + state.link); setCopied(false); } }, [state]);
  return (
    <form action={run}>
      <div className="grid-form">
        <label className="field"><span>Loja</span>
          <select name="store" defaultValue="" required><option value="">Escolha</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </label>
        <label className="field"><span>Para quem (opcional)</span><input name="label" placeholder="ex: Lucas" /></label>
      </div>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      {state?.ok && <p className="ok" role="status">{state.ok}</p>}
      {full && (
        <div className="field"><span>Link</span>
          <div style={{ display: "flex", gap: 8 }}>
            <input readOnly value={full} onFocus={(e) => e.currentTarget.select()} style={{ flex: 1 }} />
            <button type="button" className="btn sm" onClick={() => { navigator.clipboard.writeText(full); setCopied(true); }}>{copied ? "Copiado" : "Copiar"}</button>
          </div>
        </div>
      )}
      <button className="btn sm" disabled={pending}>{pending ? "Criando..." : "Criar link"}</button>
    </form>
  );
}
