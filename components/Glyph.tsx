/** Small line icons (one consistent set instead of emoji), drawn with currentColor. */
const P: Record<string, React.ReactNode> = {
  popup: <><rect x="3.5" y="5" width="17" height="14" rx="3" /><path d="M3.5 9h17M15.5 7h2" /></>,
  upsell: <><path d="M3 4h2.2l2 11h10.3l2-8H7" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="16.5" cy="19.5" r="1.3" /><path d="M13 8.5v4M11 10.5h4" /></>,
  secao: <><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><path d="M3.5 15l4.5-4.5 4 4 2.5-2.5 6 6" /><circle cx="15.5" cy="9" r="1.5" /></>,
  cta: <><rect x="3" y="7" width="18" height="10" rx="5" /><path d="M8 12h8" /></>,
  order: <><path d="M5 8h14l-1.2 11.2a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3z" /><path d="M9 10V7a3 3 0 0 1 6 0v3" /></>,
  atc: <><path d="M3 4h2.2l2 11h10.3l2-8H7" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="16.5" cy="19.5" r="1.3" /></>,
  lead: <><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="M4 7l8 6 8-6" /></>,
  click: <><path d="M9 4v8.5l-1.7-1.7a1.6 1.6 0 0 0-2.3 2.3l4.5 4.9c.9 1 2.1 1.5 3.4 1.5H15a4 4 0 0 0 4-4v-3.5a1.5 1.5 0 0 0-3 0v-1a1.5 1.5 0 0 0-3 0V10a1.5 1.5 0 0 0-3 0V4a1.5 1.5 0 0 0-3 0" /></>,
};

export default function Glyph({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name] ?? P.secao}
    </svg>
  );
}
