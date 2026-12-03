export const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
export const brl = (n: number) => "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: n < 100 ? 2 : 0 });
export const short = (n: number) =>
  n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(".", ",") + " mil" : String(Math.round(n));
export const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1).replace(".", ",") + "%" : "0%");
/** Comparison with the previous period, hidden when the base is too small to mean anything. */
export function delta(now: number, prev: number, min = 50) {
  if (!prev || prev < min) return null;
  const d = Math.round(((now - prev) / prev) * 100);
  return { up: d >= 0, text: (d >= 0 ? "+" : "") + d + "%" };
}
export const PERIODS = [
  { d: 1, label: "Hoje" },
  { d: 7, label: "7 dias" },
];
// Raw events are kept 15 days (free database), so 30 days is gone until daily rollups exist.
export const parseDays = (v: unknown) => ([1, 7].includes(Number(v)) ? Number(v) : 7);
export const TYPE_LABEL: Record<string, string> = { popup: "Pop-ups", upsell: "Upsell", secao: "Banners e seções", cta: "Botões" };
export const TYPE_ICON: Record<string, string> = { popup: "🎁", upsell: "🛒", secao: "🖼️", cta: "🔘" };
