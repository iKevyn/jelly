"use client";
import { useState } from "react";

export default function CopyBox({ text }: { text: string }) {
  const [value, setValue] = useState(text);
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1800); } catch {}
  };
  return (
    <div className="panel digest">
      <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={Math.min(22, value.split("\n").length + 2)} aria-label="Texto do resumo" />
      <div className="digest-foot">
        <span className="help">Asteriscos viram negrito no WhatsApp.</span>
        <button className="btn" onClick={copy}>{done ? "Copiado" : "Copiar texto"}</button>
      </div>
    </div>
  );
}
