import { HARMONIES, HUE_OFFSETS, type HarmonyKind } from "./harmonies";
import { normalizeAngle } from "./ryb";
import type { WheelPoint } from "./wheel";

/** Couleur pondérée, placée sur la roue (teinte RJB, valeur, intensité), avec son chroma OKLCH absolu. */
export type WeightedPoint = { point: WheelPoint; chroma: number; share: number };

export type DetectedHarmony = {
  kind: HarmonyKind;
  /** 0–1 : part du poids coloré qui tombe près des points de l'harmonie, pénalisée par les points vides. */
  score: number;
  /** Base à reprendre dans la roue : angle trouvé, valeur et intensité de la couleur dominante. */
  base: WheelPoint;
};

/**
 * En dessous de ce chroma OKLCH absolu, une couleur est un neutre et ne pèse pas dans la détection.
 * Absolu et non relatif : dans les sombres le chroma maximal est faible, et un gris à peine teinté y
 * atteignait une intensité relative de 0,15 (#33).
 */
export const NEUTRAL_CHROMA = 0.03;
/** Sous cette part de couleurs franches, la palette est surtout neutre : pas d'harmonie à lire. */
export const MIN_CHROMATIC_SHARE = 0.1;
/** Écart angulaire typique toléré autour d'un point d'harmonie (degrés RJB). */
const SPREAD = 20;
/** Part du poids qu'un point d'harmonie doit recevoir pour compter comme présent. */
const MIN_VERTEX_WEIGHT = 0.05;
/** Monochrome : toutes les teintes à moins de cet écart de la teinte dominante. */
const MONO_SECTOR = 15;

const angleDiff = (a: number, b: number) => {
  const d = Math.abs(normalizeAngle(a) - normalizeAngle(b)) % 360;
  return d > 180 ? 360 - d : d;
};

/**
 * Score d'un schéma d'angles posé en `base` : chaque couleur va au point le plus proche, rapporte son
 * poids selon la distance (gaussienne), et chaque point resté sans couleur fait baisser le score.
 */
function fit(
  colors: { hue: number; w: number }[],
  total: number,
  offsets: number[],
  base: number,
) {
  const vertexWeight = offsets.map(() => 0);
  let sum = 0;
  for (const { hue, w } of colors) {
    let best = 0;
    let bestD = Infinity;
    offsets.forEach((o, i) => {
      const d = angleDiff(hue, base + o);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    const g = Math.exp(-((bestD / SPREAD) ** 2));
    vertexWeight[best] += w * g;
    sum += w * g;
  }
  const covered = vertexWeight.filter(
    (v) => v >= MIN_VERTEX_WEIGHT * total,
  ).length;
  return { score: (sum / total) * (covered / offsets.length), vertexWeight };
}

/**
 * Harmonies qui décrivent le mieux une palette, de la plus probable à la moins probable (au plus
 * `limit`). Poids d'une couleur = part × intensité ; les neutres sont ignorés. Si les couleurs
 * franches pèsent moins de 10 % de la palette, aucune harmonie n'est proposée. À score égal, le schéma le plus simple passe devant.
 */
export function detectHarmonies(
  colors: WeightedPoint[],
  limit = 3,
): DetectedHarmony[] {
  const chromatic = colors
    .filter((c) => c.chroma >= NEUTRAL_CHROMA && c.share > 0)
    .map((c) => ({ ...c, w: c.share * c.point.c, hue: c.point.hue }));
  const total = chromatic.reduce((s, c) => s + c.w, 0);
  const chromaticShare = chromatic.reduce((s, c) => s + c.share, 0);
  if (total === 0 || chromaticShare < MIN_CHROMATIC_SHARE) return [];
  const dominant = chromatic.reduce((a, b) => (b.w > a.w ? b : a));
  const results: DetectedHarmony[] = [];

  for (const { kind } of HARMONIES) {
    if (kind === "monochrome") {
      const inSector = chromatic.every(
        (c) => angleDiff(c.hue, dominant.hue) <= MONO_SECTOR,
      );
      // Une seule teinte présente : monochrome certain, sinon il ne s'applique pas.
      if (inSector) results.push({ kind, score: 1, base: dominant.point });
      continue;
    }
    const offsets = HUE_OFFSETS[kind];
    let best = { score: -1, angle: 0, vertexWeight: [] as number[] };
    for (let angle = 0; angle < 360; angle++) {
      const r = fit(chromatic, total, offsets, angle);
      if (r.score > best.score)
        best = { score: r.score, angle, vertexWeight: r.vertexWeight };
    }
    // La base de la roue est le point 0 : on fait tourner le schéma pour que ce soit le point le plus chargé.
    const heaviest = best.vertexWeight.indexOf(Math.max(...best.vertexWeight));
    const baseHue = normalizeAngle(best.angle + offsets[heaviest]);
    const rotated = offsets.map((o) => normalizeAngle(o - offsets[heaviest]));
    // Seules les harmonies symétriques supportent cette rotation sans changer de forme.
    const sameShape =
      [...rotated].sort((a, b) => a - b).join() ===
      [...offsets.map(normalizeAngle)].sort((a, b) => a - b).join();
    const hue = sameShape ? baseHue : normalizeAngle(best.angle);
    results.push({
      kind,
      score: best.score,
      base: { hue, l: dominant.point.l, c: dominant.point.c },
    });
  }

  const size = (k: HarmonyKind) =>
    k === "monochrome" ? 1 : HUE_OFFSETS[k].length;
  return results
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || size(a.kind) - size(b.kind))
    .slice(0, limit);
}
