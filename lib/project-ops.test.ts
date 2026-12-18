import { describe, expect, it } from "vitest";
import { createProject, renameProject } from "./project-ops";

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
