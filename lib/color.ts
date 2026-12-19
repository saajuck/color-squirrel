import { parse, rgb } from "culori";
import type { Rgba } from "./model";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const roundAlpha = (a: number) => Math.round(clamp(a, 0, 1) * 1000) / 1000;

/** Lit une couleur CSS (hex avec ou sans #, rgb(), rgba(), hsl(), nom…). Renvoie null si illisible. */
export function parseColor(input: string): Rgba | null {
  const text = input.trim();
  if (!text) return null;
  const parsed = parse(text) ?? (/^[0-9a-f]{3,8}$/i.test(text) ? parse(`#${text}`) : undefined);
  if (!parsed) return null;
  const c = rgb(parsed);
  if (!c || [c.r, c.g, c.b].some((v) => Number.isNaN(v))) return null;
  return fromUnit(c.r, c.g, c.b, c.alpha ?? 1);
}

/** Construit une couleur à partir de composantes 0–1 (format culori). */
export function fromUnit(r: number, g: number, b: number, a = 1): Rgba {
  const to255 = (v: number) => Math.round(clamp(v, 0, 1) * 255);
  return { r: to255(r), g: to255(g), b: to255(b), a: roundAlpha(a) };
}

/** `#RRGGBBAA`, alpha toujours présent. */
export function formatHex(c: Rgba): string {
  const hex = (v: number) => v.toString(16).padStart(2, "0").toUpperCase();
  return `#${hex(c.r)}${hex(c.g)}${hex(c.b)}${hex(Math.round(c.a * 255))}`;
}

/** `rgba(r, g, b, a)`, alpha à deux décimales au plus. */
export function formatRgba(c: Rgba): string {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${Math.round(c.a * 100) / 100})`;
}

/** Valeur utilisable dans un style CSS. */
export function toCss(c: Rgba): string {
  return `rgb(${c.r} ${c.g} ${c.b} / ${c.a})`;
}

export function sameColor(a: Rgba, b: Rgba): boolean {
  return a.r === b.r && a.g === b.g && a.b === b.b && a.a === b.a;
}

/** Part (0–1) en pourcentage, à la française : 2 décimales sous 1 %, « < 0,01 % » pour une trace. */
export function formatShare(share: number): string {
  if (share > 0 && share < 0.0001) return "< 0,01 %";
  return `${(share * 100).toLocaleString("fr-FR", { maximumFractionDigits: share < 0.01 ? 2 : 1 })} %`;
}
