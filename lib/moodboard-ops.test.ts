import { describe, expect, it } from "vitest";
import {
  addImageItem,
  addPaletteItem,
  BOARD_SIZE,
  MIN_ITEM_SIZE,
  removeItem,
  restackItem,
  setItemFrame,
} from "./moodboard-ops";
import { createProject, removeTab, addTab } from "./project-ops";

describe("moodboard", () => {
  it("pose la bande d'un onglet existant, en cascade", () => {
    const p = createProject("P");
    const tabId = p.tabs[0].id;
    const first = addPaletteItem(p, tabId);
    const second = addPaletteItem(first.project, tabId);
    const [a, b] = second.project.moodboard.items;
    expect(a).toMatchObject({ kind: "palette", tabId, x: 40, y: 40 });
    expect(b).toMatchObject({ x: 68, y: 68 });
    expect(addPaletteItem(p, "inconnu").itemId).toBeNull();
  });

  it("pose une image réduite à 320 px en gardant ses proportions", () => {
    const { project } = addImageItem(createProject("P"), "img", { width: 1600, height: 800 });
    expect(project.moodboard.items[0]).toMatchObject({ kind: "image", imageId: "img", w: 320, h: 160 });
    const small = addImageItem(createProject("P"), "img", { width: 100, height: 10 });
    expect(small.project.moodboard.items[0]).toMatchObject({ w: 100, h: MIN_ITEM_SIZE });
  });

  it("déplace et redimensionne en restant dans le moodboard", () => {
    const { project, itemId } = addImageItem(createProject("P"), "img", { width: 200, height: 100 });
    const moved = setItemFrame(project, itemId, { x: 500.4, y: -30 });
    expect(moved.moodboard.items[0]).toMatchObject({ x: 500, y: 0, w: 200, h: 100 });
    const tiny = setItemFrame(moved, itemId, { w: 5, h: 5 });
    expect(tiny.moodboard.items[0]).toMatchObject({ w: MIN_ITEM_SIZE, h: MIN_ITEM_SIZE });
    const outside = setItemFrame(moved, itemId, { x: 99999, y: 99999 });
    expect(outside.moodboard.items[0]).toMatchObject({ x: BOARD_SIZE.width - 200, y: BOARD_SIZE.height - 100 });
    expect(setItemFrame(moved, itemId, { x: 500 })).toBe(moved);
  });

  it("change l'ordre d'affichage et retire un élément", () => {
    let p = createProject("P");
    const ids: string[] = [];
    for (const img of ["a", "b", "c"]) {
      const r = addImageItem(p, img, { width: 10, height: 10 });
      p = r.project;
      ids.push(r.itemId);
    }
    const order = (q: typeof p) => q.moodboard.items.map((i) => i.id);
    expect(order(restackItem(p, ids[0], "front"))).toEqual([ids[1], ids[2], ids[0]]);
    expect(order(restackItem(p, ids[2], "back"))).toEqual([ids[2], ids[0], ids[1]]);
    expect(restackItem(p, ids[2], "front")).toBe(p);
    expect(order(removeItem(p, ids[1]))).toEqual([ids[0], ids[2]]);
  });

  it("perd la bande d'un onglet supprimé", () => {
    const p = addTab(createProject("P")).project;
    const { project } = addPaletteItem(p, p.tabs[1].id);
    expect(removeTab(project, p.tabs[1].id).moodboard.items).toEqual([]);
  });
});
