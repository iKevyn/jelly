import "server-only";
import type { Alert, ElementStat, Summary } from "./stats";

const brl = (v: number) => "R$ " + Math.round(v).toLocaleString("pt-BR");
const day = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/**
 * Weekly WhatsApp summary for the client: short, plain words, no dashes.
 * Built from the same numbers the panel shows, so nothing here can disagree with the screen.
 */
export function weeklyDigest(store: string, sum: Summary, els: ElementStat[], alerts: Alert[]) {
  const to = new Date(), from = new Date(to.getTime() - 7 * 86400_000);
  const lines: string[] = [];
  lines.push(`*Resumo da semana · ${store}* (${day(from)} a ${day(to)})`);
  lines.push("");
  const d = sum.prev.revenue >= 50 ? Math.round(((sum.revenue - sum.prev.revenue) / sum.prev.revenue) * 100) : null;
  lines.push(`Vendas que passaram pelos elementos: *${brl(sum.revenue)}*${d != null ? ` (${d >= 0 ? "+" : ""}${d}% vs semana anterior)` : ""}`);

  const proven = els.filter((e) => e.hold?.decided && e.hold.extra > 0);
  if (proven.length) {
    const total = proven.reduce((a, e) => a + e.hold!.extra, 0);
    lines.push(`Venda extra comprovada pelo grupo de controle: *${brl(total)}*`);
  }

  const top = els.filter((e) => e.rank != null && e.revenue > 0).sort((a, b) => b.rpm - a.rpm).slice(0, 3);
  if (top.length) {
    lines.push("", "*O que mais rendeu* (a cada mil pessoas que viram)");
    top.forEach((e, i) => lines.push(`${i + 1}. ${e.name}: ${brl(e.rpm)}`));
  }

  const bad = alerts.filter((a) => a.kind !== "good").slice(0, 2);
  if (bad.length) {
    lines.push("", "*Atenção*");
    bad.forEach((a) => lines.push(`• ${a.title}`));
  }

  const next = els.find((e) => e.action === "desligar") ?? els.find((e) => e.action === "consertar") ?? els.find((e) => e.action === "testar");
  if (next) {
    lines.push("", "*Sugestão da semana*");
    const verb = next.action === "desligar" ? "Desligar" : next.action === "consertar" ? "Consertar" : "Testar uma versão nova de";
    lines.push(`• ${verb} ${next.name}. ${next.actionText}`);
  }
  // Belt and braces: the client copy never carries long dashes.
  return lines.join("\n").replace(/\s[–—]\s/g, ", ").replace(/[–—]/g, ",");
}
