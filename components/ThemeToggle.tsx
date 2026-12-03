"use client";
import { useEffect, useState } from "react";

const KEY = "jelly-theme";

/** Light/dark switch. Light is the default; the choice is saved and never follows the system. */
export default function ThemeToggle({ fixed = false }: { fixed?: boolean }) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  const flip = (ev: React.MouseEvent<HTMLButtonElement>) => {
    const next = !dark;
    const root = document.documentElement;
    const r = ev.currentTarget.getBoundingClientRect();
    root.style.setProperty("--vt-x", `${r.left + r.width / 2}px`);
    root.style.setProperty("--vt-y", `${r.top + r.height / 2}px`);
    const apply = () => {
      setDark(next);
      root.dataset.theme = next ? "dark" : "light";
    };
    // Circle that opens from the button (Onigiri), when the browser supports it.
    const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (d.startViewTransition && root.classList.contains("m")) d.startViewTransition(apply);
    else apply();
    try { localStorage.setItem(KEY, next ? "dark" : "light"); } catch {}
  };
  const label = dark ? "Usar modo claro" : "Usar modo escuro";
  return (
    <button type="button" className={`theme-btn${fixed ? " theme-fixed" : ""}`} onClick={flip} aria-label={label} title={label}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark
          ? <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>
          : <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />}
      </svg>
    </button>
  );
}
