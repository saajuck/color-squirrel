"use client";

import { useEffect, useState } from "react";
import { valueGrayUrl } from "@/lib/image-decode";
import { store } from "@/lib/store";

/**
 * Vignette d'une image stockée (URL d'objet créée puis libérée avec le composant). En mode
 * noir & blanc, la vignette est passée en gris de valeur (#45).
 */
export function ImageThumbnail({
  imageId,
  valueMode = false,
  className = "",
}: {
  imageId: string;
  valueMode?: boolean;
  className?: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    void store.getImage(imageId).then(async (image) => {
      if (cancelled || !image) return;
      const next = valueMode ? await valueGrayUrl(image.blob).catch(() => null) : URL.createObjectURL(image.blob);
      if (!next) return;
      if (cancelled) {
        URL.revokeObjectURL(next);
        return;
      }
      objectUrl = next;
      setUrl(next);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageId, valueMode]);

  if (!url) return <span className={`block bg-zinc-100 ${className}`} />;
  // eslint-disable-next-line @next/next/no-img-element -- URL d'objet locale, rien à optimiser côté serveur.
  return <img src={url} alt="" className={`object-cover ${className}`} draggable={false} />;
}
