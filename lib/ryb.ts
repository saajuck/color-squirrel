import { converter } from "culori";
import type { Rgba } from "./model";

/**
 * Roue de peintre RJB (rouge, jaune, bleu). L'écran affiche du RVB : on dessine la roue RJB en
 * convertissant chaque angle RJB en teinte RVB, par segments linéaires entre des repères.
 *
 * Repères [angle RJB, teinte RVB] : rouge, orange, jaune, vert, bleu, violet. Les complémentaires
 * (opposés à 180° sur la roue RJB) tombent donc sur rouge–vert, jaune–violet, bleu–orange.
 */
const ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [0, 0], // rouge
  [60, 30], // orange
  [120, 60], // jaune
  [180, 120], // vert
  [240, 240], // bleu
  [300, 280], // violet
  [360, 360],
];

export const normalizeAngle = (deg: number) => ((deg % 360) + 360) % 360;

function interpolate(value: number, from: 0 | 1, to: 0 | 1): number {
  const v = normalizeAngle(value);
  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const a = ANCHORS[i];
    const b = ANCHORS[i + 1];
    if (v >= a[from] && v <= b[from]) {
      const t = (v - a[from]) / (b[from] - a[from]);
      return normalizeAngle(a[to] + t * (b[to] - a[to]));
    }
  }
  return v;
}

export const rybToRgbHue = (rybAngle: number) => interpolate(rybAngle, 0, 1);
export const rgbHueToRyb = (rgbHue: number) => interpolate(rgbHue, 1, 0);

/** Un point de la roue : angle RJB (degrés), saturation et luminosité (0–1, au sens HSL). */
export type WheelPoint = { hue: number; s: number; l: number };

export function wheelPointToRgba(point: WheelPoint, alpha = 1): Rgba {
  const [r, g, b] = hslToRgb255(rybToRgbHue(point.hue), point.s, point.l);
  return { r, g, b, a: alpha };
}

/** HSL → RVB 0–255. Écrit à la main (sans allocation d'objet) car la roue l'appelle pour chaque pixel. */
export function hslToRgb255(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = normalizeAngle(h) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r1, g1, b1] =
    hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  const m = l - c / 2;
  const to255 = (v: number) => Math.round(Math.min(1, Math.max(0, v + m)) * 255);
  return [to255(r1), to255(g1), to255(b1)];
}

/** Position d'un point sur la roue (origine au centre, 0° en haut, sens horaire, rayon = saturation). */
export function pointToXY(point: Pick<WheelPoint, "hue" | "s">, radius: number): { x: number; y: number } {
  const theta = (point.hue * Math.PI) / 180;
  return { x: radius * point.s * Math.sin(theta), y: -radius * point.s * Math.cos(theta) };
}

/** Inverse de `pointToXY` ; un clic hors du disque est ramené sur le bord. */
export function xyToPoint(x: number, y: number, radius: number): Pick<WheelPoint, "hue" | "s"> {
  const hue = normalizeAngle((Math.atan2(x, -y) * 180) / Math.PI);
  return { hue, s: Math.min(1, Math.hypot(x, y) / radius) };
}

const toHsl = converter("hsl");

/** Inverse de `wheelPointToRgba` : place une couleur sur la roue RJB (l'alpha est ignoré). */
export function rgbaToWheelPoint(color: Rgba): WheelPoint {
  const hsl = toHsl({ mode: "rgb", r: color.r / 255, g: color.g / 255, b: color.b / 255 });
  const s = hsl.s ?? 0;
  // Un gris n'a pas de teinte : on le place au centre, angle 0.
  return { hue: s > 0 && hsl.h !== undefined ? rgbHueToRyb(hsl.h) : 0, s, l: hsl.l };
}

/** Écart de luminosité toléré pour montrer une couleur sur la roue dessinée à une autre luminosité. */
export const WHEEL_LIGHTNESS_TOLERANCE = 0.1;

export function isVisibleAtLightness(point: WheelPoint, lightness: number): boolean {
  return Math.abs(point.l - lightness) <= WHEEL_LIGHTNESS_TOLERANCE + 1e-9;
}
