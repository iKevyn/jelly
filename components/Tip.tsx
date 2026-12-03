"use client";
import { useEffect, useState } from "react";

/** One line, context specific hint shown next to the feature it explains, until dismissed. */
export default function Tip({ id, children }: { id: string; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { setShow(!localStorage.getItem("jelly-tip-" + id)); } catch {}
  }, [id]);
  if (!show) return null;
  const close = () => { setShow(false); try { localStorage.setItem("jelly-tip-" + id, "1"); } catch {} };
  return (
    <div className="tip" role="note">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3z" /></svg>
      <span>{children}</span>
      <button type="button" onClick={close} aria-label="Dispensar dica">Entendi</button>
    </div>
  );
}
