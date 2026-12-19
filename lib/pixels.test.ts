import { describe, expect, it } from "vitest";
import { displayToPixel, sampleAverage, toValueGray, workingSize, type Pixels } from "./pixels";
import { valueGray, valueOf } from "./wheel";

/** Image 3×3 : un pixel rouge au centre, blanc autour, et un coin transparent. */
function image(): Pixels {
  const px = (r: number, g: number, b: number, a = 255) => [r, g, b, a];
  const rows = [
    [px(0, 0, 0, 0), px(255, 255, 255), px(255, 255, 255)],
    [px(255, 255, 255), px(255, 0, 0), px(255, 255, 255)],
    [px(255, 255, 255), px(255, 255, 255), px(255, 255, 255)],
  ];
  return { data: new Uint8ClampedArray(rows.flat(2)), width: 3, height: 3 };
}

describe("sampleAverage", () => {
  it("lit un pixel exact en taille 1", () => {
    expect(sampleAverage(image(), 1, 1, 1)).toEqual({ r: 255, g: 0, b: 0, a: 1 });
  });

  it("moyenne un carré 3×3 en ignorant la teinte des pixels transparents", () => {
    // 7 blancs + 1 rouge opaques, 1 transparent : la moyenne ne doit pas être assombrie par le noir transparent.
    expect(sampleAverage(image(), 1, 1, 3)).toEqual({ r: 255, g: 223, b: 223, a: 0.889 });
  });

  it("tronque l'échantillon aux bords de l'image", () => {
    // Coin bas-droite en 3×3 : seuls 4 pixels existent (1 rouge, 3 blancs).
    expect(sampleAverage(image(), 2, 2, 3)).toEqual({ r: 255, g: 191, b: 191, a: 1 });
    // En 5×5 depuis un coin, l'échantillon couvre toute l'image 3×3.
    expect(sampleAverage(image(), 2, 2, 5)).toEqual(sampleAverage(image(), 1, 1, 3));
  });

  it("renvoie du transparent sur une zone entièrement transparente", () => {
    expect(sampleAverage(image(), 0, 0, 1)).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  });
});

describe("displayToPixel", () => {
  const rect = { left: 10, top: 20, width: 100, height: 50 };

  it("convertit un point affiché en pixel de l'image d'origine", () => {
    expect(displayToPixel(10, 20, rect, 1000, 500)).toEqual({ x: 0, y: 0 });
    expect(displayToPixel(60, 45, rect, 1000, 500)).toEqual({ x: 500, y: 250 });
  });

  it("reste dans l'image au bord et au-delà", () => {
    expect(displayToPixel(110, 70, rect, 1000, 500)).toEqual({ x: 999, y: 499 });
    expect(displayToPixel(0, 0, rect, 1000, 500)).toEqual({ x: 0, y: 0 });
  });
});

describe("workingSize", () => {
  it("garde la taille d'une image raisonnable et réduit une image géante en gardant ses proportions", () => {
    expect(workingSize(4000, 3000)).toEqual({ width: 4000, height: 3000 });
    const big = workingSize(8000, 6000);
    expect(big.width * big.height).toBeLessThanOrEqual(4096 * 4096);
    expect(big.width / big.height).toBeCloseTo(4 / 3, 2);
  });

  it("passe une image en gris de valeur : même valeur perçue, alpha gardé, original intact", () => {
    const data = new Uint8ClampedArray([128, 128, 128, 255, 0, 0, 255, 255, 255, 255, 0, 40]);
    const gray = toValueGray({ data, width: 3, height: 1 }).data;
    // Un gris reste lui-même ; le bleu pur prend le gris de sa valeur (pas presque noir comme en luminance gamma).
    expect(Array.from(gray.slice(0, 4))).toEqual([128, 128, 128, 255]);
    const blue = valueGray(valueOf({ r: 0, g: 0, b: 255, a: 1 })).r;
    expect(Array.from(gray.slice(4, 8))).toEqual([blue, blue, blue, 255]);
    expect(blue).toBeGreaterThan(70);
    expect(gray[11]).toBe(40);
    expect(Array.from(data.slice(4, 7))).toEqual([0, 0, 255]);
  });
});

