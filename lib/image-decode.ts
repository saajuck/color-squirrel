import { toValueGray, workingSize, type Pixels } from "./pixels";

export type DecodedImage = {
  /** Toile hors écran à la résolution de travail : source de l'affichage et de la loupe. */
  canvas: HTMLCanvasElement;
  pixels: Pixels;
  /** Taille d'origine du fichier. */
  naturalWidth: number;
  naturalHeight: number;
};

export class UnreadableImageError extends Error {}

const cache = new Map<string, Promise<DecodedImage>>();

/** Décode une image une seule fois par identifiant, en sRGB et en respectant l'orientation EXIF. */
export function decodeImage(id: string, blob: Blob): Promise<DecodedImage> {
  let pending = cache.get(id);
  if (!pending) {
    pending = decode(blob);
    pending.catch(() => cache.delete(id));
    cache.set(id, pending);
  }
  return pending;
}

export function forgetDecodedImage(id: string) {
  cache.delete(id);
}

/** Même image avec d'autres pixels (balance des blancs corrigée) : nouvelle toile, même taille d'origine. */
export function withPixels(image: DecodedImage, pixels: Pixels): DecodedImage {
  const canvas = document.createElement("canvas");
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  canvas
    .getContext("2d", { colorSpace: "srgb" })
    // Les pixels viennent d'un ArrayBuffer ordinaire (jamais partagé) : pas besoin de copie.
    ?.putImageData(new ImageData(pixels.data as Uint8ClampedArray<ArrayBuffer>, pixels.width, pixels.height), 0, 0);
  return { ...image, canvas, pixels };
}

async function decode(blob: Blob): Promise<DecodedImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    throw new UnreadableImageError(
      "Ce navigateur ne sait pas lire cette image (format non pris en charge, par exemple HEIC hors Safari).",
    );
  }
  const { width, height } = workingSize(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true, colorSpace: "srgb" });
  if (!ctx) throw new UnreadableImageError("Impossible de lire les pixels de cette image.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  const naturalWidth = bitmap.width;
  const naturalHeight = bitmap.height;
  bitmap.close();
  const { data } = ctx.getImageData(0, 0, width, height, { colorSpace: "srgb" });
  return { canvas, pixels: { data, width, height }, naturalWidth, naturalHeight };
}

/**
 * Vignette en gris de valeur (#45) : l'image réduite à `maxSide` px de côté, passée en gris de valeur,
 * renvoyée en URL d'objet (à libérer par l'appelant). Suffisant pour l'affichage, bien plus léger que
 * l'image de travail.
 */
export async function valueGrayUrl(blob: Blob, maxSide = 1024): Promise<string> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true, colorSpace: "srgb" });
  if (!ctx) throw new UnreadableImageError("Impossible de lire les pixels de cette image.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const gray = toValueGray(ctx.getImageData(0, 0, width, height, { colorSpace: "srgb" }));
  ctx.putImageData(new ImageData(gray.data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!out) throw new UnreadableImageError("Impossible de préparer la version noir et blanc de cette image.");
  return URL.createObjectURL(out);
}

/** Taille d'origine d'une image, en vérifiant au passage que le navigateur sait la décoder. */
export async function readImageSize(blob: Blob): Promise<{ width: number; height: number }> {
  try {
    const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    throw new UnreadableImageError(
      "Ce navigateur ne sait pas lire cette image (format non pris en charge, par exemple HEIC hors Safari).",
    );
  }
}
