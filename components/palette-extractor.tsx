"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { ColorChip } from "@/components/color-chip";
import { Button } from "@/components/ui/button";
import { drawWheel } from "@/components/wheel-tool";
import { formatHex, toCss } from "@/lib/color";
import type { DecodedImage } from "@/lib/image-decode";
import type { Rgba } from "@/lib/model";
import { extractPalette, type ExtractedColor } from "@/lib/palette-extract";
import { pointToXY, rgbaToWheelPoint } from "@/lib/wheel";
import type { Zone } from "@/lib/zone";

const COUNTS = [3, 4, 5, 6, 8] as const;

/** Palette dominante de l'image, ou de la zone tracée dessus, recalculée en direct (k-means). */
type Props = {
  image: DecodedImage;
  zone: Zone | null;
  onAdd: (colors: Rgba[]) => void;
  onUseInWheel: (color: Rgba) => void;
};

export function PaletteExtractor({ image, zone, onAdd, onUseInWheel }: Props) {
  const [count, setCount] = useState<number>(5);
  // Pendant un glisser, React saute les calculs intermédiaires plutôt que de bloquer le geste.
  const deferredZone = useDeferredValue(zone);
  const colors = useMemo(() => extractPalette(image.pixels, count, deferredZone), [image, count, deferredZone]);

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Palette dominante</span>
        <span className="text-xs text-zinc-500">{zone ? (zone.shape === "rond" ? "zone ronde" : "zone carrée") : "image entière"}</span>
        <label className="ml-auto flex items-center gap-1 text-xs text-zinc-600">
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
      </div>
      {colors.length > 0 && (
        <div className="flex items-start gap-3">
          <MiniWheel colors={colors} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <ul aria-label="Palette extraite" className="flex overflow-hidden rounded-md border border-zinc-200">
              {colors.map(({ color, share }) => (
                <li
                  key={formatHex(color)}
                  className="flex min-w-0 flex-col"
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
            <Button size="sm" variant="primary" onClick={() => onAdd(colors.map((c) => c.color))}>
              Ajouter ces {colors.length} couleurs
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const MINI = 112;
const MAX_DOT = 13;

/** Répartition des couleurs extraites sur la roue : position = teinte et valeur, taille = part. */
function MiniWheel({ colors }: { colors: ExtractedColor[] }) {
  return (
    <div
      role="img"
      aria-label={`Répartition sur la roue de ${colors.length} couleurs`}
      className="relative shrink-0"
      style={{ width: MINI, height: MINI }}
    >
      <canvas
        ref={(el) => {
          if (el) drawWheel(el, 1, false, false, MINI);
        }}
        aria-hidden
        className="absolute inset-0 opacity-40"
        style={{ width: MINI, height: MINI }}
      />
      <svg viewBox={`${-MINI / 2} ${-MINI / 2} ${MINI} ${MINI}`} className="absolute inset-0" aria-hidden>
        {colors.map(({ color, share }) => {
          const { x, y } = pointToXY(rgbaToWheelPoint(color), MINI / 2 - 4);
          return (
            <circle
              key={formatHex(color)}
              cx={x}
              cy={y}
              r={Math.max(3, MAX_DOT * Math.sqrt(share))}
              fill={toCss({ ...color, a: 1 })}
              stroke="white"
              strokeWidth={1.5}
            >
              <title>{`${formatHex(color)} — ${Math.round(share * 100)} %`}</title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}
