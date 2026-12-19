import { describe, expect, it } from "vitest";
import type { Project, StoredImage } from "./model";
import { createProject } from "./project-ops";
import { exportFileName, parseProjectFile, ProjectFileError, serializeProject } from "./project-file";

function projectWithImage(): { project: Project; image: StoredImage } {
  const project = createProject("Salon d'été");
  const image: StoredImage = {
    id: "img-1",
    projectId: project.id,
    blob: new Blob([new Uint8Array([0, 1, 2, 250, 255])], { type: "image/png" }),
    width: 3,
    height: 2,
    origin: "url",
    sourceUrl: "https://example.com/a.png",
    createdAt: 5,
    neutral: { x: 0.1, y: 0.9 },
  };
  project.tabs[0].swatches.push({ id: "s1", color: { r: 10, g: 20, b: 30, a: 0.5 }, locked: true });
  project.moodboard.items.push(
    { id: "m1", kind: "image", imageId: "img-1", x: 0, y: 0, w: 10, h: 10 },
    { id: "m2", kind: "palette", tabId: project.tabs[0].id, x: 1, y: 1, w: 5, h: 5 },
  );
  return { project, image };
}

describe("fichier projet", () => {
  it("fait l'aller-retour export / import en gardant couleurs et octets d'image", async () => {
    const { project, image } = projectWithImage();
    const text = await serializeProject(project, [image]);
    const imported = parseProjectFile(text, 99);

    expect(imported.project.name).toBe("Salon d'été");
    expect(imported.project.tabs).toEqual(project.tabs);
    expect(imported.project.updatedAt).toBe(99);
    expect(imported.images).toHaveLength(1);
    const [img] = imported.images;
    expect(img.projectId).toBe(imported.project.id);
    expect(img.sourceUrl).toBe("https://example.com/a.png");
    expect(img.neutral).toEqual({ x: 0.1, y: 0.9 });
    expect(img.blob.type).toBe("image/png");
    expect([...new Uint8Array(await img.blob.arrayBuffer())]).toEqual([0, 1, 2, 250, 255]);
  });

  it("donne de nouveaux identifiants et relie le moodboard aux nouvelles images", async () => {
    const { project, image } = projectWithImage();
    const imported = parseProjectFile(await serializeProject(project, [image]));
    expect(imported.project.id).not.toBe(project.id);
    expect(imported.images[0].id).not.toBe("img-1");
    const imageItem = imported.project.moodboard.items.find((i) => i.kind === "image");
    expect(imageItem && imageItem.kind === "image" && imageItem.imageId).toBe(imported.images[0].id);
  });

  it("refuse un fichier qui n'est pas un projet", () => {
    expect(() => parseProjectFile("pas du json")).toThrow(ProjectFileError);
    expect(() => parseProjectFile(JSON.stringify({ format: "autre" }))).toThrow(/pas un projet/);
    expect(() => parseProjectFile(JSON.stringify({ format: "color-squirrel/project", version: 9 }))).toThrow(/Version/);
    expect(() =>
      parseProjectFile(
        JSON.stringify({ format: "color-squirrel/project", version: 1, project: { name: 1 }, images: [] }),
      ),
    ).toThrow(/mal formé/);
  });

  it("construit un nom de fichier sans accents ni caractères spéciaux", () => {
    expect(exportFileName(createProject("Salon d'été / v2"))).toBe("salon-d-ete-v2.color-squirrel.json");
  });
});
