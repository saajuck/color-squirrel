import { describe, expect, it } from "vitest";
import { extractPalette } from "./palette-extract";
import type { Pixels } from "./pixels";

/** Image de `width` pixels de large : chaque bande [couleur, largeur] occupe toute la hauteur. */
function bands(bandsDef: Array<[[number, number, number, number], number]>, height = 10): Pixels {
  const width = bandsDef.reduce((sum, [, w]) => sum + w, 0);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    let x = 0;
    for (const [color, w] of bandsDef) {
      for (let i = 0; i < w; i++, x++) data.set(color, (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

const red: [number, number, number, number] = [230, 57, 70, 255];
const teal: [number, number, number, number] = [42, 157, 143, 255];
const cream: [number, number, number, number] = [250, 240, 220, 255];
const clear: [number, number, number, number] = [0, 0, 0, 0];

describe("extractPalette", () => {
  it("retrouve les couleurs d'une image, de la plus présente à la moins présente", () => {
    const result = extractPalette(
      bands([
        [red, 60],
        [teal, 30],
        [cream, 10],
      ]),
      3,
    );
    expect(result.map((r) => r.color)).toEqual([
      { r: 230, g: 57, b: 70, a: 1 },
      { r: 42, g: 157, b: 143, a: 1 },
      { r: 250, g: 240, b: 220, a: 1 },
    ]);
    expect(result.map((r) => Math.round(r.share * 10) / 10)).toEqual([0.6, 0.3, 0.1]);
  });

  it("ignore les pixels transparents", () => {
    const result = extractPalette(
      bands([
        [clear, 80],
        [teal, 20],
      ]),
      2,
    );
    expect(result).toEqual([{ color: { r: 42, g: 157, b: 143, a: 1 }, share: 1 }]);
  });

  it("donne moins de couleurs que demandé quand l'image en a moins", () => {
    expect(extractPalette(bands([[red, 10]]), 5)).toHaveLength(1);
  });

  it("n'analyse que la zone demandée", () => {
    // Bandes de 60 / 30 / 10 px sur 100 : un carré sur la bande du milieu ne voit que le vert d'eau.
    const img = bands([[red, 60], [teal, 30], [cream, 10]]);
    const zone = { shape: "carre" as const, x: 0.62, y: 0, w: 0.26, h: 1 };
    expect(extractPalette(img, 3, zone)).toEqual([{ color: { r: 42, g: 157, b: 143, a: 1 }, share: 1 }]);
  });

  it("est déterministe", () => {
    const img = bands([
      [red, 33],
      [teal, 33],
      [cream, 34],
    ]);
    expect(extractPalette(img, 2)).toEqual(extractPalette(img, 2));
  });
});
