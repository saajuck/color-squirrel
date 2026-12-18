import type { Project, Tab } from "./model";

export function newId(): string {
  return crypto.randomUUID();
}

export function createTab(name: string): Tab {
  return { id: newId(), name, swatches: [], imageIds: [] };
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

export function addTab(project: Project, name?: string): { project: Project; tab: Tab } {
  const tab = createTab(name ?? nextTabName(project));
  return { project: { ...project, tabs: [...project.tabs, tab] }, tab };
}

export function renameTab(project: Project, tabId: string, name: string): Project {
  const trimmed = name.trim();
  if (!trimmed) return project;
  return mapTab(project, tabId, (tab) => (tab.name === trimmed ? tab : { ...tab, name: trimmed }));
}

/** Copie l'onglet (couleurs comprises, avec de nouveaux identifiants) juste après l'original. */
export function duplicateTab(project: Project, tabId: string): { project: Project; tab: Tab | null } {
  const index = project.tabs.findIndex((t) => t.id === tabId);
  if (index < 0) return { project, tab: null };
  const source = project.tabs[index];
  const copy: Tab = {
    id: newId(),
    name: `${source.name} (copie)`,
    swatches: source.swatches.map((s) => ({ ...s, id: newId() })),
    imageIds: [...source.imageIds],
  };
  const tabs = [...project.tabs];
  tabs.splice(index + 1, 0, copy);
  return { project: { ...project, tabs }, tab: copy };
}

/** Supprime l'onglet et ses bandes sur le moodboard. Le dernier onglet d'un projet ne se supprime pas. */
export function removeTab(project: Project, tabId: string): Project {
  if (project.tabs.length <= 1 || !project.tabs.some((t) => t.id === tabId)) return project;
  return {
    ...project,
    tabs: project.tabs.filter((t) => t.id !== tabId),
    moodboard: {
      items: project.moodboard.items.filter((item) => !(item.kind === "palette" && item.tabId === tabId)),
    },
  };
}

export function moveTab(project: Project, fromId: string, toId: string): Project {
  const tabs = moveById(project.tabs, fromId, toId);
  return tabs === project.tabs ? project : { ...project, tabs };
}

export function mapTab(project: Project, tabId: string, fn: (tab: Tab) => Tab): Project {
  let changed = false;
  const tabs = project.tabs.map((tab) => {
    if (tab.id !== tabId) return tab;
    const next = fn(tab);
    if (next !== tab) changed = true;
    return next;
  });
  return changed ? { ...project, tabs } : project;
}

/** Déplace l'élément `fromId` à la position de `toId` (sémantique de glisser-déposer). */
export function moveById<T extends { id: string }>(items: T[], fromId: string, toId: string): T[] {
  const from = items.findIndex((i) => i.id === fromId);
  const to = items.findIndex((i) => i.id === toId);
  if (from < 0 || to < 0 || from === to) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function nextTabName(project: Project): string {
  const names = new Set(project.tabs.map((t) => t.name));
  let n = project.tabs.length + 1;
  while (names.has(`Palette ${n}`)) n++;
  return `Palette ${n}`;
}
