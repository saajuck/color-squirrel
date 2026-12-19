import { describe, expect, it } from "vitest";
import { prepareFamilyImage } from "./color-families";
import { describeElement, selectElement } from "./elements";
import type { Rgba } from "./model";
import type { Pixels } from "./pixels";
import { chromaOf, oklabToRgba, rgbaToWheelPoint, valueOf } from "./wheel";

const lch = (L: number, C: number, h: number): Rgba =>
  oklabToRgba(L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180));

function image(width: number, height: number, paint: (x: number, y: number) => Rgba): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = paint(x, y);
      data.set([c.r, c.g, c.b, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

const count = (mask: Uint8Array) => mask.reduce((s, v) => s + v, 0);

// 100×40 : à gauche (x < 60) une cape en dégradé, violet sombre → magenta clair ; à droite, de l'or, bord franc.
const cape = (x: number) => lch(0.3 + (x / 59) * 0.4, 0.12, 305 + (x / 59) * 30);
const GOLD = lch(0.75, 0.12, 95);
const scene = prepareFamilyImage(image(100, 40, (x) => (x < 60 ? cape(x) : GOLD)));

describe("élément peint", () => {
  it("suit un dégradé dont la teinte tourne, et s'arrête au bord franc", () => {
    const mask = selectElement(scene, 10, 20)!;
    expect(count(mask)).toBe(60 * 40);
    expect(mask[20 * 100 + 70]).toBe(0);
  });

  it("donne la rampe de l'ombre à la lumière et la rotation de teinte", () => {
    const summary = describeElement(scene, selectElement(scene, 10, 20)!);
    expect(summary.share).toBeCloseTo(0.6, 5);
    expect(summary.ramp).toHaveLength(5);
    expect(valueOf(summary.ramp[0])).toBeLessThan(valueOf(summary.ramp[4]));
    // Ombres violettes, lumières magenta : la teinte tourne dans le sens croissant de la roue.
    expect(summary.drift).toBeGreaterThan(10);
    expect(summary.shadowHue).toBeCloseTo(rgbaToWheelPoint(cape(6)).hue, -1);
  });

  it("ne traverse pas une ligne neutre, même de la même couleur des deux côtés", () => {
    const split = prepareFamilyImage(image(60, 20, (x) => (x === 30 ? lch(0.5, 0, 0) : GOLD)));
    const mask = selectElement(split, 5, 5)!;
    expect(count(mask)).toBe(30 * 20);
  });

  it("franchit un bord plus doux quand on monte la tolérance", () => {
    // Deux rouges proches côte à côte : écart OKLab ≈ 0,06 à la jonction.
    const soft = prepareFamilyImage(image(40, 10, (x) => (x < 20 ? lch(0.5, 0.12, 25) : lch(0.56, 0.12, 30))));
    expect(count(selectElement(soft, 2, 2, 0.05)!)).toBe(200);
    expect(count(selectElement(soft, 2, 2, 0.09)!)).toBe(400);
  });

  it("refuse un point neutre ou hors de l'image", () => {
    const gray = prepareFamilyImage(image(10, 10, () => lch(0.5, 0, 0)));
    expect(selectElement(gray, 5, 5)).toBeNull();
    expect(selectElement(scene, -1, 5)).toBeNull();
    expect(selectElement(scene, 5, 40)).toBeNull();
  });

  it("donne des tons purs pour chercher les pots : les pixels les plus saturés de chaque tranche", () => {
    // Dégradé de valeur ; une colonne sur deux est vive (chroma 0,12), l'autre rompue (0,05), même teinte.
    const mixed = prepareFamilyImage(image(60, 20, (x) => lch(0.35 + (x / 59) * 0.5, x % 2 ? 0.12 : 0.05, 95)));
    const summary = describeElement(mixed, selectElement(mixed, 0, 0, 0.12)!);
    expect(summary.paintTones.map((t) => t.label)).toEqual(["Ombres", "Tons moyens", "Lumières"]);
    const lights = summary.paintTones[2].color;
    expect(chromaOf(lights)).toBeGreaterThan(chromaOf(summary.ramp[4]) + 0.02);
    expect(valueOf(lights)).toBeGreaterThan(valueOf(summary.paintTones[0].color));
  });
});

