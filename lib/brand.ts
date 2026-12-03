// Turns a store's brand colors into the CSS variables the panel already uses.
// --lime (main action color) becomes the brand primary, --yellow (highlight) the brand accent.

const HEX = /^#[0-9a-f]{6}$/i;

function rgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Relative luminance (WCAG). */
export function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Text color that reads on top of the given background. */
export const ink = (hex: string) => (luminance(hex) > 0.4 ? "#202020" : "#ffffff");

export type Brand = { brand_primary: string | null; brand_accent: string | null };

export function brandVars(b: Brand): Record<string, string> | undefined {
  const p = b.brand_primary && HEX.test(b.brand_primary) ? b.brand_primary : null;
  if (!p) return undefined;
  const a = b.brand_accent && HEX.test(b.brand_accent) ? b.brand_accent : null;
  const vars: Record<string, string> = {
    "--lime": p,
    "--lime-2": `color-mix(in srgb, ${p} 86%, white)`,
    "--lime-ring": `color-mix(in srgb, ${p} 55%, black)`,
    "--on-lime": ink(p),
    "--accent-soft": `color-mix(in srgb, ${p} 12%, white)`,
    "--yellow": a ? `color-mix(in srgb, ${a} 70%, white)` : `color-mix(in srgb, ${p} 30%, white)`,
    "--yellow-soft": a ? `color-mix(in srgb, ${a} 16%, white)` : `color-mix(in srgb, ${p} 10%, white)`,
    "--on-yellow": "#202020",
  };
  return vars;
}
