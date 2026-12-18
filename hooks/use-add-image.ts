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

  /** Récupère une image par URL via le proxy du serveur (CORS), puis l'enregistre comme une autre. */
  const addImageFromUrl = useCallback(
    async (url: string): Promise<string | null> => {
      setError(null);
      setBusy(true);
      let blob: Blob;
      try {
        const response = await fetch(`/api/image?url=${encodeURIComponent(url.trim())}`);
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          setError(body?.error ?? "Impossible de récupérer l'image.");
          return null;
        }
        blob = await response.blob();
      } catch {
        setError("Impossible de joindre le serveur.");
        return null;
      } finally {
        setBusy(false);
      }
      return addImage(blob, "url", url.trim());
    },
    [addImage],
  );

  return { addImage, addImageFromUrl, error, setError, busy };
}
