import { describe, expect, it } from "vitest";
import { inZone, MIN_ZONE, moveZone, resizeZone, zoneBounds, zoneFromDrag } from "./zone";

describe("zones d'analyse", () => {
  it("trace un carré dans n'importe quel sens", () => {
    expect(zoneFromDrag("carre", { x: 0.6, y: 0.7 }, { x: 0.2, y: 0.3 }, 1)).toEqual({
      shape: "carre",
      x: 0.2,
      y: 0.3,
      w: expect.closeTo(0.4),
      h: expect.closeTo(0.4),
    });
  });

  it("garde un rond circulaire à l'écran, même sur une image paysage", () => {
    // Image 2:1 : un cercle de 0,2 de large fait 0,4 de haut en coordonnées relatives.
    const z = zoneFromDrag("rond", { x: 0.1, y: 0.1 }, { x: 0.3, y: 0.2 }, 2);
    expect(z.w).toBeCloseTo(0.2);
    expect(z.h).toBeCloseTo(0.4);
  });

  it("garde la zone dans l'image et au-dessus de la taille minimale", () => {
    const tiny = zoneFromDrag("carre", { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, 1);
    expect(tiny.w).toBe(MIN_ZONE);
    const z = zoneFromDrag("carre", { x: 0.1, y: 0.1 }, { x: 0.4, y: 0.4 }, 1);
    const moved = moveZone(z, 0.9, -0.9, 1);
    expect(moved.x).toBeCloseTo(1 - z.w);
    expect(moved.y).toBe(0);
  });

  it("redimensionne par le coin bas-droit", () => {
    const z = zoneFromDrag("carre", { x: 0.1, y: 0.1 }, { x: 0.3, y: 0.3 }, 1);
    const bigger = resizeZone(z, { x: 0.6, y: 0.5 }, 1);
    expect(bigger).toMatchObject({ x: 0.1, y: 0.1, w: expect.closeTo(0.5), h: expect.closeTo(0.4) });
  });

  it("teste l'appartenance d'un pixel au carré et au rond", () => {
    const carre = { shape: "carre" as const, x: 0, y: 0, w: 0.5, h: 0.5 };
    const rond = { ...carre, shape: "rond" as const };
    // Image 10×10 : le pixel (0, 0) est dans le coin du carré, hors du rond inscrit.
    expect(inZone(carre, 0, 0, 10, 10)).toBe(true);
    expect(inZone(rond, 0, 0, 10, 10)).toBe(false);
    expect(inZone(rond, 2, 2, 10, 10)).toBe(true);
    expect(inZone(carre, 6, 2, 10, 10)).toBe(false);
    expect(zoneBounds(carre, 10, 10)).toEqual({ x0: 0, y0: 0, x1: 5, y1: 5 });
  });
});
