"use client";

import { useState } from "react";
import { ColorChip } from "@/components/color-chip";
import { Button } from "@/components/ui/button";
import { formatHex } from "@/lib/color";
import type { DecodedImage } from "@/lib/image-decode";
import type { Rgba } from "@/lib/model";
import { extractPalette, type ExtractedColor } from "@/lib/palette-extract";

const COUNTS = [3, 4, 5, 6, 8] as const;

/** Extraction automatique de la palette dominante d'une image (k-means). */
type Props = {
  image: DecodedImage;
  onAdd: (colors: Rgba[]) => void;
  onUseInWheel: (color: Rgba) => void;
};

export function PaletteExtractor({ image, onAdd, onUseInWheel }: Props) {
  const [count, setCount] = useState<number>(5);
  const [result, setResult] = useState<{ image: DecodedImage; colors: ExtractedColor[] } | null>(null);
  const colors = result?.image === image ? result.colors : null;

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Palette dominante</span>
        <label className="flex items-center gap-1 text-xs text-zinc-600">
          Couleurs
          <select
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className="rounded border border-zinc-300 px-1 py-0.5"
          >
            {COUNTS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => setResult({ image, colors: extractPalette(image.pixels, count) })}
        >
          Extraire
        </Button>
      </div>
      {colors && (
        <>
          <ul aria-label="Palette extraite" className="flex overflow-hidden rounded-md border border-zinc-200">
            {colors.map(({ color, share }) => (
              <li
                key={formatHex(color)}
                className="flex flex-col"
                style={{ flexGrow: Math.max(share, 0.04), flexBasis: 0 }}
              >
                <button
                  type="button"
                  aria-label={`${formatHex(color)}, ${Math.round(share * 100)} % : partir de cette couleur dans la roue`}
                  title={`${formatHex(color)} — ${Math.round(share * 100)} % — clic : ouvrir dans la roue`}
                  onClick={() => onUseInWheel(color)}
                  className="flex flex-col text-left hover:opacity-80"
                >
                  <ColorChip color={color} className="h-10 w-full" />
                  <span className="truncate px-1 text-[10px] text-zinc-500">{Math.round(share * 100)} %</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-zinc-500">Clique une teinte pour l&apos;ouvrir dans la roue.</p>
          <Button size="sm" variant="primary" onClick={() => onAdd(colors.map((c) => c.color))}>
            Ajouter ces {colors.length} couleurs
          </Button>
        </>
      )}
    </div>
  );
}
