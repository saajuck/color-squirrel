"use client";

import { useEffect, useState } from "react";
import { decodeImage, UnreadableImageError, type DecodedImage } from "@/lib/image-decode";
import { store } from "@/lib/store";
import type { NeutralPoint } from "@/lib/white-balance";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; image: DecodedImage; id: string; neutral: NeutralPoint | null };

export function useDecodedImage(imageId: string | null) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    if (!imageId) return;
    let cancelled = false;
    void (async () => {
      try {
        const stored = await store.getImage(imageId);
        if (!stored) throw new UnreadableImageError("Image introuvable dans ce navigateur.");
        const image = await decodeImage(imageId, stored.blob);
        if (!cancelled) setState({ status: "ready", image, id: imageId, neutral: stored.neutral ?? null });
      } catch (error) {
        if (!cancelled) {
          setState({
            status: "error",
            message: error instanceof UnreadableImageError ? error.message : "Image illisible.",
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [imageId]);

  // Tant que la nouvelle image n'est pas prête, on ne montre pas l'ancienne.
  if (state.status === "ready" && state.id !== imageId) return { status: "loading" } as const;
  return state;
}
