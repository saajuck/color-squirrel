import { converter } from "culori";
import { describe, expect, it } from "vitest";
import { harmonyPoints } from "./harmonies";
import { rybToRgbHue } from "./ryb";
import { chromaOf, linearToOklab, oklabToRgba, pointToXY, rgbaToWheelPoint, srgbToOklab, valueGray, valueOf, wheelPointToRgba, xyToPoint } from "./wheel";

const toOklab = converter("oklab");
const toOklch = converter("oklch");
const hex = (r: number, g: number, b: number) => ({ r, g, b, a: 1 });

describe("conversions OKLab", () => {
  it("donnent le même résultat que culori", () => {
    for (const [r, g, b] of [
      [1, 0, 0],
      [0.2, 0.6, 0.9],
      [0.95, 0.9, 0.1],
      [0.1, 0.1, 0.1],
    ]) {
      const ref = toOklab({ mode: "rgb", r, g, b });
      const [L, a, bb] = srgbToOklab(r, g, b);
      expect(L).toBeCloseTo(ref.l, 5);
      expect(a).toBeCloseTo(ref.a, 5);
      expect(bb).toBeCloseTo(ref.b, 5);
    }
  });
});

describe("valeur perçue", () => {
  it("voit le jaune pur bien plus clair que le bleu pur, contrairement au HSL", () => {
    const yellow = valueOf(hex(255, 255, 0));
    const blue = valueOf(hex(0, 0, 255));
    expect(yellow).toBeGreaterThan(0.95);
    expect(blue).toBeLessThan(0.5);
  });

  it("donne un gris de même valeur", () => {
    const red = hex(255, 0, 0);
    expect(valueOf(valueGray(valueOf(red)))).toBeCloseTo(valueOf(red), 2);
  });
});

describe("roue perceptive", () => {
  it("fait l'aller-retour couleur → point → couleur à ±2 près", () => {
    for (const c of [hex(230, 57, 70), hex(42, 157, 143), hex(61, 43, 31), hex(233, 216, 166), hex(0, 0, 255)]) {
      const back = wheelPointToRgba(rgbaToWheelPoint(c));
      expect(Math.abs(back.r - c.r)).toBeLessThanOrEqual(2);
      expect(Math.abs(back.g - c.g)).toBeLessThanOrEqual(2);
      expect(Math.abs(back.b - c.b)).toBeLessThanOrEqual(2);
    }
  });

  it("place les couleurs pures sur leurs repères RJB, à intensité maximale", () => {
    expect(rgbaToWheelPoint(hex(255, 0, 0))).toMatchObject({ hue: expect.closeTo(0, 0), c: expect.closeTo(1, 1) });
    expect(rgbaToWheelPoint(hex(255, 255, 0)).hue).toBeCloseTo(120, 0);
    expect(rgbaToWheelPoint(hex(0, 0, 255)).hue).toBeCloseTo(240, 0);
  });

  it("met un gris sur l'axe, sans intensité", () => {
    expect(rgbaToWheelPoint(hex(128, 128, 128))).toMatchObject({ hue: 0, c: 0 });
  });

  it("reste affichable à intensité maximale, pour toute teinte et toute valeur", () => {
    for (let hue = 0; hue < 360; hue += 30) {
      for (const l of [0.2, 0.5, 0.8]) {
        const c = wheelPointToRgba({ hue, c: 1, l });
        const lch = toOklch({ mode: "rgb", r: c.r / 255, g: c.g / 255, b: c.b / 255 });
        expect(lch.l).toBeCloseTo(l, 1);
      }
    }
  });

  it("garde la valeur sur une harmonie : un même cercle, un même gris", () => {
    const base = rgbaToWheelPoint(hex(230, 57, 70));
    for (const p of harmonyPoints("triadique", base)) {
      expect(valueOf(wheelPointToRgba(p))).toBeCloseTo(base.l, 1);
    }
    expect(rybToRgbHue(harmonyPoints("complementaire", { hue: 0, c: 1, l: 0.6 })[1].hue)).toBe(120);
  });
});

describe("géométrie de la roue", () => {
  it("met le blanc au centre et le noir au bord par défaut, et l'inverse sur demande", () => {
    expect(pointToXY({ hue: 0, l: 1 }, 100)).toEqual({ x: 0, y: -0 });
    expect(pointToXY({ hue: 0, l: 0 }, 100).y).toBeCloseTo(-100);
    expect(pointToXY({ hue: 90, l: 0.25 }, 100, true).x).toBeCloseTo(25);
  });

  it("fait l'aller-retour position → point", () => {
    for (const dark of [false, true]) {
      const { x, y } = pointToXY({ hue: 200, l: 0.3 }, 80, dark);
      const p = xyToPoint(x, y, 80, dark);
      expect(p.hue).toBeCloseTo(200);
      expect(p.l).toBeCloseTo(0.3);
    }
    expect(xyToPoint(0, 500, 100)).toEqual({ hue: 180, l: 0 });
  });

  it("mesure le chroma absolu : nul pour un gris, faible pour un gris teinté, fort pour un rouge vif", () => {
    expect(chromaOf({ r: 128, g: 128, b: 128, a: 1 })).toBeLessThan(1e-4);
    expect(chromaOf({ r: 0x23, g: 0x28, b: 0x2e, a: 1 })).toBeLessThan(0.03);
    expect(chromaOf({ r: 255, g: 0, b: 0, a: 1 })).toBeGreaterThan(0.25);
  });

  it("convertit OKLab ↔ sRGB : aller-retour exact, blanc linéaire, couleurs hors gamut bornées", () => {
    const [L, a, b] = srgbToOklab(0xe6 / 255, 0x39 / 255, 0x46 / 255);
    expect(oklabToRgba(L, a, b)).toEqual({ r: 0xe6, g: 0x39, b: 0x46, a: 1 });
    const white = linearToOklab(1, 1, 1);
    expect(white[0]).toBeCloseTo(1, 5);
    expect(Math.hypot(white[1], white[2])).toBeLessThan(1e-4);
    const clipped = oklabToRgba(0.5, 0.4, 0);
    expect([clipped.r, clipped.g, clipped.b].every((v) => Number.isInteger(v) && v >= 0 && v <= 255)).toBe(true);
  });
});

