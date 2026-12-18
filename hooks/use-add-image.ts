"use client";

import { useCallback, useState } from "react";
import { readImageSize, UnreadableImageError } from "@/lib/image-decode";
import type { ImageOrigin, StoredImage } from "@/lib/model";
import { newId } from "@/lib/project-ops";
import { store } from "@/lib/store";

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

/**
 * Enregistre une image fournie par l'utilisateur (fichier, collage…) et renvoie son identifiant.
 * Le rattachement à un onglet ou au moodboard reste à la charge de l'appelant.
 */
export function useAddImage(projectId: string) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const addImage = useCallback(
    async (blob: Blob, origin: ImageOrigin, sourceUrl?: string): Promise<string | null> => {
      setError(null);
      if (!blob.type.startsWith("image/")) {
        setError("Ce fichier n'est pas une image.");
        return null;
      }
      if (blob.size > MAX_IMAGE_BYTES) {
        setError("Image trop lourde (25 Mo maximum).");
        return null;
      }
      setBusy(true);
      try {
        const { width, height } = await readImageSize(blob);
        const image: StoredImage = {
          id: newId(),
          projectId,
          blob,
          width,
          height,
          origin,
          sourceUrl,
          createdAt: Date.now(),
        };
        await store.putImage(image);
        return image.id;
      } catch (e) {
        setError(e instanceof UnreadableImageError ? e.message : "Impossible d'ajouter cette image.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [projectId],
  );

  return { addImage, error, setError, busy };
}
