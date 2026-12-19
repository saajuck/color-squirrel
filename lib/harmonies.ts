import { normalizeAngle } from "./ryb";
import type { WheelPoint } from "./wheel";

export const HARMONIES = [
  { kind: "complementaire", label: "Complémentaire" },
  { kind: "analogue", label: "Analogue" },
  { kind: "triadique", label: "Triadique" },
  { kind: "complementaire-divisee", label: "Complémentaire divisée" },
  { kind: "rectangle", label: "Tétradique rectangle" },
  { kind: "carre", label: "Tétradique carré" },
  { kind: "monochrome", label: "Monochrome" },
] as const;

export type HarmonyKind = (typeof HARMONIES)[number]["kind"];

/** Décalages d'angle (en degrés RJB) par rapport à la couleur de base, base comprise. */
const HUE_OFFSETS: Record<Exclude<HarmonyKind, "monochrome">, number[]> = {
  complementaire: [0, 180],
  analogue: [0, -30, 30],
  triadique: [0, 120, 240],
  "complementaire-divisee": [0, 150, 210],
  rectangle: [0, 60, 180, 240],
  carre: [0, 90, 180, 270],
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Les points d'une harmonie, la couleur de base en premier. Les calculs se font sur la roue RJB ;
 * hors monochrome, tous les points gardent la valeur et l'intensité de la base.
 */
export function harmonyPoints(kind: HarmonyKind, base: WheelPoint): WheelPoint[] {
  if (kind === "monochrome") {
    return [
      base,
      { ...base, l: clamp01(base.l - 0.25) },
      { ...base, l: clamp01(base.l + 0.25) },
      { ...base, c: clamp01(base.c * 0.4) },
    ];
  }
  return HUE_OFFSETS[kind].map((offset) => ({ ...base, hue: normalizeAngle(base.hue + offset) }));
}
