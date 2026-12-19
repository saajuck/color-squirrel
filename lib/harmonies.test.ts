import { describe, expect, it } from "vitest";
import { HARMONIES, harmonyBaseFromPoint, harmonyPoints } from "./harmonies";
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

describe("harmonies rigides", () => {
  const offsets = (points: { hue: number }[]) => points.map((p) => (((p.hue - points[0].hue) % 360) + 360) % 360);

  it("garde la forme du schéma quel que soit le point déplacé", () => {
    for (const { kind } of HARMONIES) {
      if (kind === "monochrome") continue;
      const before = harmonyPoints(kind, base);
      before.forEach((p, index) => {
        const moved = { ...p, hue: p.hue + 47, l: 0.3, c: 0.5 };
        const after = harmonyPoints(kind, harmonyBaseFromPoint(kind, index, moved, base));
        expect(offsets(after)).toEqual(offsets(before));
        expect(after[index].hue).toBeCloseTo(((moved.hue % 360) + 360) % 360);
        expect(after.every((q) => q.l === 0.3 && q.c === 0.5)).toBe(true);
      });
    }
  });

  it("fait tourner tout le triangle quand on déplace un sommet", () => {
    const tri = harmonyPoints("triadique", { hue: 0, c: 1, l: 0.5 });
    const next = harmonyPoints("triadique", harmonyBaseFromPoint("triadique", 2, { ...tri[2], hue: 250 }, tri[0]));
    expect(next.map((p) => p.hue)).toEqual([10, 130, 250]);
  });

  it("en monochrome, déplace tout le dégradé de valeur sans le déformer", () => {
    const mono = harmonyPoints("monochrome", { hue: 50, c: 0.8, l: 0.5 });
    const next = harmonyPoints(
      "monochrome",
      harmonyBaseFromPoint("monochrome", 1, { ...mono[1], hue: 80, l: 0.35 }, mono[0]),
    );
    expect(next.map((p) => p.hue)).toEqual([80, 80, 80, 80]);
    expect(next.map((p) => p.l)).toEqual([0.6, 0.35, 0.85, 0.6]);
    expect(harmonyBaseFromPoint("monochrome", 3, { ...mono[3], c: 0.1 }, mono[0]).c).toBe(0.8);
  });
});
