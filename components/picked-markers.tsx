"use client";

import { useState, type PointerEvent } from "react";
import { formatHex, toCss } from "@/lib/color";
import type { DecodedImage } from "@/lib/image-decode";
import type { Rgba, Swatch, SwatchOrigin } from "@/lib/model";
import { displayToPixel, sampleAverage, type SampleSize } from "@/lib/pixels";

type Props = {
  image: DecodedImage;
  imageId: string;
  swatches: Swatch[];
  sampleSize: SampleSize;
  onMove: (swatchId: string, color: Rgba, origin: SwatchOrigin) => void;
};

/**
 * Marqueurs des couleurs prélevées dans cette image. On les fait glisser pour reprendre la couleur
 * à un autre endroit (la couleur de l'onglet suit). Une couleur verrouillée a un marqueur fixe.
 */
export function PickedMarkers({ image, imageId, swatches, sampleSize, onMove }: Props) {
  const [drag, setDrag] = useState<{ id: string; origin: SwatchOrigin; color: Rgba } | null>(null);
  const { pixels } = image;

  function locate(e: PointerEvent<HTMLElement>): { origin: SwatchOrigin; color: Rgba } {
    const rect = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    const { x, y } = displayToPixel(e.clientX, e.clientY, rect, pixels.width, pixels.height);
    return {
      origin: { imageId, x: (x + 0.5) / pixels.width, y: (y + 0.5) / pixels.height },
      color: sampleAverage(pixels, x, y, sampleSize),
    };
  }

  return swatches
    .filter((s) => s.origin?.imageId === imageId)
    .map((swatch) => {
      const live = drag?.id === swatch.id ? drag : null;
      const origin = live?.origin ?? swatch.origin!;
      const color = live?.color ?? swatch.color;
      return (
        <button
          key={swatch.id}
          type="button"
          aria-label={`Marqueur ${swatch.name ?? formatHex(swatch.color)}${swatch.locked ? " (verrouillée)" : ", glisser pour déplacer"}`}
          title={swatch.name ?? formatHex(color)}
          className={`absolute z-10 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)] ${
            swatch.locked ? "cursor-not-allowed" : "cursor-grab active:cursor-grabbing"
          }`}
          style={{ left: `${origin.x * 100}%`, top: `${origin.y * 100}%`, background: toCss(color) }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (swatch.locked) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrag({ id: swatch.id, ...locate(e) });
          }}
          onPointerMove={(e) => {
            e.stopPropagation();
            if (drag?.id === swatch.id) setDrag({ id: swatch.id, ...locate(e) });
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            if (drag?.id !== swatch.id) return;
            const end = locate(e);
            setDrag(null);
            onMove(swatch.id, end.color, end.origin);
          }}
          onPointerCancel={() => setDrag(null)}
        />
      );
    });
}
