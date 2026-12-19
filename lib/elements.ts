import type { FamilyImage } from "./color-families";
import type { Rgba } from "./model";
import { NEUTRAL_CHROMA, oklabToRgba, wheelHue } from "./wheel";

/**
 * Élément peint (#36) : la région reliée au point cliqué par de petits pas de couleur, en ne passant
 * que par des pixels colorés. Un dégradé (ombre → lumière, teinte qui tourne) reste d'un seul tenant ;
 * un bord franc l'arrête. Les neutres (fond sombre, noirs, gris) ne servent pas de pont : sans cette
 * règle, la sélection traversait le fond et prenait presque toute l'image.
 */

/** Écart OKLab maximal entre deux pixels voisins d'un même élément. */
export const DEFAULT_TOLERANCE = 0.05;
export const MIN_TOLERANCE = 0.02;
export const MAX_TOLERANCE = 0.1;
/** Part des pixels (les plus sombres, les plus clairs) qui donne la teinte des ombres et des lumières. */
const EDGE_SHARE = 0.2;
const RAMP_STEPS = 5;
/** Tons purs : dans chaque tranche de valeur, on garde les pixels les plus saturés (ce quart-là). */
const PURE_SHARE = 0.25;

/** Tranches de valeur gardées pour chercher les pots : la 1re, la 3e et la 5e des 5 tranches. */
export const PAINT_BANDS = [
  { step: 0, label: "Ombres" },
  { step: 2, label: "Tons moyens" },
  { step: 4, label: "Lumières" },
] as const;

/** Pixels de l'élément sous (x, y), en pixels de l'image d'analyse ; null si ce point est neutre ou transparent. */
export function selectElement(image: FamilyImage, x: number, y: number, tolerance = DEFAULT_TOLERANCE): Uint8Array | null {
  const { width, height } = image;
  const seed = y * width + x;
  const colored = (i: number) => image.opaque[i] === 1 && image.chroma[i] >= NEUTRAL_CHROMA;
  if (x < 0 || y < 0 || x >= width || y >= height || !colored(seed)) return null;
  const mask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  mask[seed] = 1;
  queue[tail++] = seed;
  const limit = tolerance * tolerance;
  const visit = (from: number, to: number) => {
    if (mask[to] || !colored(to)) return;
    const dL = image.L[from] - image.L[to];
    const da = image.a[from] - image.a[to];
    const db = image.b[from] - image.b[to];
    if (dL * dL + da * da + db * db >= limit) return;
    mask[to] = 1;
    queue[tail++] = to;
  };
  while (head < tail) {
    const i = queue[head++];
    const px = i % width;
    if (px > 0) visit(i, i - 1);
    if (px < width - 1) visit(i, i + 1);
    if (i >= width) visit(i, i - width);
    if (i < width * (height - 1)) visit(i, i + width);
  }
  return mask;
}

export type ElementSummary = {
  /** Part des pixels (opaques) de l'image. */
  share: number;
  /** Jusqu'à 5 tons, de l'ombre à la lumière. */
  ramp: Rgba[];
  /** Teinte des ombres et des lumières sur la roue de l'app (degrés RJB)… */
  shadowHue: number;
  lightHue: number;
  /** … et en teinte OKLCH (degrés), pour les nommer comme les familles. */
  shadowOkHue: number;
  lightOkHue: number;
  /** Rotation de teinte des ombres vers les lumières, par le plus court chemin (−180 à 180°). */
  drift: number;
  /**
   * Tons purs des ombres, des tons moyens et des lumières (#47) : dans chacune de ces tranches de valeur,
   * moyenne des pixels les plus saturés. Une peinture fondue (reflets, voisins, flou, JPEG) perd surtout
   * de la saturation ; ses pixels les plus saturés sont ceux qui ressemblent le plus au pot.
   */
  paintTones: { label: (typeof PAINT_BANDS)[number]["label"]; color: Rgba }[];
};

/** Rampe et dérive de teinte d'un élément. */
export function describeElement(image: FamilyImage, mask: Uint8Array): ElementSummary {
  const members: number[] = [];
  let opaque = 0;
  for (let i = 0; i < mask.length; i++) {
    if (image.opaque[i]) opaque++;
    if (mask[i]) members.push(i);
  }
  members.sort((p, q) => image.L[p] - image.L[q]);
  const mean = (slice: number[]) => {
    let L = 0;
    let a = 0;
    let b = 0;
    for (const i of slice) {
      L += image.L[i];
      a += image.a[i];
      b += image.b[i];
    }
    return [L / slice.length, a / slice.length, b / slice.length] as const;
  };
  const band = (k: number) =>
    members.slice(Math.floor((k * members.length) / RAMP_STEPS), Math.floor(((k + 1) * members.length) / RAMP_STEPS));
  const ramp: Rgba[] = [];
  for (let k = 0; k < RAMP_STEPS; k++) {
    const slice = band(k);
    if (slice.length > 0) ramp.push(oklabToRgba(...mean(slice)));
  }
  const paintTones: ElementSummary["paintTones"] = [];
  for (const { step, label } of PAINT_BANDS) {
    const slice = band(step).sort((p, q) => image.chroma[q] - image.chroma[p]);
    const pure = slice.slice(0, Math.max(1, Math.round(slice.length * PURE_SHARE)));
    if (slice.length > 0) paintTones.push({ label, color: oklabToRgba(...mean(pure)) });
  }
  // Teinte d'un groupe : angle de la moyenne des vecteurs (a, b), donc pondérée par la chroma.
  const angleOf = (slice: number[]) => {
    const [, a, b] = mean(slice);
    return Math.atan2(b, a);
  };
  const edge = Math.max(1, Math.round(members.length * EDGE_SHARE));
  const shadowAngle = angleOf(members.slice(0, edge));
  const lightAngle = angleOf(members.slice(-edge));
  const shadowHue = wheelHue(shadowAngle);
  const lightHue = wheelHue(lightAngle);
  const toDeg = (angle: number) => ((angle * 180) / Math.PI + 360) % 360;
  return {
    share: members.length / Math.max(1, opaque),
    ramp,
    shadowHue,
    lightHue,
    shadowOkHue: toDeg(shadowAngle),
    lightOkHue: toDeg(lightAngle),
    drift: ((lightHue - shadowHue + 540) % 360) - 180,
    paintTones,
  };
}
