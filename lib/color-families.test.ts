import { describe, expect, it } from "vitest";
import {
  compareFamilies,
  familiesForHarmony,
  familyName,
  findFamilies,
  highlightPixels,
  matchFamily,
  NEUTRAL,
  NONE,
  prepareFamilyImage,
  RING_COLORS,
  toggleSelection,
  type ColorFamily,
} from "./color-families";
import type { Rgba } from "./model";
import type { Pixels } from "./pixels";
import { detectHarmonies } from "./harmony-detect";
import { oklabToRgba, rgbaToWheelPoint, srgbToOklab, valueOf, wheelPointToRgba } from "./wheel";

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
    expect(green.wheelHue).toBeCloseTo(rgbaToWheelPoint(GREEN).hue, 0);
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
    // Valeurs réparties de 0,2 à 0,9 : médiane vers 0,55, lumières (95e centile) vers 0,865.
    expect(result.neutral?.value).toBeCloseTo(0.55, 1);
    expect(result.neutral?.valueHigh).toBeCloseTo(0.865, 1);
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
    const rgba = highlightPixels(labels, 7, 7, [0], 1);
    const alpha = (x: number, y: number) => rgba[(y * 7 + x) * 4 + 3];
    expect(alpha(3, 3)).toBe(0);
    expect([alpha(2, 2), alpha(4, 3), alpha(3, 4)]).toEqual([255, 255, 255]);
    expect(alpha(0, 0)).toBe(165);
    expect(Array.from({ length: 49 }, (_, i) => rgba[i * 4 + 3]).filter((a) => a === 255)).toHaveLength(8);
  });

  it("cerne deux familles de deux couleurs différentes", () => {
    const labels = new Int16Array(49).fill(NONE);
    labels[1 * 7 + 1] = 0;
    labels[5 * 7 + 5] = 1;
    const rgba = highlightPixels(labels, 7, 7, [0, 1], 1);
    const rgb = (x: number, y: number) => Array.from(rgba.slice((y * 7 + x) * 4, (y * 7 + x) * 4 + 3));
    expect(rgb(0, 0)).toEqual([...RING_COLORS[0]]);
    expect(rgb(6, 6)).toEqual([...RING_COLORS[1]]);
    expect(rgba[(1 * 7 + 1) * 4 + 3]).toBe(0);
    expect(rgba[(5 * 7 + 5) * 4 + 3]).toBe(0);
  });

  it("sélectionne au plus deux familles : re-clic pour retirer, la plus ancienne sort", () => {
    const same = (x: number, y: number) => x === y;
    expect(toggleSelection([], 1, same)).toEqual([1]);
    expect(toggleSelection([1], 2, same)).toEqual([1, 2]);
    expect(toggleSelection([1, 2], 3, same)).toEqual([2, 3]);
    expect(toggleSelection([1, 2], 1, same)).toEqual([2]);
  });
});

describe("comparaison de deux familles", () => {
  it("mesure l'écart sur la roue, la relation la plus proche, la valeur et la saturation", () => {
    // Yeux verts et peau bleu-violet de la photo du barbare (zone sur le visage).
    const eyes = { wheelHue: 198, value: 0.51, valueHigh: 0.78, chroma: 0.079 };
    const skin = { wheelHue: 256, value: 0.47, valueHigh: 0.69, chroma: 0.043 };
    const c = compareFamilies(eyes, skin);
    expect(c.hueGap).toBeCloseTo(58);
    expect(c.relation?.label).toBe("tétradique rectangle");
    expect(c.valueGap).toBeCloseTo(-0.04);
    expect(c.lightGap).toBeCloseTo(-0.09);
    expect(c.chromaRatio).toBeCloseTo(1.84, 2);
    expect(c.moreSaturated).toBe(0);
  });

  it("passe par 0° et nomme les relations par l'angle le plus proche", () => {
    const at = (wheelHue: number) => ({ wheelHue, value: 0.5, valueHigh: 0.7, chroma: 0.1 });
    const relation = (x: number, y: number) => compareFamilies(at(x), at(y)).relation?.label;
    expect(compareFamilies(at(350), at(170)).hueGap).toBeCloseTo(180);
    expect(relation(350, 170)).toBe("complémentaires");
    expect(relation(0, 140)).toBe("complémentaires divisées");
    expect(relation(0, 10)).toBe("même teinte");
    expect(relation(0, 118)).toBe("triadiques");
  });

  it("ne donne pas de relation de teinte avec les neutres", () => {
    const neutral = { wheelHue: null, value: 0.3, valueHigh: 0.6, chroma: 0 };
    const green = { wheelHue: 195, value: 0.6, valueHigh: 0.8, chroma: 0.12 };
    const c = compareFamilies(neutral, green);
    expect([c.hueGap, c.relation]).toEqual([null, null]);
    expect(c.moreSaturated).toBe(1);
    expect(c.chromaRatio).toBeCloseTo(120);
  });
});

describe("harmonie calculée sur les familles", () => {
  const family = (wheelHue: number, share: number, c = 0.8) =>
    ({ wheelHue, share, chroma: 0.1, color: wheelPointToRgba({ hue: wheelHue, c, l: 0.55 }) }) as ColorFamily;

  it("donne le même poids à chaque famille, quelle que soit sa surface", () => {
    const points = familiesForHarmony([family(0, 0.9), family(180, 0.001)]);
    expect(points.map((p) => p.share)).toEqual([0.5, 0.5]);
    expect(points[1].point.hue).toBe(180);
    // Un accent vert minuscule face à un grand rouge : les deux comptent, c'est une complémentaire.
    expect(detectHarmonies(points)[0].kind).toBe("complementaire");
  });
});

