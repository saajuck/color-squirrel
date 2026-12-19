import { describe, expect, it } from "vitest";
import catalog from "@/data/paints.json";
import { isFigureRange, matchQuality, nearestPaints, PAINT_BRANDS, type Paint } from "./paints";

const paints = catalog as Paint[];

const fixture: Paint[] = [
  { brand: "Citadel", name: "Mephiston Red", range: "Base", hex: "#9A1115" },
  { brand: "Citadel", name: "Evil Sunz Scarlet", range: "Layer", hex: "#C01411" },
  { brand: "Citadel", name: "Abaddon Black", range: "Base", hex: "#000000" },
  { brand: "Citadel", name: "Carroburg Crimson", range: "Shade", hex: "#A82A70", special: true },
  { brand: "Vallejo", name: "Bloody Red", code: "72.010", range: "Game Color", hex: "#C21E1E" },
  { brand: "AK Interactive", name: "Black", code: "AK11029", range: "Standard (3rd Gen)", hex: "#1A1A1A" },
];

describe("nearestPaints", () => {
  const red = { r: 192, g: 20, b: 17, a: 1 };

  it("classe les pots par écart perçu, marque par marque", () => {
    const result = nearestPaints(fixture, red, { perBrand: 2 });
    expect(result.get("Citadel")!.map((m) => m.paint.name)).toEqual(["Evil Sunz Scarlet", "Mephiston Red"]);
    expect(result.get("Citadel")![0].deltaE).toBeCloseTo(0, 5);
    expect(result.get("Vallejo")!.map((m) => m.paint.name)).toEqual(["Bloody Red"]);
    expect(result.get("AK Interactive")!.map((m) => m.paint.name)).toEqual(["Black"]);
  });

  it("écarte les gammes translucides, sauf si on les demande", () => {
    const pink = { r: 168, g: 42, b: 112, a: 1 };
    expect(
      nearestPaints(fixture, pink)
        .get("Citadel")!
        .some((m) => m.paint.special),
    ).toBe(false);
    expect(nearestPaints(fixture, pink, { includeSpecial: true }).get("Citadel")![0].paint.name).toBe(
      "Carroburg Crimson",
    );
  });

  it("ignore l'alpha et ne garde que les marques demandées", () => {
    const result = nearestPaints(fixture, { ...red, a: 0.2 }, { brands: ["Vallejo"] });
    expect([...result.keys()]).toEqual(["Vallejo"]);
    expect(result.get("Vallejo")![0].paint.name).toBe("Bloody Red");
  });

  it("ne montre qu'une version d'une même peinture (pot, aérographe…)", () => {
    const withAir: Paint[] = [
      fixture[1],
      { brand: "Citadel", name: "Evil Sunz Scarlet", range: "Air", hex: "#C01411" },
      fixture[0],
    ];
    const list = nearestPaints(withAir, red).get("Citadel")!;
    expect(list.map((m) => `${m.paint.name} ${m.paint.range}`)).toEqual([
      "Evil Sunz Scarlet Layer",
      "Mephiston Red Base",
    ]);
  });

  it("tolère un écart de valeur quand on le demande (pot photographié dans la lumière ou l'ombre)", () => {
    const catalog: Paint[] = [
      { brand: "Citadel", name: "Même teinte, plus clair", range: "Layer", hex: "#D06060" },
      { brand: "Citadel", name: "Même clarté, autre teinte", range: "Layer", hex: "#A85030" },
    ];
    const target = { r: 0xb0, g: 0x40, b: 0x40, a: 1 };
    const best = (lightnessTolerance: number) =>
      nearestPaints(catalog, target, { brands: ["Citadel"], perBrand: 1, lightnessTolerance }).get("Citadel")![0].paint.name;
    expect(best(1)).toBe("Même clarté, autre teinte");
    expect(best(2)).toBe("Même teinte, plus clair");
  });

  it("se limite aux gammes de figurines quand on le demande", () => {
    const catalog: Paint[] = [
      { brand: "AK Interactive", name: "Dunkelgelb", range: "AFV (3rd Gen)", hex: "#DBCB77" },
      { brand: "AK Interactive", name: "Ice Yellow", range: "Standard (3rd Gen)", hex: "#FEEE8E" },
    ];
    const target = { r: 0xdb, g: 0xcb, b: 0x77, a: 1 };
    const best = (figuresOnly: boolean) =>
      nearestPaints(catalog, target, { brands: ["AK Interactive"], perBrand: 1, figuresOnly }).get("AK Interactive")![0].paint.name;
    expect(best(false)).toBe("Dunkelgelb");
    expect(best(true)).toBe("Ice Yellow");
    expect(["Model Air", "Game Air", "AFV", "Mecha Color", "Panzer Aces", "Air (3rd Gen)"].some(isFigureRange)).toBe(false);
    expect(["Base", "Layer", "Game Color", "Model Color", "Standard (3rd Gen)", "Figures"].every(isFigureRange)).toBe(true);
  });

  it("qualifie l'écart", () => {
    expect([0.5, 3, 7, 20].map(matchQuality)).toEqual(["très proche", "proche", "approchant", "éloigné"]);
  });
});

describe("catalogue importé", () => {
  it("contient les trois marques, avec des hex valides", () => {
    for (const brand of PAINT_BRANDS) expect(paints.filter((p) => p.brand === brand).length).toBeGreaterThan(100);
    expect(paints.every((p) => /^#[0-9A-F]{6}$/.test(p.hex) && p.name && p.range)).toBe(true);
  });

  it("trouve des pots exacts pour des couleurs du catalogue", () => {
    const abaddon = paints.find((p) => p.brand === "Citadel" && p.name === "Abaddon Black")!;
    const match = nearestPaints(paints, { r: 0, g: 0, b: 0, a: 1 }).get("Citadel")![0];
    expect(match.paint.hex).toBe(abaddon.hex);
    expect(match.deltaE).toBeCloseTo(0, 5);
  });
});
