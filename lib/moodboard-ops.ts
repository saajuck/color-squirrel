import type { MoodboardItem, Project } from "./model";
import { newId } from "./project-ops";

export const MIN_ITEM_SIZE = 40;
export const BOARD_SIZE = { width: 2400, height: 1600 } as const;
const PALETTE_SIZE = { w: 320, h: 96 };
const IMAGE_MAX = 320;

/** Position en cascade pour que les ajouts successifs ne se recouvrent pas exactement. */
function nextPosition(project: Project) {
  const n = project.moodboard.items.length % 12;
  return { x: 40 + n * 28, y: 40 + n * 28 };
}

function withItems(project: Project, items: MoodboardItem[]): Project {
  return { ...project, moodboard: { ...project.moodboard, items } };
}

/** Pose la bande d'un onglet sur le moodboard. Elle référence l'onglet : elle en suit les couleurs. */
export function addPaletteItem(project: Project, tabId: string): { project: Project; itemId: string | null } {
  if (!project.tabs.some((t) => t.id === tabId)) return { project, itemId: null };
  const item: MoodboardItem = { id: newId(), kind: "palette", tabId, ...nextPosition(project), ...PALETTE_SIZE };
  return { project: withItems(project, [...project.moodboard.items, item]), itemId: item.id };
}

/** Pose une image, réduite pour tenir dans 320 px en gardant ses proportions. */
export function addImageItem(
  project: Project,
  imageId: string,
  size: { width: number; height: number },
): { project: Project; itemId: string } {
  const scale = Math.min(1, IMAGE_MAX / Math.max(size.width, size.height));
  const item: MoodboardItem = {
    id: newId(),
    kind: "image",
    imageId,
    ...nextPosition(project),
    w: Math.max(MIN_ITEM_SIZE, Math.round(size.width * scale)),
    h: Math.max(MIN_ITEM_SIZE, Math.round(size.height * scale)),
  };
  return { project: withItems(project, [...project.moodboard.items, item]), itemId: item.id };
}

/** Déplace et/ou redimensionne un élément, en le gardant dans le moodboard et au-dessus de la taille minimale. */
export function setItemFrame(
  project: Project,
  itemId: string,
  frame: Partial<Pick<MoodboardItem, "x" | "y" | "w" | "h">>,
): Project {
  let changed = false;
  const items = project.moodboard.items.map((item) => {
    if (item.id !== itemId) return item;
    const w = Math.round(Math.min(BOARD_SIZE.width, Math.max(MIN_ITEM_SIZE, frame.w ?? item.w)));
    const h = Math.round(Math.min(BOARD_SIZE.height, Math.max(MIN_ITEM_SIZE, frame.h ?? item.h)));
    const x = Math.round(Math.min(BOARD_SIZE.width - w, Math.max(0, frame.x ?? item.x)));
    const y = Math.round(Math.min(BOARD_SIZE.height - h, Math.max(0, frame.y ?? item.y)));
    if (x === item.x && y === item.y && w === item.w && h === item.h) return item;
    changed = true;
    return { ...item, x, y, w, h };
  });
  return changed ? withItems(project, items) : project;
}

/** Passe l'élément au premier plan (fin du tableau) ou à l'arrière-plan (début). */
export function restackItem(project: Project, itemId: string, to: "front" | "back"): Project {
  const items = project.moodboard.items;
  const index = items.findIndex((i) => i.id === itemId);
  if (index < 0 || (to === "front" && index === items.length - 1) || (to === "back" && index === 0)) return project;
  const rest = items.filter((i) => i.id !== itemId);
  return withItems(project, to === "front" ? [...rest, items[index]] : [items[index], ...rest]);
}

export function removeItem(project: Project, itemId: string): Project {
  if (!project.moodboard.items.some((i) => i.id === itemId)) return project;
  return withItems(
    project,
    project.moodboard.items.filter((i) => i.id !== itemId),
  );
}
