import type { Project, Tab } from "./model";

export function newId(): string {
  return crypto.randomUUID();
}

export function createTab(name: string): Tab {
  return { id: newId(), name, swatches: [] };
}

export function createProject(name: string, now = Date.now()): Project {
  return {
    id: newId(),
    name: name.trim() || "Sans titre",
    createdAt: now,
    updatedAt: now,
    tabs: [createTab("Palette 1")],
    moodboard: { items: [] },
  };
}

export function renameProject(project: Project, name: string): Project {
  const trimmed = name.trim();
  if (!trimmed || trimmed === project.name) return project;
  return { ...project, name: trimmed };
}
