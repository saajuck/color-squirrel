import { differenceCiede2000, parseHex, type Color } from "culori";
import type { Rgba } from "./model";

export const PAINT_BRANDS = ["Citadel", "Vallejo", "AK Interactive"] as const;
export type PaintBrand = (typeof PAINT_BRANDS)[number];

/** Une peinture du catalogue (`data/paints.json`, importé par `scripts/import-paints.mjs`). */
export type Paint = {
  brand: PaintBrand;
  name: string;
  code?: string;
  range: string;
  hex: string;
  /** Gamme translucide ou à effet (lavis, Contrast, encre, métal…) : sa couleur à plat ne dit pas tout. */
  special?: boolean;
};

export type PaintMatch = { paint: Paint; deltaE: number };

/**
 * Gammes pensées pour l'aérographe, les blindés, la maquette ou la bombe : un peintre de figurines au
 * pinceau ne les a pas sur sa table, et leurs teintes militaires (Dunkelgelb…) masquaient ses pots (#47).
 */
const NON_FIGURE = /\bair\b|airbrush|afv|mecha|panzer|naval|general|hobby/i;

/** La gamme est-elle une gamme de figurines au pinceau ? */
export function isFigureRange(range: string): boolean {
  return !NON_FIGURE.test(range);
}

export type MatchOptions = {
  brands?: readonly PaintBrand[];
  includeSpecial?: boolean;
  /** Ne garder que les gammes de figurines au pinceau (sans aérographe, blindés, maquette). */
  figuresOnly?: boolean;
  perBrand?: number;
  /**
   * Poids de la valeur dans l'écart (kL de CIEDE2000) : 1 = standard ; 2 tolère deux fois plus un écart
   * de clarté, comme pour un pot photographié dans l'ombre ou dans la lumière (#47).
   */
  lightnessTolerance?: number;
};

const metrics = new Map<number, ReturnType<typeof differenceCiede2000>>();
function deltaE2000(kL: number) {
  let metric = metrics.get(kL);
  if (!metric) {
    metric = differenceCiede2000(kL, 1, 1);
    metrics.set(kL, metric);
  }
  return metric;
}

/**
 * Peintures les plus proches d'une couleur, par marque, au sens de CIEDE2000 (écart perçu).
 * L'alpha est ignoré : un pot de peinture est opaque.
 */
export function nearestPaints(
  catalog: readonly Paint[],
  color: Rgba,
  {
    brands = PAINT_BRANDS,
    includeSpecial = false,
    figuresOnly = false,
    perBrand = 3,
    lightnessTolerance = 1,
  }: MatchOptions = {},
): Map<PaintBrand, PaintMatch[]> {
  const target: Color = { mode: "rgb", r: color.r / 255, g: color.g / 255, b: color.b / 255 };
  const distance = deltaE2000(lightnessTolerance);
  const result = new Map<PaintBrand, PaintMatch[]>(brands.map((b) => [b, []]));
  for (const paint of catalog) {
    const list = result.get(paint.brand);
    if (!list || (paint.special && !includeSpecial) || (figuresOnly && !isFigureRange(paint.range))) continue;
    const deltaE = distance(target, parsed(paint));
    // Une même peinture existe en plusieurs versions (pot, aérographe, bombe) : on n'en garde qu'une.
    const twin = list.findIndex((m) => m.paint.name === paint.name);
    if (twin >= 0) {
      if (deltaE >= list[twin].deltaE) continue;
      list.splice(twin, 1);
    }
    if (list.length < perBrand || deltaE < list[list.length - 1].deltaE) {
      list.push({ paint, deltaE });
      list.sort((a, b) => a.deltaE - b.deltaE);
      if (list.length > perBrand) list.pop();
    }
  }
  return result;
}

const cache = new WeakMap<Paint, Color>();
function parsed(paint: Paint): Color {
  let color = cache.get(paint);
  if (!color) {
    color = parseHex(paint.hex)!;
    cache.set(paint, color);
  }
  return color;
}

/** Lecture d'un écart CIEDE2000 (≈ 1 : à peine perceptible côte à côte). */
export function matchQuality(deltaE: number): "très proche" | "proche" | "approchant" | "éloigné" {
  if (deltaE < 2) return "très proche";
  if (deltaE < 5) return "proche";
  if (deltaE < 10) return "approchant";
  return "éloigné";
}

export function paintLabel(paint: Paint): string {
  return paint.code ? `${paint.name} (${paint.code})` : paint.name;
}
