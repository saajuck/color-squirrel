import type { NeutralPoint } from "./white-balance";

/** Couleur sRGB : r, g, b entiers 0–255 ; alpha 0–1. */
export type Rgba = { r: number; g: number; b: number; a: number };

export type Swatch = {
  id: string;
  color: Rgba;
  name?: string;
  locked: boolean;
  /** Point de l'image où la couleur a été prélevée (coordonnées relatives 0–1), pour son marqueur. */
  origin?: SwatchOrigin;
};

export type SwatchOrigin = { imageId: string; x: number; y: number };

/** Un onglet = une palette. */
export type Tab = {
  id: string;
  name: string;
  swatches: Swatch[];
  /** Images sources de la palette, dans l'ordre d'ajout. */
  imageIds: string[];
};

export type Moodboard = {
  items: MoodboardItem[];
};

/** Élément posé sur le moodboard. L'ordre du tableau donne l'ordre d'affichage (le dernier au-dessus). */
export type MoodboardItem = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
} & ({ kind: "palette"; tabId: string } | { kind: "image"; imageId: string });

export type Project = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  tabs: Tab[];
  moodboard: Moodboard;
};

export type ImageOrigin = "upload" | "paste" | "url";

/** Image source, stockée à part du projet (les blobs ne passent pas par l'objet projet). */
export type StoredImage = {
  id: string;
  projectId: string;
  blob: Blob;
  width: number;
  height: number;
  origin: ImageOrigin;
  sourceUrl?: string;
  createdAt: number;
  /** Point neutre de la balance des blancs (coordonnées relatives), s'il a été posé (#38). */
  neutral?: NeutralPoint;
};
