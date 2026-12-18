import type { Rgba } from "./model";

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
