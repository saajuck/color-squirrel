import { rgb } from "culori";
import { describe, expect, it } from "vitest";
import { hslToRgb255, rgbHueToRyb, rybToRgbHue } from "./ryb";

describe("roue RJB", () => {
  it("place les repères du peintre sur les bonnes teintes RVB", () => {
    expect(rybToRgbHue(0)).toBe(0); // rouge
    expect(rybToRgbHue(120)).toBe(60); // jaune
    expect(rybToRgbHue(180)).toBe(120); // vert
    expect(rybToRgbHue(240)).toBe(240); // bleu
    expect(rybToRgbHue(360)).toBe(0);
  });

  it("interpole entre les repères et accepte les angles hors [0, 360[", () => {
    expect(rybToRgbHue(30)).toBe(15);
    expect(rybToRgbHue(-120)).toBe(rybToRgbHue(240));
  });

  it("fait l'aller-retour RJB → RVB → RJB", () => {
    for (const angle of [0, 17, 60, 95, 150, 210, 275, 330]) {
      expect(rgbHueToRyb(rybToRgbHue(angle))).toBeCloseTo(angle, 6);
    }
  });
});

describe("hslToRgb255", () => {
  it("donne le même résultat que culori", () => {
    for (const [h, s, l] of [
      [0, 1, 0.5],
      [37, 0.6, 0.3],
      [200, 0.25, 0.8],
      [359, 1, 0.5],
    ]) {
      const c = rgb({ mode: "hsl", h, s, l });
      expect(hslToRgb255(h, s, l)).toEqual([c.r, c.g, c.b].map((v) => Math.round(v * 255)));
    }
  });
});
