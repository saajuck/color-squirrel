import { describe, expect, it } from "vitest";
import { harmonyPoints } from "./harmonies";
import { rybToRgbHue } from "./ryb";

const base = { hue: 10, c: 0.8, l: 0.6 };

describe("harmonies", () => {
  it("donne les complémentaires du peintre : rouge–vert, jaune–violet, bleu–orange", () => {
    expect(rybToRgbHue(harmonyPoints("complementaire", { ...base, hue: 0 })[1].hue)).toBe(120);
    expect(rybToRgbHue(harmonyPoints("complementaire", { ...base, hue: 120 })[1].hue)).toBe(280);
    expect(rybToRgbHue(harmonyPoints("complementaire", { ...base, hue: 240 })[1].hue)).toBe(30);
  });

  it("calcule les angles de chaque harmonie, base en premier, à valeur et intensité égales", () => {
    const hues = (kind: Parameters<typeof harmonyPoints>[0]) => harmonyPoints(kind, base).map((p) => p.hue);
    expect(hues("analogue")).toEqual([10, 340, 40]);
    expect(hues("triadique")).toEqual([10, 130, 250]);
    expect(hues("complementaire-divisee")).toEqual([10, 160, 220]);
    expect(hues("rectangle")).toEqual([10, 70, 190, 250]);
    expect(hues("carre")).toEqual([10, 100, 190, 280]);
    expect(harmonyPoints("triadique", base).every((p) => p.l === base.l && p.c === base.c)).toBe(true);
  });

  it("varie valeur et intensité en monochrome, sans changer de teinte", () => {
    const points = harmonyPoints("monochrome", { hue: 50, c: 0.8, l: 0.9 });
    expect(points.every((p) => p.hue === 50)).toBe(true);
    expect(points.map((p) => p.l)).toEqual([0.9, 0.65, 1, 0.9]);
    expect(points[3].c).toBeCloseTo(0.32);
  });
});
