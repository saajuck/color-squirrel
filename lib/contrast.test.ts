import { describe, expect, it } from "vitest";
import { compositeOver, contrastRatio, formatRatio, relativeLuminance, wcagVerdicts } from "./contrast";

const black = { r: 0, g: 0, b: 0, a: 1 };
const white = { r: 255, g: 255, b: 255, a: 1 };

describe("contraste WCAG", () => {
  it("donne 21:1 pour noir sur blanc et 1:1 pour une couleur sur elle-même", () => {
    expect(contrastRatio(black, white)).toBeCloseTo(21);
    expect(contrastRatio(white, black)).toBeCloseTo(21);
    expect(contrastRatio(white, white)).toBeCloseTo(1);
  });

  it("calcule la luminance relative des primaires", () => {
    expect(relativeLuminance({ r: 255, g: 0, b: 0, a: 1 })).toBeCloseTo(0.2126);
    expect(relativeLuminance({ r: 0, g: 255, b: 0, a: 1 })).toBeCloseTo(0.7152);
  });

  it("retrouve des valeurs de référence", () => {
    // #777777 sur blanc : 4,48 (le cas d'école qui échoue de peu en AA).
    expect(contrastRatio({ r: 119, g: 119, b: 119, a: 1 }, white)).toBeCloseTo(4.48, 2);
  });

  it("compose les transparences : premier plan sur le fond, fond sur du blanc", () => {
    expect(compositeOver({ r: 0, g: 0, b: 0, a: 0.5 }, white)).toEqual({ r: 128, g: 128, b: 128, a: 1 });
    // Un noir à 0 % d'opacité ne se voit pas : contraste nul.
    expect(contrastRatio({ ...black, a: 0 }, white)).toBeCloseTo(1);
    // Un fond transparent revient à la page blanche.
    expect(contrastRatio(black, { ...black, a: 0 })).toBeCloseTo(21);
  });

  it("applique les seuils sans arrondir le ratio", () => {
    const pass = (ratio: number) => Object.fromEntries(wcagVerdicts(ratio).map((v) => [v.label, v.pass]));
    expect(pass(4.499)["Texte courant AA"]).toBe(false);
    expect(pass(4.5)).toMatchObject({ "Texte courant AA": true, "Texte courant AAA": false, "Grand texte AAA": true });
    expect(pass(3)).toMatchObject({
      "Grand texte AA": true,
      "Interface et graphiques": true,
      "Texte courant AA": false,
    });
  });

  it("affiche le ratio tronqué à deux décimales", () => {
    expect(formatRatio(4.4999)).toBe("4,49 : 1");
    expect(formatRatio(21)).toBe("21,00 : 1");
  });
});
