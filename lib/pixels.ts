import type { Rgba } from "./model";
import { valueGray } from "./wheel";

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

export const SAMPLE_SIZES = [1, 3, 5] as const;
export type SampleSize = (typeof SAMPLE_SIZES)[number];

/**
 * Couleur moyenne d'un carré `size`×`size` centré sur (x, y), tronqué aux bords de l'image.
 * La moyenne est pondérée par l'alpha, pour qu'un pixel transparent ne tire pas la teinte vers le noir.
 */
export function sampleAverage({ data, width, height }: Pixels, x: number, y: number, size: SampleSize): Rgba {
  const half = Math.floor(size / 2);
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  let count = 0;
  for (let py = Math.max(0, y - half); py <= Math.min(height - 1, y + half); py++) {
    for (let px = Math.max(0, x - half); px <= Math.min(width - 1, x + half); px++) {
      const o = (py * width + px) * 4;
      const alpha = data[o + 3];
      r += data[o] * alpha;
      g += data[o + 1] * alpha;
      b += data[o + 2] * alpha;
      a += alpha;
      count++;
    }
  }
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: Math.round(r / a),
    g: Math.round(g / a),
    b: Math.round(b / a),
    a: Math.round((a / count / 255) * 1000) / 1000,
  };
}

/** Pixel de l'image sous un point affiché, l'image occupant tout `rect` (affichage à l'échelle). */
export function displayToPixel(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  width: number,
  height: number,
): { x: number; y: number } {
  const x = Math.floor(((clientX - rect.left) / rect.width) * width);
  const y = Math.floor(((clientY - rect.top) / rect.height) * height);
  return { x: Math.min(width - 1, Math.max(0, x)), y: Math.min(height - 1, Math.max(0, y)) };
}

/** Plus grande image décodée en pleine résolution ; au-delà on réduit pour ménager la mémoire. */
export const MAX_PIXELS = 4096 * 4096;

export function workingSize(width: number, height: number): { width: number; height: number } {
  const total = width * height;
  if (total <= MAX_PIXELS) return { width, height };
  const scale = Math.sqrt(MAX_PIXELS / total);
  return { width: Math.floor(width * scale), height: Math.floor(height * scale) };
}

const LINEAR = Float64Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
/** Gris de valeur par pas de 1/4096 de L : évite une puissance par pixel. */
const GRAY_STEPS = 4096;
const GRAY = Uint8Array.from({ length: GRAY_STEPS + 1 }, (_, i) => valueGray(i / GRAY_STEPS).r);

/**
 * Copie de l'image en gris de valeur (#45) : chaque pixel prend le gris de même valeur perçue (L d'OKLab),
 * comme la roue et les cartes en mode valeurs. L'alpha est conservé.
 */
export function toValueGray({ data, width, height }: Pixels): Pixels {
  const out = new Uint8ClampedArray(data.length);
  for (let o = 0; o < data.length; o += 4) {
    const r = LINEAR[data[o]];
    const g = LINEAR[data[o + 1]];
    const b = LINEAR[data[o + 2]];
    // L d'OKLab, sans passer par un tableau pour rester rapide sur des millions de pixels.
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const v = GRAY[Math.min(GRAY_STEPS, Math.max(0, Math.round(L * GRAY_STEPS)))];
    out[o] = v;
    out[o + 1] = v;
    out[o + 2] = v;
    out[o + 3] = data[o + 3];
  }
  return { data: out, width, height };
}
