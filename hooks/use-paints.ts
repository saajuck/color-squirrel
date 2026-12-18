"use client";

import { useCallback, useEffect, useState } from "react";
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

export type PaintPrefs = { brands: PaintBrand[]; includeSpecial: boolean };

const KEY = "color-squirrel:paint-prefs";
const DEFAULT_PREFS: PaintPrefs = { brands: [...PAINT_BRANDS], includeSpecial: false };

function readPrefs(): PaintPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<PaintPrefs> | null;
    if (!raw) return DEFAULT_PREFS;
    return {
      brands: PAINT_BRANDS.filter((b) => raw.brands?.includes(b)),
      includeSpecial: raw.includeSpecial === true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/** Marques affichées et gammes translucides : simple confort d'affichage, gardé dans ce navigateur. */
export function usePaintPrefs() {
  const [prefs, setPrefs] = useState<PaintPrefs>(DEFAULT_PREFS);

  useEffect(() => {
    // Lu après le premier rendu pour que le rendu serveur et le premier rendu client coïncident.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrefs(readPrefs());
  }, []);

  const update = useCallback((next: PaintPrefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Stockage indisponible (navigation privée…) : le réglage vaut pour la session.
    }
  }, []);

  return [prefs, update] as const;
}
