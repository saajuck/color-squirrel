import { rgb } from "culori";
import { describe, expect, it } from "vitest";
import { harmonyPoints } from "./harmonies";
import {
  hslToRgb255,
  isVisibleAtLightness,
  rgbaToWheelPoint,
  pointToXY,
  rgbHueToRyb,
  rybToRgbHue,
  wheelPointToRgba,
  xyToPoint,
} from "./ryb";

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

  it("convertit un point de la roue en couleur", () => {
    expect(wheelPointToRgba({ hue: 0, s: 1, l: 0.5 })).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(wheelPointToRgba({ hue: 120, s: 1, l: 0.5 })).toEqual({ r: 255, g: 255, b: 0, a: 1 });
    expect(wheelPointToRgba({ hue: 240, s: 1, l: 0.5 })).toEqual({ r: 0, g: 0, b: 255, a: 1 });
  });
});

describe("harmonies", () => {
  const red = { hue: 0, s: 1, l: 0.5 };

  it("donne les complémentaires du peintre : rouge–vert, jaune–violet, bleu–orange", () => {
    const [, green] = harmonyPoints("complementaire", red);
    expect(wheelPointToRgba(green)).toEqual({ r: 0, g: 255, b: 0, a: 1 });
    const [, violet] = harmonyPoints("complementaire", { ...red, hue: 120 });
    expect(rybToRgbHue(violet.hue)).toBe(280);
    const [, orange] = harmonyPoints("complementaire", { ...red, hue: 240 });
    expect(rybToRgbHue(orange.hue)).toBe(30);
  });

  it("calcule les angles de chaque harmonie, base en premier", () => {
    const hues = (kind: Parameters<typeof harmonyPoints>[0]) =>
      harmonyPoints(kind, { ...red, hue: 10 }).map((p) => p.hue);
    expect(hues("analogue")).toEqual([10, 340, 40]);
    expect(hues("triadique")).toEqual([10, 130, 250]);
    expect(hues("complementaire-divisee")).toEqual([10, 160, 220]);
    expect(hues("rectangle")).toEqual([10, 70, 190, 250]);
    expect(hues("carre")).toEqual([10, 100, 190, 280]);
  });

  it("varie luminosité et saturation en monochrome, sans changer de teinte", () => {
    const points = harmonyPoints("monochrome", { hue: 50, s: 0.8, l: 0.9 });
    expect(points.every((p) => p.hue === 50)).toBe(true);
    expect(points.map((p) => p.l)).toEqual([0.9, 0.65, 1, 0.9]);
    expect(points[3].s).toBeCloseTo(0.32);
  });
});

describe("géométrie de la roue", () => {
  it("place 0° en haut et tourne dans le sens horaire", () => {
    const top = pointToXY({ hue: 0, s: 1 }, 100);
    expect(top.x).toBeCloseTo(0);
    expect(top.y).toBeCloseTo(-100);
    const right = pointToXY({ hue: 90, s: 0.5 }, 100);
    expect(right.x).toBeCloseTo(50);
    expect(right.y).toBeCloseTo(0);
  });

  it("fait l'aller-retour position → point, et borne la saturation à 1", () => {
    const p = xyToPoint(...(Object.values(pointToXY({ hue: 200, s: 0.3 }, 80)) as [number, number]), 80);
    expect(p.hue).toBeCloseTo(200);
    expect(p.s).toBeCloseTo(0.3);
    expect(xyToPoint(0, 500, 100)).toEqual({ hue: 180, s: 1 });
  });
});

describe("hslToRgb255", () => {
  it("donne le même résultat que culori", () => {
    for (const [h, s, l] of [
      [0, 1, 0.5],
      [37, 0.6, 0.3],
      [200, 0.25, 0.8],
      [359, 1, 0.5],
      [120, 0, 0.4],
    ]) {
      const c = rgb({ mode: "hsl", h, s, l });
      expect(hslToRgb255(h, s, l)).toEqual([c.r, c.g, c.b].map((v) => Math.round(v * 255)));
    }
  });
});

describe("rgbaToWheelPoint", () => {
  it("fait l'aller-retour point → couleur → point", () => {
    for (const p of [
      { hue: 0, s: 1, l: 0.5 },
      { hue: 120, s: 0.6, l: 0.4 },
      { hue: 200, s: 0.8, l: 0.7 },
      { hue: 300, s: 0.5, l: 0.3 },
    ]) {
      const back = rgbaToWheelPoint(wheelPointToRgba(p));
      expect(back.hue).toBeCloseTo(p.hue, 0);
      expect(back.s).toBeCloseTo(p.s, 1);
      expect(back.l).toBeCloseTo(p.l, 1);
    }
  });

  it("place un vert écran sur le vert du peintre et un gris au centre", () => {
    expect(rgbaToWheelPoint({ r: 0, g: 255, b: 0, a: 1 }).hue).toBeCloseTo(180);
    expect(rgbaToWheelPoint({ r: 128, g: 128, b: 128, a: 0.5 })).toMatchObject({ hue: 0, s: 0 });
  });

  it("ne montre une couleur que si sa luminosité est proche de celle de la roue", () => {
    expect(isVisibleAtLightness({ hue: 0, s: 1, l: 0.55 }, 0.5)).toBe(true);
    expect(isVisibleAtLightness({ hue: 0, s: 1, l: 0.6 }, 0.5)).toBe(true);
    expect(isVisibleAtLightness({ hue: 0, s: 1, l: 0.7 }, 0.5)).toBe(false);
  });
});
