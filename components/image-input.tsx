"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ImageOrigin } from "@/lib/model";

type Props = {
  onImage: (blob: Blob, origin: ImageOrigin) => void;
  /** Écoute les collages sur toute la page (sauf dans un champ de saisie) tant que le composant est affiché. */
  listenToPaste?: boolean;
  busy?: boolean;
  children?: ReactNode;
};

/** Zone d'ajout d'image : choix de fichier, glisser-déposer, collage. */
export function ImageInput({ onImage, listenToPaste = true, busy, children }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const onImageRef = useRef(onImage);
  useEffect(() => {
    onImageRef.current = onImage;
  });

  useEffect(() => {
    if (!listenToPaste) return;
    function onPaste(e: ClipboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      const file = [...(e.clipboardData?.items ?? [])]
        .find((item) => item.kind === "file" && item.type.startsWith("image/"))
        ?.getAsFile();
      if (!file) return;
      e.preventDefault();
      onImageRef.current(file, "paste");
    }
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [listenToPaste]);

  return (
    <div
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        for (const file of e.dataTransfer.files) onImage(file, "upload");
      }}
      className={`flex flex-col gap-2 rounded-lg border-2 border-dashed p-3 text-sm ${
        over ? "border-zinc-900 bg-zinc-50" : "border-zinc-300"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => fileInput.current?.click()} disabled={busy}>
          Choisir une image…
        </Button>
        <span className="text-xs text-zinc-500">ou glisse-la ici, ou colle-la (Ctrl/⌘ + V)</span>
      </div>
      {children}
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        aria-label="Image à ajouter"
        onChange={(e) => {
          for (const file of e.target.files ?? []) onImage(file, "upload");
          e.target.value = "";
        }}
      />
    </div>
  );
}
