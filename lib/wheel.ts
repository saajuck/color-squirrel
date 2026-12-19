import type { Rgba } from "./model";
import { hslToRgb255, normalizeAngle, rybToRgbHue } from "./ryb";

/**
 * Roue perceptive : angle = teinte de la roue de peintre RJB, rayon = **valeur** (clarté perçue,
 * le L d'OKLab), intensité = part de la chroma maximale affichable à cette teinte et cette valeur.
 * Contrairement au HSL, deux couleurs de même valeur donnent le même gris en noir et blanc.
 *
 * Les conversions OKLab ↔ sRGB sont écrites à la main (matrices de Björn Ottosson) car la roue
 * les appelle pour chaque pixel ; elles sont testées contre culori.
 */

/** Point de la roue : angle RJB (degrés), intensité (0–1), valeur (0 = noir, 1 = blanc). */
export type WheelPoint = { hue: number; c: number; l: number };

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** sRGB 0–1 → OKLab [L, a, b]. */
export function srgbToOklab(r: number, g: number, b: number): [number, number, number] {
  return linearToOklab(toLinear(r), toLinear(g), toLinear(b));
}

/** sRGB linéaire 0–1 → OKLab [L, a, b]. Pour les boucles par pixel, qui linéarisent via une table. */
export function linearToOklab(lr: number, lg: number, lb: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** OKLab → sRGB linéaire (non borné : une valeur hors de [0, 1] signale une couleur non affichable). */
function oklabToLinear(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/**
 * Tolérance de gamut. Entre le gris et une primaire, le segment OKLab sort très légèrement du cube
 * sRGB (de l'ordre de 1e-4 en linéaire) : sans marge, la dichotomie s'arrête bien avant la primaire.
 * L'écart toléré est invisible une fois la couleur bornée et arrondie.
 */
const GAMUT_EPS = 2e-3;
const isInside = (r: number, g: number, b: number) =>
  r >= -GAMUT_EPS &&
  r <= 1 + GAMUT_EPS &&
  g >= -GAMUT_EPS &&
  g <= 1 + GAMUT_EPS &&
  b >= -GAMUT_EPS &&
  b <= 1 + GAMUT_EPS;

const to255 = (v: number) => Math.round(Math.min(1, Math.max(0, toGamma(v))) * 255);

/** Valeur perçue d'une couleur (L d'OKLab, 0–1), l'alpha étant ignoré. */
export function valueOf(c: Rgba): number {
  return srgbToOklab(c.r / 255, c.g / 255, c.b / 255)[0];
}

/** OKLab → sRGB 0–255, borné au gamut (l'alpha vaut 1). */
export function oklabToRgba(L: number, a: number, b: number): Rgba {
  const [r, g, bb] = oklabToLinear(L, a, b);
  return { r: to255(r), g: to255(g), b: to255(bb), a: 1 };
}

/**
 * En dessous de ce chroma OKLCH absolu, une couleur est un neutre. Absolu et non relatif : dans les
 * sombres le chroma maximal est faible, et un gris à peine teinté y atteint vite une forte intensité (#33).
 */
export const NEUTRAL_CHROMA = 0.03;

/** Chroma OKLCH absolu : 0 pour un gris, ~0,03 déjà nettement teinté, jusqu'à ~0,32 pour les plus vives. */
export function chromaOf(c: Rgba): number {
  const [, a, b] = srgbToOklab(c.r / 255, c.g / 255, c.b / 255);
  return Math.hypot(a, b);
}

/** Le gris de même valeur : ce que donne la couleur en « noir et blanc ». */
export function valueGray(l: number): Rgba {
  const v = to255(Math.max(0, l) ** 3);
  return { r: v, g: v, b: v, a: 1 };
}

// Tables précalculées, un pas par degré RJB et par centième de valeur.
const HUES = 360;
const STEPS = 100;
let okHueTable: Float64Array | null = null;
let maxChromaTable: Float32Array | null = null;

/** Teinte OKLab (radians) de la couleur pure à chaque degré de la roue RJB. */
function okHues(): Float64Array {
  if (!okHueTable) {
    okHueTable = new Float64Array(HUES);
    for (let h = 0; h < HUES; h++) {
      const [r, g, b] = hslToRgb255(rybToRgbHue(h), 1, 0.5);
      const [, a, bb] = srgbToOklab(r / 255, g / 255, b / 255);
      okHueTable[h] = Math.atan2(bb, a);
    }
  }
  return okHueTable;
}

/** Plus grande chroma affichable en sRGB pour chaque (degré RJB, valeur), par dichotomie. */
function maxChromas(): Float32Array {
  if (!maxChromaTable) {
    const hues = okHues();
    maxChromaTable = new Float32Array(HUES * (STEPS + 1));
    for (let h = 0; h < HUES; h++) {
      const ca = Math.cos(hues[h]);
      const sa = Math.sin(hues[h]);
      for (let i = 0; i <= STEPS; i++) {
        const L = i / STEPS;
        let lo = 0;
        let hi = 0.4;
        for (let k = 0; k < 16; k++) {
          const mid = (lo + hi) / 2;
          const [r, g, b] = oklabToLinear(L, mid * ca, mid * sa);
          const inside = isInside(r, g, b);
          if (inside) lo = mid;
          else hi = mid;
        }
        maxChromaTable[h * (STEPS + 1) + i] = lo;
      }
    }
  }
  return maxChromaTable;
}

/** Couleur d'un point de la roue, en composantes 0–255. Sans allocation d'objet : appelé par pixel. */
export function wheelRgb(hue: number, c: number, l: number, out: [number, number, number]) {
  const value = Math.min(1, Math.max(0, l));
  // Teinte et chroma max interpolées entre les degrés et les pas de valeur voisins.
  const chroma = maxChromaAt(hue, value) * Math.min(1, Math.max(0, c));
  const angle = okAngleAt(hue);
  const [r, g, b] = oklabToLinear(value, chroma * Math.cos(angle), chroma * Math.sin(angle));
  out[0] = to255(r);
  out[1] = to255(g);
  out[2] = to255(b);
}

export function wheelPointToRgba(point: WheelPoint, alpha = 1): Rgba {
  const l = Math.min(1, Math.max(0, point.l));
  const angle = okAngleAt(point.hue);
  const chroma = exactMaxChroma(angle, l) * Math.min(1, Math.max(0, point.c));
  const [r, g, b] = oklabToLinear(l, chroma * Math.cos(angle), chroma * Math.sin(angle));
  return { r: to255(r), g: to255(g), b: to255(b), a: alpha };
}

/** Place une couleur sur la roue (l'alpha est ignoré). Un gris va sur l'axe, angle 0, intensité 0. */
export function rgbaToWheelPoint(color: Rgba): WheelPoint {
  const [L, a, b] = srgbToOklab(color.r / 255, color.g / 255, color.b / 255);
  const chroma = Math.hypot(a, b);
  if (chroma < 1e-3) return { hue: 0, c: 0, l: L };
  const hue = wheelHue(Math.atan2(b, a));
  const max = exactMaxChroma(okAngleAt(hue), L);
  return { hue, c: max > 0 ? Math.min(1, chroma / max) : 0, l: L };
}

/** Angle de la roue (degrés RJB) d'une teinte OKLab donnée en radians. */
export function wheelHue(okAngle: number): number {
  const hues = okHues();
  // Degré RJB dont la teinte OKLab est la plus proche, affiné entre ses deux voisins.
  let best = 0;
  let bestDiff = Infinity;
  for (let h = 0; h < HUES; h++) {
    const diff = angleDiff(hues[h], okAngle);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = h;
    }
  }
  const next = (best + 1) % HUES;
  const prev = (best + HUES - 1) % HUES;
  const side = angleDiff(hues[next], okAngle) < angleDiff(hues[prev], okAngle) ? next : prev;
  const span = angleDiff(hues[best], hues[side]);
  const t = span > 0 ? Math.min(1, bestDiff / span) : 0;
  return normalizeAngle(best + (side === next ? t : -t));
}

/** Chroma max exacte (dichotomie) pour une teinte OKLab et une valeur : pour les conversions ponctuelles. */
function exactMaxChroma(angle: number, l: number): number {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  let lo = 0;
  let hi = 0.4;
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    const [r, g, b] = oklabToLinear(l, mid * ca, mid * sa);
    const inside = isInside(r, g, b);
    if (inside) lo = mid;
    else hi = mid;
  }
  return lo;
}

