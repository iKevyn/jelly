"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const EVERY = 300; // seconds

export default function AutoRefresh() {
  const router = useRouter();
  const [left, setLeft] = useState(EVERY);
  useEffect(() => {
    const t = setInterval(() => {
      setLeft((l) => {
        if (l <= 1) { router.refresh(); return EVERY; }
        return l - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [router]);
  const since = EVERY - left;
  return (
    <span className="sync" aria-live="off">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" /></svg>
      Atualizado <b>{since < 60 ? "agora" : `há ${Math.floor(since / 60)} min`}</b> · próxima em <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>
    </span>
  );
}
