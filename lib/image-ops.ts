import type { Project } from "./model";
import { mapTab } from "./project-ops";

export function attachImage(project: Project, tabId: string, imageId: string): Project {
  return mapTab(project, tabId, (tab) =>
    tab.imageIds.includes(imageId) ? tab : { ...tab, imageIds: [...tab.imageIds, imageId] },
  );
}

export function detachImage(project: Project, tabId: string, imageId: string): Project {
  return mapTab(project, tabId, (tab) =>
    tab.imageIds.includes(imageId) ? { ...tab, imageIds: tab.imageIds.filter((id) => id !== imageId) } : tab,
  );
}

/** Une image reste stockée tant qu'un onglet ou le moodboard s'en sert (un onglet dupliqué partage ses images). */
export function isImageUsed(project: Project, imageId: string): boolean {
  return (
    project.tabs.some((tab) => tab.imageIds.includes(imageId)) ||
    project.moodboard.items.some((item) => item.kind === "image" && item.imageId === imageId)
  );
}
