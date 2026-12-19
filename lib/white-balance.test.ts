import { describe, expect, it } from "vitest";
import type { Pixels } from "./pixels";
import { applyGains, neutralGains, NeutralRejected, parseNeutralPoint } from "./white-balance";

/** Image uniforme d'une couleur. */
const uniform = (r: number, g: number, b: number, size = 20): Pixels => {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let o = 0; o < data.length; o += 4) data.set([r, g, b, 255], o);
  return { data, width: size, height: size };
};

describe("balance des blancs par point neutre", () => {
  it("ramène au gris un repère teinté par la lumière, et corrige le reste de l'image pareil", () => {
    // Gris photographié sous une lumière froide : un peu trop de bleu, pas assez de rouge.
    const pixels = uniform(150, 160, 185);
    const gains = neutralGains(pixels, { x: 0.5, y: 0.5 });
    const corrected = applyGains(pixels, gains);
    const [r, g, b] = corrected.data;
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(1);
    // Même luminance qu'avant : le gris obtenu tombe entre les canaux d'origine.
    expect(g).toBeGreaterThan(150);
    expect(g).toBeLessThan(185);
  });

  it("laisse l'image intacte pour un repère déjà neutre", () => {
    const pixels = uniform(128, 128, 128);
    const gains = neutralGains(pixels, { x: 0.1, y: 0.9 });
    gains.forEach((k) => expect(k).toBeCloseTo(1, 6));
    expect(Array.from(applyGains(pixels, gains).data.slice(0, 4))).toEqual([128, 128, 128, 255]);
  });

  it("garde l'alpha et ne modifie pas l'image d'origine", () => {
    const pixels = uniform(100, 120, 140);
    pixels.data[3] = 40;
    const corrected = applyGains(pixels, [1.2, 1, 0.8]);
    expect(corrected.data[3]).toBe(40);
    expect(Array.from(pixels.data.slice(0, 3))).toEqual([100, 120, 140]);
  });

  it("refuse un repère trop sombre, trop coloré ou qui demanderait une correction extrême", () => {
    expect(() => neutralGains(uniform(5, 5, 6), { x: 0.5, y: 0.5 })).toThrow(NeutralRejected);
    expect(() => neutralGains(uniform(200, 40, 50), { x: 0.5, y: 0.5 })).toThrow(/trop coloré/);
    expect(() => neutralGains(uniform(255, 255, 0, 20), { x: 0.5, y: 0.5 })).toThrow(NeutralRejected);
  });

  it("ne garde d'un point lu en base ou dans un fichier que des coordonnées relatives valides", () => {
    expect(parseNeutralPoint({ x: 0.2, y: 1 })).toEqual({ x: 0.2, y: 1 });
    expect(parseNeutralPoint({ x: 1.5, y: 0.2 })).toBeUndefined();
    expect(parseNeutralPoint("0.2,0.3")).toBeUndefined();
    expect(parseNeutralPoint(undefined)).toBeUndefined();
  });
});
