"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { PAINT_BRANDS, type Paint, type PaintBrand } from "@/lib/paints";

let catalogPromise: Promise<Paint[]> | null = null;

/** Catalogue des peintures, chargé à part (≈ 250 Ko) la première fois qu'on en a besoin. */
export function usePaintCatalog(): Paint[] | null {
  const [catalog, setCatalog] = useState<Paint[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    catalogPromise ??= import("@/data/paints.json").then((m) => m.default as Paint[]);
    void catalogPromise.then((paints) => {
      if (!cancelled) setCatalog(paints);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return catalog;
}

export type PaintPrefs = { brands: PaintBrand[]; includeSpecial: boolean; figuresOnly: boolean };

const KEY = "color-squirrel:paint-prefs";
const DEFAULT_PREFS: PaintPrefs = { brands: [...PAINT_BRANDS], includeSpecial: false, figuresOnly: true };

function readPrefs(): PaintPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<PaintPrefs> | null;
    if (!raw) return DEFAULT_PREFS;
    return {
      brands: PAINT_BRANDS.filter((b) => raw.brands?.includes(b)),
      includeSpecial: raw.includeSpecial === true,
      // Absent des réglages enregistrés avant #47 : gammes de figurines seulement par défaut.
      figuresOnly: raw.figuresOnly !== false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

let current: PaintPrefs | null = null;
const listeners = new Set<() => void>();

function snapshot(): PaintPrefs {
  current ??= readPrefs();
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Marques affichées et gammes translucides : simple confort d'affichage, gardé dans ce navigateur et
 * partagé en direct entre la palette et le panneau de l'élément (#47).
 */
export function usePaintPrefs() {
  // Rendu serveur et hydratation avec les réglages par défaut, puis ceux du navigateur.
  const prefs = useSyncExternalStore(subscribe, snapshot, () => DEFAULT_PREFS);

  const update = useCallback((next: PaintPrefs) => {
    current = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Stockage indisponible (navigation privée…) : le réglage vaut pour la session.
    }
    listeners.forEach((listener) => listener());
  }, []);

  return [prefs, update] as const;
}
