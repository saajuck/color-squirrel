import { describe, expect, it } from "vitest";
import { addTab, createProject, duplicateTab, moveTab, removeTab, renameProject, renameTab } from "./project-ops";

describe("createProject", () => {
  it("crée un projet avec un premier onglet vide et un moodboard vide", () => {
    const p = createProject("  Cuisine  ", 10);
    expect(p.name).toBe("Cuisine");
    expect(p.createdAt).toBe(10);
    expect(p.tabs).toHaveLength(1);
    expect(p.tabs[0].swatches).toEqual([]);
    expect(p.moodboard.items).toEqual([]);
  });

  it("donne un nom par défaut à un projet sans nom", () => {
    expect(createProject("   ").name).toBe("Sans titre");
  });
});

describe("renameProject", () => {
  it("renomme avec un nom nettoyé", () => {
    expect(renameProject(createProject("A"), " B ").name).toBe("B");
  });

  it("ignore un nom vide", () => {
    const p = createProject("A");
    expect(renameProject(p, "  ")).toBe(p);
  });
});

describe("onglets", () => {
  const base = () => createProject("P");

  it("ajoute un onglet avec un nom libre suivant", () => {
    const { project, tab } = addTab(base());
    expect(tab.name).toBe("Palette 2");
    expect(project.tabs.at(-1)).toBe(tab);
    expect(addTab(project).tab.name).toBe("Palette 3");
  });

  it("renomme, et ignore un nom vide", () => {
    const p = base();
    const id = p.tabs[0].id;
    expect(renameTab(p, id, " Murs ").tabs[0].name).toBe("Murs");
    expect(renameTab(p, id, " ")).toBe(p);
  });

  it("duplique un onglet juste après l'original, avec des couleurs aux identifiants neufs", () => {
    let p = base();
    p = addTab(p).project;
    p.tabs[0].swatches.push({ id: "s1", color: { r: 1, g: 2, b: 3, a: 1 }, locked: false });
    const { project, tab } = duplicateTab(p, p.tabs[0].id);
    expect(project.tabs.map((t) => t.name)).toEqual(["Palette 1", "Palette 1 (copie)", "Palette 2"]);
    expect(tab?.swatches[0].color).toEqual({ r: 1, g: 2, b: 3, a: 1 });
    expect(tab?.swatches[0].id).not.toBe("s1");
  });

  it("supprime un onglet et ses bandes sur le moodboard, mais jamais le dernier", () => {
    let p = addTab(base()).project;
    const [a, b] = p.tabs;
    p = {
      ...p,
      moodboard: {
        items: [
          { id: "m1", kind: "palette", tabId: a.id, x: 0, y: 0, w: 1, h: 1 },
          { id: "m2", kind: "palette", tabId: b.id, x: 0, y: 0, w: 1, h: 1 },
        ],
      },
    };
    const after = removeTab(p, a.id);
    expect(after.tabs.map((t) => t.id)).toEqual([b.id]);
    expect(after.moodboard.items.map((i) => i.id)).toEqual(["m2"]);
    expect(removeTab(after, b.id)).toBe(after);
  });

  it("réordonne par glisser-déposer", () => {
    let p = addTab(addTab(base()).project).project;
    const [a, , c] = p.tabs;
    p = moveTab(p, a.id, c.id);
    expect(p.tabs.map((t) => t.name)).toEqual(["Palette 2", "Palette 3", "Palette 1"]);
  });
});
