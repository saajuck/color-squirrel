import { describe, expect, it } from "vitest";
import { detectHarmonies, type WeightedPoint } from "./harmony-detect";

const at = (hue: number, share: number, c = 0.9, l = 0.6): WeightedPoint => ({
  point: { hue, c, l },
  share,
});

describe("détection d'harmonie", () => {
  it("reconnaît une complémentaire et retrouve son angle", () => {
    const [top] = detectHarmonies([at(10, 0.6), at(190, 0.4)]);
    expect(top.kind).toBe("complementaire");
    expect(top.score).toBeGreaterThan(0.9);
    expect(top.base.hue).toBe(10);
  });

  it("reconnaît une triade", () => {
    const [top] = detectHarmonies([at(0, 0.4), at(120, 0.3), at(240, 0.3)]);
    expect(top.kind).toBe("triadique");
  });

  it("préfère le monochrome quand une seule teinte est présente", () => {
    const [top] = detectHarmonies([
      at(200, 0.5, 0.9, 0.3),
      at(205, 0.5, 0.8, 0.8),
    ]);
    expect(top.kind).toBe("monochrome");
  });

  it("ignore les neutres et ne propose rien sans couleur franche", () => {
    expect(detectHarmonies([at(0, 0.5, 0.05), at(180, 0.5, 0.1)])).toEqual([]);
    const [top] = detectHarmonies([
      at(30, 0.3),
      at(210, 0.3),
      at(100, 0.4, 0.05),
    ]);
    expect(top.kind).toBe("complementaire");
  });

  it("pénalise les points d'harmonie restés vides", () => {
    const results = detectHarmonies([at(0, 0.5), at(180, 0.5)], 7);
    const carre = results.find((r) => r.kind === "carre");
    expect(carre?.score ?? 0).toBeLessThan(0.6);
  });

  it("place la base sur le point le plus chargé d'une harmonie symétrique", () => {
    const [top] = detectHarmonies([at(50, 0.2), at(230, 0.8)]);
    expect(top).toMatchObject({ kind: "complementaire", base: { hue: 230 } });
  });
});
