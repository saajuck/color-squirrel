import type { Rgba } from "./model";

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };

/** Compose `top` (avec son alpha) par-dessus `bottom` opaque. */
export function compositeOver(top: Rgba, bottom: Rgba): Rgba {
  const mix = (t: number, b: number) => Math.round(t * top.a + b * (1 - top.a));
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a: 1 };
}

/** Luminance relative WCAG 2 d'une couleur opaque. */
export function relativeLuminance(c: Rgba): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

/**
 * Ratio de contraste WCAG 2 entre un premier plan et un fond. Les transparences sont composées :
 * le fond sur du blanc (la page), puis le premier plan sur ce fond.
 */
export function contrastRatio(foreground: Rgba, background: Rgba): number {
  const bg = compositeOver(background, WHITE);
  const fg = compositeOver(foreground, bg);
  const [light, dark] = [relativeLuminance(fg), relativeLuminance(bg)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

export type WcagVerdict = { label: string; pass: boolean; threshold: number };

/** Verdicts WCAG 2.2 : texte courant, grand texte (≥ 24 px, ou ≥ 18,66 px gras), éléments d'interface. */
export function wcagVerdicts(ratio: number): WcagVerdict[] {
  // Les seuils se comparent au ratio non arrondi, comme le demande la norme.
  return [
    { label: "Texte courant AA", threshold: 4.5 },
    { label: "Texte courant AAA", threshold: 7 },
    { label: "Grand texte AA", threshold: 3 },
    { label: "Grand texte AAA", threshold: 4.5 },
    { label: "Interface et graphiques", threshold: 3 },
  ].map((v) => ({ ...v, pass: ratio >= v.threshold }));
}

/** Affichage habituel d'un ratio : tronqué (jamais arrondi vers le haut) à deux décimales. */
export function formatRatio(ratio: number): string {
  return `${(Math.floor(ratio * 100) / 100).toFixed(2).replace(".", ",")} : 1`;
}
