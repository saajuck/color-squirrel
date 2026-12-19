import { describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { createProject } from "./project-ops";
import { createStore } from "./store";
import type { StoredImage } from "./model";

let n = 0;
const freshStore = () => createStore(`test-${n++}`);

function image(projectId: string, id: string): StoredImage {
  return {
    id,
    projectId,
    blob: new Blob(["x"], { type: "image/png" }),
    width: 1,
    height: 1,
    origin: "upload",
    createdAt: 0,
  };
}

describe("store", () => {
  it("enregistre et relit un projet, en mettant à jour updatedAt", async () => {
    const s = freshStore();
    const p = createProject("Salon", 1);
    const saved = await s.saveProject(p, 42);
    expect(saved.updatedAt).toBe(42);
    expect(await s.getProject(p.id)).toEqual(saved);
  });

  it("liste les projets du plus récent au plus ancien", async () => {
    const s = freshStore();
    const a = await s.saveProject(createProject("A"), 1);
    const b = await s.saveProject(createProject("B"), 2);
    expect((await s.listProjects()).map((p) => p.id)).toEqual([b.id, a.id]);
  });

  it("supprime un projet avec ses images, sans toucher aux autres", async () => {
    const s = freshStore();
    const a = await s.saveProject(createProject("A"));
    const b = await s.saveProject(createProject("B"));
    await s.putImage(image(a.id, "ia"));
    await s.putImage(image(b.id, "ib"));
    await s.deleteProject(a.id);
    expect(await s.getProject(a.id)).toBeUndefined();
    expect(await s.getImage("ia")).toBeUndefined();
    expect(await s.getImage("ib")).toBeDefined();
    expect((await s.listImages(b.id)).map((i) => i.id)).toEqual(["ib"]);
  });

  it("pose puis retire le point neutre d'une image, sans toucher au reste", async () => {
    const s = freshStore();
    const p = await s.saveProject(createProject("A"));
    await s.putImage(image(p.id, "ia"));
    await s.setImageNeutral("ia", { x: 0.25, y: 0.75 });
    expect((await s.getImage("ia"))?.neutral).toEqual({ x: 0.25, y: 0.75 });
    await s.setImageNeutral("ia", null);
    const cleared = await s.getImage("ia");
    expect(cleared && "neutral" in cleared).toBe(false);
    expect(cleared?.width).toBe(1);
    await s.setImageNeutral("absente", { x: 0, y: 0 });
    expect(await s.getImage("absente")).toBeUndefined();
  });
});

