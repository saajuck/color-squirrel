import { describe, expect, it } from "vitest";
import { createProject } from "./project-ops";
import {
  addPickedSwatch,
  addSwatches,
  movePickedSwatch,
  moveSwatch,
  removeSwatch,
  renameSwatch,
  setSwatchColor,
  toggleSwatchLock,
} from "./swatch-ops";

const red = { r: 255, g: 0, b: 0, a: 1 };
const blue = { r: 0, g: 0, b: 255, a: 1 };
const green = { r: 0, g: 128, b: 0, a: 0.5 };

function setup() {
  const base = createProject("P");
  const tabId = base.tabs[0].id;
  const project = addSwatches(base, tabId, [red, blue, green]);
  const ids = project.tabs[0].swatches.map((s) => s.id);
  return { project, tabId, ids };
}

describe("couleurs d'un onglet", () => {
  it("ajoute des couleurs déverrouillées à la fin", () => {
    const { project } = setup();
    expect(project.tabs[0].swatches.map((s) => s.color)).toEqual([red, blue, green]);
    expect(project.tabs[0].swatches.every((s) => !s.locked)).toBe(true);
  });

  it("retire une couleur, sauf si elle est verrouillée", () => {
    const { project, tabId, ids } = setup();
    expect(removeSwatch(project, tabId, ids[0]).tabs[0].swatches).toHaveLength(2);
    const locked = toggleSwatchLock(project, tabId, ids[0]);
    expect(locked.tabs[0].swatches[0].locked).toBe(true);
    expect(removeSwatch(locked, tabId, ids[0])).toBe(locked);
  });

  it("ne modifie pas une couleur verrouillée, mais la laisse déplacer", () => {
    const { project, tabId, ids } = setup();
    const locked = toggleSwatchLock(project, tabId, ids[0]);
    expect(setSwatchColor(locked, tabId, ids[0], blue)).toBe(locked);
    expect(renameSwatch(locked, tabId, ids[0], "Rouge")).toBe(locked);
    const moved = moveSwatch(locked, tabId, ids[0], ids[2]);
    expect(moved.tabs[0].swatches.map((s) => s.id)).toEqual([ids[1], ids[2], ids[0]]);
  });

  it("nomme une couleur, et retire le nom si on l'efface", () => {
    const { project, tabId, ids } = setup();
    const named = renameSwatch(project, tabId, ids[1], "  Bleu roi ");
    expect(named.tabs[0].swatches[1].name).toBe("Bleu roi");
    expect("name" in renameSwatch(named, tabId, ids[1], "").tabs[0].swatches[1]).toBe(false);
  });
});

describe("couleurs prélevées dans une image", () => {
  it("garde le point de prélèvement, et le déplace avec la couleur sauf si elle est verrouillée", () => {
    const base = createProject("P");
    const tabId = base.tabs[0].id;
    const picked = addPickedSwatch(base, tabId, red, { imageId: "img", x: 0.1, y: 0.2 });
    const swatch = picked.tabs[0].swatches[0];
    expect(swatch.origin).toEqual({ imageId: "img", x: 0.1, y: 0.2 });
    const moved = movePickedSwatch(picked, tabId, swatch.id, blue, { imageId: "img", x: 0.5, y: 0.5 });
    expect(moved.tabs[0].swatches[0]).toMatchObject({ color: blue, origin: { x: 0.5, y: 0.5 } });
    const locked = toggleSwatchLock(picked, tabId, swatch.id);
    expect(movePickedSwatch(locked, tabId, swatch.id, blue, { imageId: "img", x: 0.5, y: 0.5 })).toBe(locked);
  });
});