function okAngleAt(hue: number): number {
  const hues = okHues();
  const hf = normalizeAngle(hue);
  const h0 = Math.floor(hf) % HUES;
  const h1 = (h0 + 1) % HUES;
  let dh = hues[h1] - hues[h0];
  if (dh > Math.PI) dh -= 2 * Math.PI;
  if (dh < -Math.PI) dh += 2 * Math.PI;
  return hues[h0] + (hf - Math.floor(hf)) * dh;
}

/** Chroma max interpolée dans la table (rapide, approchée) : pour le dessin pixel par pixel. */
function maxChromaAt(hue: number, l: number): number {
  const table = maxChromas();
  const hf = normalizeAngle(hue);
  const h0 = Math.floor(hf) % HUES;
  const h1 = (h0 + 1) % HUES;
  const th = hf - Math.floor(hf);
  const lf = Math.min(1, Math.max(0, l)) * STEPS;
  const l0 = Math.floor(lf);
  const l1 = Math.min(STEPS, l0 + 1);
  const tl = lf - l0;
  const at = (h: number, i: number) => table[h * (STEPS + 1) + i];
  return (1 - th) * ((1 - tl) * at(h0, l0) + tl * at(h0, l1)) + th * ((1 - tl) * at(h1, l0) + tl * at(h1, l1));
}

function angleDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % (2 * Math.PI);
  return d > Math.PI ? 2 * Math.PI - d : d;
}

/**
 * Position d'un point (origine au centre, 0° en haut, sens horaire). Par défaut le blanc est au
 * centre et le noir au bord ; `darkCenter` inverse.
 */
export function pointToXY(
  point: Pick<WheelPoint, "hue" | "l">,
  radius: number,
  darkCenter = false,
): { x: number; y: number } {
  const rho = darkCenter ? point.l : 1 - point.l;
  const theta = (point.hue * Math.PI) / 180;
  return { x: radius * rho * Math.sin(theta), y: -radius * rho * Math.cos(theta) };
}

/** Inverse de `pointToXY` ; un clic hors du disque est ramené sur le bord. */
export function xyToPoint(x: number, y: number, radius: number, darkCenter = false): Pick<WheelPoint, "hue" | "l"> {
  const rho = Math.min(1, Math.hypot(x, y) / radius);
  return { hue: normalizeAngle((Math.atan2(x, -y) * 180) / Math.PI), l: darkCenter ? rho : 1 - rho };
}

/** Une couleur de l'onglet est « à l'intensité de la roue » si elle en est proche ; sinon on l'atténue. */
export const INTENSITY_TOLERANCE = 0.25;
