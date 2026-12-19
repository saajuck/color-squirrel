import { describe, expect, it } from "vitest";
import { formatHex, formatRgba, formatShare, parseColor, toCss } from "./color";

describe("parseColor", () => {
  it("lit les formats hexadécimaux, avec ou sans #", () => {
    expect(parseColor("#ff8000")).toEqual({ r: 255, g: 128, b: 0, a: 1 });
    expect(parseColor("FF800080")).toEqual({ r: 255, g: 128, b: 0, a: 0.502 });
    expect(parseColor("#f80")).toEqual({ r: 255, g: 136, b: 0, a: 1 });
  });

  it("lit rgb(), rgba() et hsl()", () => {
    expect(parseColor("rgb(10, 20, 30)")).toEqual({ r: 10, g: 20, b: 30, a: 1 });
    expect(parseColor("rgba(10, 20, 30, 0.25)")).toEqual({ r: 10, g: 20, b: 30, a: 0.25 });
    expect(parseColor("rgb(10 20 30 / 50%)")).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
    expect(parseColor("hsl(0 100% 50%)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
  });

  it("refuse ce qui n'est pas une couleur", () => {
    expect(parseColor("")).toBeNull();
    expect(parseColor("bleu")).toBeNull();
    expect(parseColor("#12")).toBeNull();
  });
});

describe("formatage", () => {
  const c = { r: 255, g: 128, b: 0, a: 0.5 };

  it("formate en #RRGGBBAA, alpha toujours présent", () => {
    expect(formatHex(c)).toBe("#FF800080");
    expect(formatHex({ ...c, a: 1 })).toBe("#FF8000FF");
  });

  it("formate en rgba()", () => {
    expect(formatRgba(c)).toBe("rgba(255, 128, 0, 0.5)");
    expect(formatRgba({ ...c, a: 0.502 })).toBe("rgba(255, 128, 0, 0.5)");
  });

  it("fait l'aller-retour texte → couleur → texte", () => {
    expect(formatHex(parseColor("#12AB34CD")!)).toBe("#12AB34CD");
    expect(toCss(c)).toBe("rgb(255 128 0 / 0.5)");
  });

  it("écrit une part en pourcentage à la française, y compris pour une trace", () => {
    expect([0.031, 0.0017, 0.00001, 0].map(formatShare)).toEqual(["3,1 %", "0,17 %", "< 0,01 %", "0 %"]);
  });
});

