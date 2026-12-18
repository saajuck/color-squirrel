"use client";

import { useEffect, useState } from "react";
import { store } from "@/lib/store";

/** Vignette d'une image stockée (URL d'objet créée puis libérée avec le composant). */
export function ImageThumbnail({ imageId, className = "" }: { imageId: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    void store.getImage(imageId).then((image) => {
      if (cancelled || !image) return;
      objectUrl = URL.createObjectURL(image.blob);
      setUrl(objectUrl);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageId]);

  if (!url) return <span className={`block bg-zinc-100 ${className}`} />;
  // eslint-disable-next-line @next/next/no-img-element -- URL d'objet locale, rien à optimiser côté serveur.
  return <img src={url} alt="" className={`object-cover ${className}`} draggable={false} />;
}
