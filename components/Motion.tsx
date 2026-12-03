"use client";
import { useEffect } from "react";

// Targets that rise in when they enter the screen (staggered per group).
const REVEAL = ".hello, .story .st, .sum > div, .todo .task, .elhead, .els .ec, .tbl .tr, .livebox, .panel, .empty";
// Numbers that count up the first time they show.
const COUNT = ".st b.num, .sum b.num, .ec-money b, .flow b.num, .live .num";

function countUp(el: HTMLElement) {
  if (el.dataset.counted) return;
  el.dataset.counted = "1";
  // Only touch a lone text node (keeps React's reference to it intact).
  const node = el.childNodes.length === 1 && el.firstChild?.nodeType === 3 ? (el.firstChild as Text) : null;
  if (!node) return;
  const text = node.nodeValue ?? "";
  const m = text.match(/\d[\d.]*(,\d+)?/);
  if (!m) return;
  const token = m[0];
  const dec = token.includes(",") ? token.split(",")[1].length : 0;
  const target = Number(token.replace(/\./g, "").replace(",", "."));
  if (!target) return;
  const start = performance.now();
  const dur = Math.min(1400, 600 + Math.log10(target + 1) * 180);
  const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: token.includes(".") || target >= 1000 });
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 4);
    node.nodeValue = text.replace(token, fmt(target * eased));
    if (t < 1) requestAnimationFrame(step);
    else node.nodeValue = text;
  };
  requestAnimationFrame(step);
}

export default function Motion() {
  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains("m")) return;

    const io = new IntersectionObserver(
      (entries) => {
        // stagger only the ones entering together
        let i = 0;
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          const el = en.target as HTMLElement;
          io.unobserve(el);
          el.style.setProperty("--d", `${Math.min(i++, 8) * 70}ms`);
          el.setAttribute("data-in", "");
          el.querySelectorAll<HTMLElement>(COUNT).forEach(countUp);
          if (el.matches(COUNT)) countUp(el);
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.08 },
    );

    const watched = new WeakSet<Element>();
    const scan = () => {
      document.querySelectorAll<HTMLElement>(REVEAL).forEach((el) => {
        if (watched.has(el) || el.hasAttribute("data-in")) return;
        watched.add(el);
        el.setAttribute("data-rv", "");
        io.observe(el);
      });
      // numbers outside reveal groups (e.g. live pill)
      document.querySelectorAll<HTMLElement>(".live .num").forEach(countUp);
    };
    scan();
    const mo = new MutationObserver(() => scan());
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);
  return null;
}
