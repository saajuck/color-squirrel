import { converter } from "culori";
import { fromUnit } from "./color";
import type { Rgba } from "./model";
import type { Pixels } from "./pixels";
import { inZone, zoneBounds, type Zone } from "./zone";

const toOklab = converter("oklab");
const toRgb = converter("rgb");

export type ExtractedColor = { color: Rgba; share: number };

type Vec = [number, number, number];

const MAX_SAMPLES = 12_000;
const ITERATIONS = 20;

/**
 * Palette dominante d'une image par k-means, dans l'espace OKLab (les distances y suivent la perception).
 * Les pixels quasi transparents sont ignorés ; l'image est sous-échantillonnée pour rester rapide.
 * Avec une zone (rond ou carré), seuls ses pixels comptent. Déterministe : même image, même résultat. Couleurs triées de la plus présente à la moins présente.
 */
export function extractPalette(pixels: Pixels, k: number, zone: Zone | null = null): ExtractedColor[] {
  const samples = samplePixels(pixels, zone);
  if (samples.length === 0) return [];
  const centroids = initCentroids(samples, Math.min(k, samples.length));
  const assignment = new Int32Array(samples.length);

  for (let iter = 0; iter < ITERATIONS; iter++) {
    let moved = false;
    for (let i = 0; i < samples.length; i++) {
      const nearest = nearestIndex(samples[i], centroids);
      if (nearest !== assignment[i] || iter === 0) {
        moved = moved || nearest !== assignment[i];
        assignment[i] = nearest;
      }
    }
    const sums = centroids.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const s = sums[assignment[i]];
      s[0] += samples[i][0];
      s[1] += samples[i][1];
      s[2] += samples[i][2];
      s[3]++;
    }
    sums.forEach((s, c) => {
      if (s[3] > 0) centroids[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
    if (!moved && iter > 0) break;
  }

  const counts = new Array<number>(centroids.length).fill(0);
  for (const a of assignment) counts[a]++;
  return centroids
    .map((c, i) => {
      const rgb = toRgb({ mode: "oklab", l: c[0], a: c[1], b: c[2] });
      return { color: fromUnit(rgb.r, rgb.g, rgb.b), share: counts[i] / samples.length };
    })
    .filter((e) => e.share > 0)
    .sort((a, b) => b.share - a.share);
}

function samplePixels({ data, width, height }: Pixels, zone: Zone | null): Vec[] {
  const { x0, y0, x1, y1 } = zone ? zoneBounds(zone, width, height) : { x0: 0, y0: 0, x1: width, y1: height };
  const boxWidth = x1 - x0;
  const total = boxWidth * (y1 - y0);
  const step = Math.max(1, Math.floor(total / MAX_SAMPLES));
  const samples: Vec[] = [];
  for (let p = 0; p < total; p += step) {
    const px = x0 + (p % boxWidth);
    const py = y0 + Math.floor(p / boxWidth);
    if (zone && !inZone(zone, px, py, width, height)) continue;
    const o = (py * width + px) * 4;
    if (data[o + 3] < 128) continue;
    const lab = toOklab({ mode: "rgb", r: data[o] / 255, g: data[o + 1] / 255, b: data[o + 2] / 255 });
    samples.push([lab.l, lab.a, lab.b]);
  }
  return samples;
}

/** k-means++ avec un générateur pseudo-aléatoire à graine fixe (résultat reproductible). */
function initCentroids(samples: Vec[], k: number): Vec[] {
  const random = mulberry32(42);
  const centroids: Vec[] = [samples[Math.floor(random() * samples.length)]];
  const distances = new Float64Array(samples.length).fill(Infinity);
  while (centroids.length < k) {
    const last = centroids[centroids.length - 1];
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      distances[i] = Math.min(distances[i], dist2(samples[i], last));
      sum += distances[i];
    }
    if (sum === 0) break; // moins de couleurs distinctes que k
    let target = random() * sum;
    let chosen = samples.length - 1;
    for (let i = 0; i < samples.length; i++) {
      target -= distances[i];
      if (target <= 0) {
        chosen = i;
        break;
      }
    }
    centroids.push(samples[chosen]);
  }
  return centroids;
}

function nearestIndex(v: Vec, centroids: Vec[]): number {
  let best = 0;
  let bestDist = Infinity;
  for (let c = 0; c < centroids.length; c++) {
    const d = dist2(v, centroids[c]);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

const dist2 = (a: Vec, b: Vec) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

function mulberry32(seed: number) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
