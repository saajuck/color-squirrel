import { describe, expect, it } from "vitest";
import {
  familyName,
  findFamilies,
  highlightPixels,
  matchFamily,
  NEUTRAL,
  NONE,
  prepareFamilyImage,
  type ColorFamily,
} from "./color-families";
import type { Rgba } from "./model";
import type { Pixels } from "./pixels";
import { oklabToRgba, srgbToOklab, valueOf } from "./wheel";

/** Couleur depuis OKLCH (valeur, chroma, teinte en degrés). */
const lch = (L: number, C: number, h: number): Rgba =>
  oklabToRgba(L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180));

/** Image synthétique ; `paint` renvoie null pour un pixel transparent. */
function image(width: number, height: number, paint: (x: number, y: number) => Rgba | null): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = paint(x, y);
      if (!c) continue;
      data.set([c.r, c.g, c.b, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

const analyse = (pixels: Pixels, zone: Parameters<typeof findFamilies>[1] = null) =>
  findFamilies(prepareFamilyImage(pixels), zone);

const GRAY = lch(0.3, 0, 0);
const RED = lch(0.5, 0.12, 27);
const GREEN = lch(0.6, 0.15, 150);
const VIOLET_MUTED = lch(0.5, 0.05, 275);
const TEAL_MUTED = lch(0.55, 0.05, 175);

describe("familles de couleurs", () => {
  it("trouve un petit accent vif à côté de grandes surfaces, quelle que soit sa part", () => {
    // 300×300 : 0,2 % de vert vif, 25 % de bleu-violet rompu, 14,8 % de rouge, le reste gris.
    const result = analyse(
      image(300, 300, (x, y) => {
        const i = y * 300 + x;
        if (i < 180) return GREEN;
        if (i < 22_680) return VIOLET_MUTED;
        if (i < 36_000) return RED;
        return GRAY;
      }),
    );
    expect(result.families.map((f) => familyName(f.hue))).toEqual(["rouge", "vert", "bleu-violet"]);
    const [red, green, violet] = result.families;
    expect(green.share).toBeCloseTo(0.002, 4);
    expect(green.tiers).toEqual(["vif"]);
    expect(violet.tiers).toEqual(["rompu"]);
    expect(red.share).toBeCloseTo(0.148, 3);
    expect(result.neutral?.share).toBeCloseTo(0.6, 3);
  });

  it("réunit les ombres rompues et les lumières vives d'une même teinte, rampe de l'ombre à la lumière", () => {
    const result = analyse(image(200, 100, (x) => (x < 100 ? lch(0.35, 0.05, 27) : lch(0.62, 0.13, 30))));
    expect(result.families).toHaveLength(1);
    const [red] = result.families;
    expect(red.tiers).toEqual(["rompu", "vif"]);
    expect(valueOf(red.ramp[0])).toBeLessThan(valueOf(red.ramp.at(-1)!));
  });

  it("sépare un vert vif d'un vert d'eau rompu de teinte voisine", () => {
    const result = analyse(image(200, 100, (x) => (x < 20 ? GREEN : TEAL_MUTED)));
    expect(result.families.map((f) => [familyName(f.hue), f.tiers])).toEqual([
      ["vert", ["vif"]],
      ["turquoise", ["rompu"]],
    ]);
  });

  it("garde un dégradé de teintes continu en une seule famille, et sépare deux teintes éloignées", () => {
    const gradient = analyse(image(200, 50, (x) => lch(0.55, 0.12, 15 + (x / 199) * 20)));
    expect(gradient.families).toHaveLength(1);
    const apart = analyse(image(200, 50, (x) => (x < 100 ? lch(0.55, 0.12, 30) : lch(0.75, 0.12, 100))));
    expect(apart.families).toHaveLength(2);
  });

  it("ne trouve aucune famille dans une image neutre, et décrit les neutres", () => {
    const result = analyse(image(100, 100, (x) => lch(0.2 + (x / 99) * 0.7, 0, 0)));
    expect(result.families).toEqual([]);
    expect(result.neutral?.share).toBe(1);
    expect(valueOf(result.neutral!.ramp[0])).toBeLessThan(valueOf(result.neutral!.ramp.at(-1)!));
    expect(result.labels.every((l) => l === NEUTRAL)).toBe(true);
  });

  it("n'analyse que la zone, et étiquette chaque pixel avec sa famille", () => {
    const pixels = image(200, 100, (x) => (x < 100 ? RED : GREEN));
    const result = analyse(pixels, { shape: "carre", x: 0, y: 0, w: 0.5, h: 1 });
    expect(result.families.map((f) => familyName(f.hue))).toEqual(["rouge"]);
    expect(result.families[0].share).toBe(1);
    expect(result.labels[50]).toBe(0);
    expect(result.labels[150]).toBe(NONE);
  });

  it("ignore les pixels transparents et le bruit trop rare", () => {
    const result = analyse(
      image(300, 300, (x, y) => {
        if (y < 150) return null;
        if (y === 299 && x < 5) return lch(0.5, 0.15, 264); // 5 pixels bleus : sous le plancher anti-bruit
        return RED;
      }),
    );
    expect(result.families.map((f) => familyName(f.hue))).toEqual(["rouge"]);
    expect(result.labels[0]).toBe(NONE);
    expect(result.labels[299 * 300]).toBe(NONE);
    expect(result.families[0].share).toBeCloseTo(1 - 5 / 45_000, 6);
  });

  it("réduit les grandes images en moyennant la lumière linéaire", () => {
    // Damier noir et blanc : la moyenne de chaque bloc 2×2 est un gris à 50 % de lumière linéaire.
    const prepared = prepareFamilyImage(image(2048, 4, (x, y) => ((x + y) % 2 ? lch(1, 0, 0) : lch(0, 0, 0))));
    expect([prepared.width, prepared.height]).toEqual([1024, 2]);
    expect(prepared.L[0]).toBeCloseTo(Math.cbrt(0.5), 3);
  });

  it("nomme les teintes d'après des couleurs de référence", () => {
    const name = (hex: string) => {
      const [, a, b] = srgbToOklab(
        parseInt(hex.slice(1, 3), 16) / 255,
        parseInt(hex.slice(3, 5), 16) / 255,
        parseInt(hex.slice(5, 7), 16) / 255,
      );
      return familyName((Math.atan2(b, a) * 180) / Math.PI);
    };
    expect(["#FF0000", "#FFFF00", "#00FF00", "#00FFFF", "#0000FF", "#8000FF", "#FF00FF"].map(name)).toEqual([
      "rouge",
      "jaune",
      "vert",
      "cyan",
      "bleu",
      "violet",
      "magenta",
    ]);
  });

  it("retrouve la famille la plus proche d'une teinte, à 20° près", () => {
    const families = [26, 151, 273].map((hue) => ({ hue }) as ColorFamily);
    expect(matchFamily(families, 150)).toBe(1);
    expect(matchFamily(families, 260)).toBe(2);
    expect(matchFamily(families, 200)).toBeNull();
  });

  it("dessine le calque de repérage : famille visible, liseré autour, reste assombri", () => {
    const labels = new Int16Array(49).fill(NONE);
    labels[3 * 7 + 3] = 0;
    const rgba = highlightPixels(labels, 7, 7, 0, 1);
    const alpha = (x: number, y: number) => rgba[(y * 7 + x) * 4 + 3];
    expect(alpha(3, 3)).toBe(0);
    expect([alpha(2, 2), alpha(4, 3), alpha(3, 4)]).toEqual([255, 255, 255]);
    expect(alpha(0, 0)).toBe(165);
    expect(Array.from({ length: 49 }, (_, i) => rgba[i * 4 + 3]).filter((a) => a === 255)).toHaveLength(8);
  });
});
