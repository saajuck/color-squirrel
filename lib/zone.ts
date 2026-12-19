/**
 * Zone d'analyse sur une image, en coordonnées relatives (0–1) pour ne pas dépendre de la taille
 * d'affichage. Un rond reste un rond à l'écran : sa hauteur relative est ajustée au rapport de l'image.
 */
export type ZoneShape = "rond" | "carre";
export type Zone = { shape: ZoneShape; x: number; y: number; w: number; h: number };

/** Taille minimale d'une zone, en part de la largeur de l'image. */
export const MIN_ZONE = 0.03;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Ajuste une zone pour qu'un rond soit un vrai cercle à l'écran, puis la garde dans l'image. */
function fit(zone: Zone, aspect: number): Zone {
  let { w, h } = zone;
  if (zone.shape === "rond") {
    // aspect = largeur / hauteur de l'image : un cercle de largeur relative w a une hauteur relative w × aspect.
    const side = Math.min(Math.max(w, h / aspect), 1, 1 / aspect);
    w = side;
    h = side * aspect;
  }
  w = clamp(w, MIN_ZONE, 1);
  h = clamp(h, MIN_ZONE * aspect, 1);
  return { ...zone, w, h, x: clamp(zone.x, 0, 1 - w), y: clamp(zone.y, 0, 1 - h) };
}

/** Zone tracée d'un point à l'autre (dans n'importe quel sens). Un rond prend le plus grand côté. */
export function zoneFromDrag(
  shape: ZoneShape,
  from: { x: number; y: number },
  to: { x: number; y: number },
  aspect: number,
): Zone {
  let w = Math.abs(to.x - from.x);
  let h = Math.abs(to.y - from.y);
  if (shape === "rond") {
    const side = Math.max(w, h / aspect);
    w = side;
    h = side * aspect;
  }
  const x = to.x >= from.x ? from.x : from.x - w;
  const y = to.y >= from.y ? from.y : from.y - h;
  return fit({ shape, x, y, w, h }, aspect);
}

export function moveZone(zone: Zone, dx: number, dy: number, aspect: number): Zone {
  return fit({ ...zone, x: zone.x + dx, y: zone.y + dy }, aspect);
}

/** Redimensionne par le coin bas-droit (le coin haut-gauche reste en place). */
export function resizeZone(zone: Zone, corner: { x: number; y: number }, aspect: number): Zone {
  return zoneFromDrag(zone.shape, { x: zone.x, y: zone.y }, { x: Math.max(corner.x, zone.x), y: Math.max(corner.y, zone.y) }, aspect);
}

/** Rectangle englobant de la zone en pixels de l'image de travail. */
export function zoneBounds(zone: Zone, width: number, height: number) {
  const x0 = Math.floor(zone.x * width);
  const y0 = Math.floor(zone.y * height);
  const x1 = Math.min(width, Math.ceil((zone.x + zone.w) * width));
  const y1 = Math.min(height, Math.ceil((zone.y + zone.h) * height));
  return { x0, y0, x1, y1 };
}

/** Le pixel (px, py) — son centre — est-il dans la zone ? */
export function inZone(zone: Zone, px: number, py: number, width: number, height: number): boolean {
  const u = (px + 0.5) / width;
  const v = (py + 0.5) / height;
  if (u < zone.x || u > zone.x + zone.w || v < zone.y || v > zone.y + zone.h) return false;
  if (zone.shape === "carre") return true;
  const nx = (u - (zone.x + zone.w / 2)) / (zone.w / 2);
  const ny = (v - (zone.y + zone.h / 2)) / (zone.h / 2);
  return nx * nx + ny * ny <= 1;
}
