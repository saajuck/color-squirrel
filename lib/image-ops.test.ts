import { describe, expect, it } from "vitest";
import { attachImage, detachImage, isImageUsed } from "./image-ops";
import { createProject, duplicateTab } from "./project-ops";

describe("images d'un onglet", () => {
  it("rattache une image une seule fois, et la détache", () => {
    const p = createProject("P");
    const tabId = p.tabs[0].id;
    const once = attachImage(p, tabId, "img");
    expect(attachImage(once, tabId, "img")).toBe(once);
    expect(once.tabs[0].imageIds).toEqual(["img"]);
    expect(detachImage(once, tabId, "img").tabs[0].imageIds).toEqual([]);
  });

  it("considère une image utilisée tant qu'un onglet ou le moodboard la référence", () => {
    const p = attachImage(createProject("P"), createProject("x").tabs[0].id, "none");
    const tabId = p.tabs[0].id;
    const withImage = attachImage(p, tabId, "img");
    const { project: duplicated, tab } = duplicateTab(withImage, tabId);
    const detachedOnce = detachImage(duplicated, tabId, "img");
    expect(isImageUsed(detachedOnce, "img")).toBe(true);
    expect(isImageUsed(detachImage(detachedOnce, tab!.id, "img"), "img")).toBe(false);
    const onBoard = {
      ...p,
      moodboard: { items: [{ id: "m", kind: "image" as const, imageId: "img", x: 0, y: 0, w: 1, h: 1 }] },
    };
    expect(isImageUsed(onBoard, "img")).toBe(true);
  });
});
