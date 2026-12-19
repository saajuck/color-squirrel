import type { Pixels } from "./pixels";
import { linearToOklab } from "./wheel";

/**
 * Balance des blancs à partir d'un point neutre (#38) : on clique sur ce qui devrait être gris ou blanc
 * (charte grise, feuille blanche), et toute la photo est corrigée pour que ce repère redevienne gris.
 *
 * Correction diagonale (von Kries) en sRGB linéaire : un gain par canal, calculé pour que le repère
 * devienne un gris de même luminance. Simple et suffisante pour une dominante de lumière ou d'appareil.
 */

/** Point neutre, en coordonnées relatives (0–1) dans l'image : centre de l'échantillon. */
export type NeutralPoint = { x: number; y: number };

/** Gains linéaires par canal [r, g, b]. */
export type Gains = [number, number, number];

/** Côté du carré moyenné autour du clic, en pixels de l'image de travail. */
const SAMPLE = 7;
/** Repère refusé sous cette luminance (trop sombre pour juger une teinte). */
const MIN_LUMINANCE = 0.02;
/** Repère refusé au-dessus de ce chroma OKLab : c'est une couleur, pas un gris teinté par la lumière. */
const MAX_CHROMA = 0.1;
/** Repère refusé s'il exige un gain plus fort sur un canal. */
const MAX_GAIN = 4;

export class NeutralRejected extends Error {}

const LINEAR = Float64Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});

const toByte = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255);
};

/** Gains qui ramènent au gris le carré moyenné autour du point ; refuse un repère inutilisable. */
export function neutralGains({ data, width, height }: Pixels, point: NeutralPoint): Gains {
  const cx = Math.min(width - 1, Math.max(0, Math.floor(point.x * width)));
  const cy = Math.min(height - 1, Math.max(0, Math.floor(point.y * height)));
  const half = Math.floor(SAMPLE / 2);
  const sum = [0, 0, 0];
  let weight = 0;
  for (let y = Math.max(0, cy - half); y <= Math.min(height - 1, cy + half); y++) {
    for (let x = Math.max(0, cx - half); x <= Math.min(width - 1, cx + half); x++) {
      const o = (y * width + x) * 4;
      const alpha = data[o + 3] / 255;
      sum[0] += LINEAR[data[o]] * alpha;
      sum[1] += LINEAR[data[o + 1]] * alpha;
      sum[2] += LINEAR[data[o + 2]] * alpha;
      weight += alpha;
    }
  }
  if (weight === 0) throw new NeutralRejected("Ce point est transparent : il ne peut pas servir de repère neutre.");
  const [r, g, b] = sum.map((v) => v / weight);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (luminance < MIN_LUMINANCE) {
    throw new NeutralRejected("Ce point est trop sombre pour servir de repère neutre : choisis un gris clair ou un blanc.");
  }
  const [, a, bb] = linearToOklab(r, g, b);
  if (Math.hypot(a, bb) > MAX_CHROMA) {
    throw new NeutralRejected("Ce point est trop coloré pour servir de repère neutre : choisis un gris ou un blanc.");
  }
  const gains: Gains = [luminance / Math.max(r, 1e-6), luminance / Math.max(g, 1e-6), luminance / Math.max(b, 1e-6)];
  if (gains.some((k) => k > MAX_GAIN)) {
    throw new NeutralRejected("Ce point demande une correction trop forte : choisis un gris ou un blanc.");
  }
  return gains;
}

/** Copie de l'image corrigée par les gains (une table de 256 valeurs par canal). L'alpha est conservé. */
export function applyGains({ data, width, height }: Pixels, gains: Gains): Pixels {
  const tables = gains.map((k) => Uint8Array.from({ length: 256 }, (_, i) => toByte(LINEAR[i] * k)));
  const out = new Uint8ClampedArray(data.length);
  for (let o = 0; o < data.length; o += 4) {
    out[o] = tables[0][data[o]];
    out[o + 1] = tables[1][data[o + 1]];
    out[o + 2] = tables[2][data[o + 2]];
    out[o + 3] = data[o + 3];
  }
  return { data: out, width, height };
}

/** Un point neutre lu depuis un fichier ou la base : coordonnées relatives valides, sinon rien. */
export function parseNeutralPoint(value: unknown): NeutralPoint | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { x, y } = value as Record<string, unknown>;
  const valid = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;
  return valid(x) && valid(y) ? { x, y } : undefined;
}
