"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ColorChip } from "@/components/color-chip";
import { Button } from "@/components/ui/button";
import { formatHex } from "@/lib/color";
import type { DecodedImage } from "@/lib/image-decode";
import type { Rgba } from "@/lib/model";
import { displayToPixel, SAMPLE_SIZES, sampleAverage, type SampleSize } from "@/lib/pixels";

export type PickMode = "pipette" | "loupe";

/** Point prélevé, en coordonnées de l'image de travail. */
export type Pick = { color: Rgba; x: number; y: number };

const LOUPE_SIZE = 132;
const LOUPE_PIXELS = 11;

type Props = {
  image: DecodedImage;
  onPick: (pick: Pick) => void;
  /** Contenu superposé à l'image (marqueurs…), positionné en pourcentage de l'image. */
  overlay?: (context: { sampleSize: SampleSize }) => ReactNode;
};

/** Image avec deux outils de prélèvement : pipette simple, ou loupe + pipette. */
export function ImagePicker({ image, onPick, overlay }: Props) {
  const [mode, setMode] = useState<PickMode | null>("pipette");
  const [size, setSize] = useState<SampleSize>(1);
  const [hover, setHover] = useState<{ x: number; y: number; clientX: number; clientY: number } | null>(null);
  const display = useRef<HTMLCanvasElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const { pixels } = image;

  useEffect(() => {
    const el = display.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    el.width = pixels.width;
    el.height = pixels.height;
    ctx.drawImage(image.canvas, 0, 0);
  }, [image, pixels.width, pixels.height]);

  useEffect(() => {
    const ctx = loupe.current?.getContext("2d");
    if (!ctx || !hover || mode !== "loupe") return;
    const half = Math.floor(LOUPE_PIXELS / 2);
    const cell = LOUPE_SIZE / LOUPE_PIXELS;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);
    ctx.fillStyle = "#e4e4e7";
    ctx.fillRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);
    ctx.drawImage(
      image.canvas,
      hover.x - half,
      hover.y - half,
      LOUPE_PIXELS,
      LOUPE_PIXELS,
      0,
      0,
      LOUPE_SIZE,
      LOUPE_SIZE,
    );
    // Cadre de l'échantillon.
    const sampleHalf = Math.floor(size / 2);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect((half - sampleHalf) * cell, (half - sampleHalf) * cell, size * cell, size * cell);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 1;
    ctx.strokeRect(
      (half - sampleHalf) * cell - 1.5,
      (half - sampleHalf) * cell - 1.5,
      size * cell + 3,
      size * cell + 3,
    );
  }, [hover, mode, size, image]);

  const hoverColor = hover ? sampleAverage(pixels, hover.x, hover.y, size) : null;

  function locate(e: { clientX: number; clientY: number }) {
    const rect = display.current!.getBoundingClientRect();
    return displayToPixel(e.clientX, e.clientY, rect, pixels.width, pixels.height);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" pressed={mode === "pipette"} onClick={() => setMode(mode === "pipette" ? null : "pipette")}>
          Pipette
        </Button>
        <Button size="sm" pressed={mode === "loupe"} onClick={() => setMode(mode === "loupe" ? null : "loupe")}>
          Loupe + pipette
        </Button>
        <label className="ml-auto flex items-center gap-1 text-xs text-zinc-600">
          Échantillon
          <select
            value={size}
            onChange={(e) => setSize(Number(e.target.value) as SampleSize)}
            className="rounded border border-zinc-300 px-1 py-0.5"
          >
            {SAMPLE_SIZES.map((s) => (
              <option key={s} value={s}>
                {s === 1 ? "1 px" : `${s}×${s} moyenné`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        className={`relative ${mode ? "cursor-crosshair" : ""}`}
        onPointerMove={(e) => {
          if (!mode) return;
          setHover({ ...locate(e), clientX: e.clientX, clientY: e.clientY });
        }}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          if (!mode) return;
          const { x, y } = locate(e);
          onPick({ color: sampleAverage(pixels, x, y, size), x, y });
        }}
      >
        <canvas
          ref={display}
          role="img"
          aria-label={`Image ${image.naturalWidth}×${image.naturalHeight} px${mode ? ", clique pour prélever une couleur" : ""}`}
          className="block h-auto w-full rounded-md border border-zinc-200"
        />
        {overlay?.({ sampleSize: size })}
        {mode === "loupe" && hover && (
          <canvas
            ref={loupe}
            width={LOUPE_SIZE}
            height={LOUPE_SIZE}
            aria-hidden
            className="pointer-events-none fixed z-50 rounded-full border-2 border-white shadow-lg"
            style={{ left: hover.clientX + 16, top: hover.clientY - LOUPE_SIZE - 16 }}
          />
        )}
      </div>

      <p className="flex h-6 items-center gap-2 text-xs text-zinc-600" aria-live="polite">
        {mode && hoverColor ? (
          <>
            <ColorChip color={hoverColor} className="h-5 w-5 rounded border border-zinc-300" />
            <code className="font-mono">{formatHex(hoverColor)}</code>
            <span className="text-zinc-400">
              ({hover?.x}, {hover?.y})
            </span>
          </>
        ) : mode ? (
          "Survole l'image, puis clique pour ajouter la couleur à l'onglet."
        ) : (
          "Choisis Pipette ou Loupe + pipette pour prélever."
        )}
      </p>
    </div>
  );
}
