import { describe, expect, it } from "vitest";
import { parseColor } from "./color";
import { detectHarmonies, type WeightedPoint } from "./harmony-detect";
import { chromaOf, rgbaToWheelPoint } from "./wheel";

const at = (hue: number, share: number, c = 0.9, l = 0.6): WeightedPoint => ({
  point: { hue, c, l },
  chroma: c * 0.2,
  share,
});
/** Couleur réelle, convertie comme le fait l'interface. */
const real = (hex: string, share: number): WeightedPoint => {
  const color = parseColor(hex)!;
  return { point: rgbaToWheelPoint(color), chroma: chromaOf(color), share };
};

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

  it("ne prend pas un gris sombre à peine teinté pour une couleur (#33)", () => {
    // Palette relevée sur une photo de figurine : fond gris-bleu sombre, un rouge à 2 %.
    const photo = [
      real("#23282E", 0.32),
      real("#303439", 0.26),
      real("#171719", 0.15),
      real("#524E4B", 0.08),
      real("#766F69", 0.07),
      real("#919793", 0.06),
      real("#B9C5C1", 0.04),
      real("#8A3B33", 0.02),
    ];
    expect(detectHarmonies(photo)).toEqual([]);
  });

  it("lit une harmonie quand les couleurs franches pèsent assez, même entourées de neutres", () => {
    const [top] = detectHarmonies([real("#23282E", 0.7), real("#C0392B", 0.15), real("#2E8B57", 0.15)]);
    expect(top.kind).toBe("complementaire");
  });
});
