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

/** HSL → RVB 0–255 (sert à obtenir la couleur pure d'une teinte). */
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
