import type { Project, Rgba, Swatch, SwatchOrigin } from "./model";
import { mapTab, moveById, newId } from "./project-ops";

/**
 * Opérations sur les couleurs d'un onglet.
 * Une couleur verrouillée est protégée : ni supprimée, ni modifiée. Elle reste déplaçable.
 */

export function addSwatches(project: Project, tabId: string, colors: Rgba[]): Project {
  if (colors.length === 0) return project;
  const swatches: Swatch[] = colors.map((color) => ({ id: newId(), color, locked: false }));
  return mapTab(project, tabId, (tab) => ({ ...tab, swatches: [...tab.swatches, ...swatches] }));
}

/** Ajoute une couleur prélevée dans une image, en gardant l'endroit du prélèvement. */
export function addPickedSwatch(project: Project, tabId: string, color: Rgba, origin: SwatchOrigin): Project {
  const swatch: Swatch = { id: newId(), color, locked: false, origin };
  return mapTab(project, tabId, (tab) => ({ ...tab, swatches: [...tab.swatches, swatch] }));
}

/** Déplace le marqueur d'une couleur prélevée : nouvelle position, nouvelle couleur. */
export function movePickedSwatch(
  project: Project,
  tabId: string,
  swatchId: string,
  color: Rgba,
  origin: SwatchOrigin,
): Project {
  return updateSwatch(project, tabId, swatchId, (s) => ({ ...s, color, origin }));
}

export function removeSwatch(project: Project, tabId: string, swatchId: string): Project {
  return mapSwatches(project, tabId, (swatches) => {
    const target = swatches.find((s) => s.id === swatchId);
    return !target || target.locked ? swatches : swatches.filter((s) => s.id !== swatchId);
  });
}

export function moveSwatch(project: Project, tabId: string, fromId: string, toId: string): Project {
  return mapSwatches(project, tabId, (swatches) => moveById(swatches, fromId, toId));
}

export function toggleSwatchLock(project: Project, tabId: string, swatchId: string): Project {
  return updateSwatch(project, tabId, swatchId, (s) => ({ ...s, locked: !s.locked }), { evenIfLocked: true });
}

export function renameSwatch(project: Project, tabId: string, swatchId: string, name: string): Project {
  const trimmed = name.trim();
  return updateSwatch(project, tabId, swatchId, (s) => (trimmed ? { ...s, name: trimmed } : withoutName(s)));
}

export function setSwatchColor(project: Project, tabId: string, swatchId: string, color: Rgba): Project {
  return updateSwatch(project, tabId, swatchId, (s) => ({ ...s, color }));
}

function updateSwatch(
  project: Project,
  tabId: string,
  swatchId: string,
  fn: (swatch: Swatch) => Swatch,
  { evenIfLocked = false } = {},
): Project {
  return mapSwatches(project, tabId, (swatches) => {
    let changed = false;
    const next = swatches.map((s) => {
      if (s.id !== swatchId || (s.locked && !evenIfLocked)) return s;
      changed = true;
      return fn(s);
    });
    return changed ? next : swatches;
  });
}

function mapSwatches(project: Project, tabId: string, fn: (swatches: Swatch[]) => Swatch[]): Project {
  return mapTab(project, tabId, (tab) => {
    const swatches = fn(tab.swatches);
    return swatches === tab.swatches ? tab : { ...tab, swatches };
  });
}

function withoutName(swatch: Swatch): Swatch {
  const { name: _name, ...rest } = swatch;
  void _name;
  return rest;
}
