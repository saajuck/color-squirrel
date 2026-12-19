"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ColorChip } from "@/components/color-chip";
import { Button } from "@/components/ui/button";
import { formatHex } from "@/lib/color";
import type { DecodedImage } from "@/lib/image-decode";
import type { Rgba } from "@/lib/model";
import {
  displayToPixel,
  SAMPLE_SIZES,
  sampleAverage,
  type SampleSize,
} from "@/lib/pixels";
import type { NeutralPoint } from "@/lib/white-balance";
import { valueOf } from "@/lib/wheel";
import { moveZone, resizeZone, zoneFromDrag, type Zone } from "@/lib/zone";

export type PickMode = "pipette" | "loupe" | "zone-rond" | "zone-carre" | "neutre" | "element";

/** Point prélevé, en coordonnées de l'image de travail. */
export type Pick = { color: Rgba; x: number; y: number };

const LOUPE_SIZE = 132;
const LOUPE_PIXELS = 11;

type Props = {
  image: DecodedImage;
  onPick: (pick: Pick) => void;
  /** Zone d'analyse (rond ou carré) ; null = toute l'image. */
  zone: Zone | null;
  onZoneChange: (zone: Zone | null) => void;
  /** Point neutre de la balance des blancs, affiché sur l'image, et son placement par clic (#38). */
  neutral: NeutralPoint | null;
  onNeutral: (point: NeutralPoint) => void;
  /** Clic en mode « Élément » : point relatif (0–1) de l'élément peint à isoler (#36). */
  onElement: (point: { x: number; y: number }) => void;
  /**
   * Image montrée (photo et loupe), par exemple en gris de valeur (#45). Les prélèvements lisent
   * toujours `image` : c'est un filtre d'affichage.
   */
  view?: DecodedImage;
  /** Contenu superposé à l'image (marqueurs…), positionné en pourcentage de l'image. */
  overlay?: (context: { sampleSize: SampleSize }) => ReactNode;
};

/** Image avec deux outils de prélèvement : pipette simple, ou loupe + pipette. */
export function ImagePicker({
  image,
  onPick,
  zone,
  onZoneChange,
  neutral,
  onNeutral,
  onElement,
  view = image,
  overlay,
}: Props) {
  const [mode, setMode] = useState<PickMode | null>("pipette");
  const [size, setSize] = useState<SampleSize>(1);
  const [hover, setHover] = useState<{
    x: number;
    y: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const display = useRef<HTMLCanvasElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const { pixels } = image;
  const aspect = pixels.width / pixels.height;
  const drawingFrom = useRef<{ x: number; y: number } | null>(null);
  const picking = mode === "pipette" || mode === "loupe";
  // Le point neutre et l'élément se désignent comme on prélève : même survol, même couleur affichée.
  const sampling = picking || mode === "neutre" || mode === "element";

  useEffect(() => {
    const el = display.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    el.width = pixels.width;
    el.height = pixels.height;
    ctx.drawImage(view.canvas, 0, 0);
  }, [view, pixels.width, pixels.height]);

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
      view.canvas,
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
    ctx.strokeRect(
      (half - sampleHalf) * cell,
      (half - sampleHalf) * cell,
      size * cell,
      size * cell,
    );
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 1;
    ctx.strokeRect(
      (half - sampleHalf) * cell - 1.5,
      (half - sampleHalf) * cell - 1.5,
      size * cell + 3,
      size * cell + 3,
    );
  }, [hover, mode, size, view]);

  const hoverColor = hover
    ? sampleAverage(pixels, hover.x, hover.y, size)
    : null;

  function locate(e: { clientX: number; clientY: number }) {
    const rect = display.current!.getBoundingClientRect();
    return displayToPixel(
      e.clientX,
      e.clientY,
      rect,
      pixels.width,
      pixels.height,
    );
  }

  /** Position relative (0–1) dans l'image, sans borner : sert au tracé et au déplacement des zones. */
  function relative(e: { clientX: number; clientY: number }) {
    const rect = display.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  }

  const zoneMode =
    mode === "zone-rond" ? "rond" : mode === "zone-carre" ? "carre" : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          pressed={mode === "pipette"}
          onClick={() => setMode(mode === "pipette" ? null : "pipette")}
        >
          Pipette
        </Button>
        <Button
          size="sm"
          pressed={mode === "loupe"}
          onClick={() => setMode(mode === "loupe" ? null : "loupe")}
        >
          Loupe + pipette
        </Button>
        <span aria-hidden className="mx-1 h-5 w-px bg-zinc-200" />
        <Button
          size="sm"
          pressed={mode === "zone-rond"}
          aria-label="Tracer une zone ronde"
          title="Tracer une zone ronde à analyser"
          onClick={() => setMode(mode === "zone-rond" ? null : "zone-rond")}
        >
          ◯
        </Button>
        <Button
          size="sm"
          pressed={mode === "zone-carre"}
          aria-label="Tracer une zone carrée"
          title="Tracer une zone carrée à analyser"
          onClick={() => setMode(mode === "zone-carre" ? null : "zone-carre")}
        >
          ▢
        </Button>
        {zone && (
          <Button size="sm" variant="ghost" onClick={() => onZoneChange(null)}>
            Toute l&apos;image
          </Button>
        )}
        <Button
          size="sm"
          pressed={mode === "element"}
          title="Cliquer sur un élément peint pour l'isoler avec toute sa rampe"
          onClick={() => setMode(mode === "element" ? null : "element")}
        >
          Élément
        </Button>
        <span aria-hidden className="mx-1 h-5 w-px bg-zinc-200" />
        <Button
          size="sm"
          pressed={mode === "neutre"}
          title="Cliquer sur un gris ou un blanc de référence pour corriger la balance des blancs"
          onClick={() => setMode(mode === "neutre" ? null : "neutre")}
        >
          Point neutre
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
        className={`relative touch-none ${mode ? "cursor-crosshair" : ""}`}
        onPointerDown={(e) => {
          if (!zoneMode) return;
          drawingFrom.current = relative(e);
          e.currentTarget.setPointerCapture(e.pointerId);
          onZoneChange(
            zoneFromDrag(
              zoneMode,
              drawingFrom.current,
              drawingFrom.current,
              aspect,
            ),
          );
        }}
        onPointerMove={(e) => {
          if (zoneMode && drawingFrom.current) {
            onZoneChange(
              zoneFromDrag(zoneMode, drawingFrom.current, relative(e), aspect),
            );
            return;
          }
          if (!sampling) return;
          setHover({ ...locate(e), clientX: e.clientX, clientY: e.clientY });
        }}
        onPointerUp={() => {
          if (!drawingFrom.current) return;
          drawingFrom.current = null;
          // Zone tracée : on repasse en manipulation (déplacer, redimensionner).
          setMode(null);
        }}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          if (!sampling) return;
          const { x, y } = locate(e);
          const point = { x: (x + 0.5) / pixels.width, y: (y + 0.5) / pixels.height };
          if (mode === "neutre") {
            onNeutral(point);
            setMode("pipette");
            return;
          }
          if (mode === "element") {
            onElement(point);
            return;
          }
          onPick({ color: sampleAverage(pixels, x, y, size), x, y });
        }}
      >
        <canvas
          ref={display}
          role="img"
          aria-label={`Image ${image.naturalWidth}×${image.naturalHeight} px${mode ? ", clique pour prélever une couleur" : ""}`}
          className="block h-auto w-full rounded-md border border-zinc-200"
        />
        {zone && (
          <ZoneOverlay
            zone={zone}
            interactive={!sampling && !zoneMode}
            onChange={onZoneChange}
            toRelative={relative}
            aspect={aspect}
          />
        )}
        {overlay?.({ sampleSize: size })}
        {neutral && (
          <span
            aria-label="Point neutre"
            title="Point neutre de la balance des blancs"
            className="pointer-events-none absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-zinc-900/80 text-[10px] font-bold text-white shadow"
            style={{ left: `${neutral.x * 100}%`, top: `${neutral.y * 100}%` }}
          >
            N
          </span>
        )}
        {mode === "loupe" && hover && (
          <canvas
            ref={loupe}
            width={LOUPE_SIZE}
            height={LOUPE_SIZE}
            aria-hidden
            className="pointer-events-none fixed z-50 rounded-full border-2 border-white shadow-lg"
            style={{
              left: hover.clientX + 16,
              top: hover.clientY - LOUPE_SIZE - 16,
            }}
          />
        )}
      </div>

      <p
        className="flex h-6 items-center gap-2 text-xs text-zinc-600"
        aria-live="polite"
      >
        {sampling && hoverColor ? (
          <>
            <ColorChip
              color={hoverColor}
              className="h-5 w-5 rounded border border-zinc-300"
            />
            <code className="font-mono">{formatHex(hoverColor)}</code>
            <span className="text-zinc-500">valeur {Math.round(valueOf(hoverColor) * 100)} %</span>
            <span className="text-zinc-400">
              ({hover?.x}, {hover?.y})
            </span>
          </>
        ) : mode === "element" ? (
          "Clique sur un élément peint : il est isolé avec toute sa rampe, de l'ombre à la lumière."
        ) : mode === "neutre" ? (
          "Clique sur un gris ou un blanc de référence (charte grise, feuille blanche) pour corriger la balance des blancs."
        ) : zoneMode ? (
          "Trace la zone à analyser en faisant glisser sur l'image."
        ) : mode ? (
          "Survole l'image, puis clique pour ajouter la couleur à l'onglet."
        ) : zone ? (
          "Fais glisser la zone pour la déplacer, son coin pour la redimensionner."
        ) : (
          "Choisis Pipette ou Loupe + pipette pour prélever, ou trace une zone à analyser."
        )}
      </p>
    </div>
  );
}

type ZoneOverlayProps = {
  zone: Zone;
  interactive: boolean;
  aspect: number;
  onChange: (zone: Zone) => void;
  toRelative: (e: { clientX: number; clientY: number }) => {
    x: number;
    y: number;
  };
};

/** Zone d'analyse affichée sur l'image : l'extérieur est assombri, la zone se déplace et se redimensionne. */
function ZoneOverlay({
  zone,
  interactive,
  aspect,
  onChange,
  toRelative,
}: ZoneOverlayProps) {
  const gesture = useRef<{
    kind: "move" | "resize";
    start: { x: number; y: number };
    zone: Zone;
  } | null>(null);

  function begin(kind: "move" | "resize", e: ReactPointerEvent<HTMLElement>) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { kind, start: toRelative(e), zone };
  }

  function follow(e: ReactPointerEvent<HTMLElement>) {
    const g = gesture.current;
    if (!g) return;
    e.stopPropagation();
    const p = toRelative(e);
    onChange(
      g.kind === "move"
        ? moveZone(g.zone, p.x - g.start.x, p.y - g.start.y, aspect)
        : resizeZone(g.zone, p, aspect),
    );
  }

  const end = (e: ReactPointerEvent<HTMLElement>) => {
    e.stopPropagation();
    gesture.current = null;
  };

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {/* L'assombrissement de l'extérieur est rogné à l'image ; la poignée, elle, peut déborder. */}
      <div className="absolute inset-0 overflow-hidden rounded-md">
        <div
          className={`absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.7),0_0_0_9999px_rgba(0,0,0,0.35)] ${
            zone.shape === "rond" ? "rounded-full" : ""
          } ${interactive ? "pointer-events-auto cursor-move" : ""}`}
          style={{
            left: `${zone.x * 100}%`,
            top: `${zone.y * 100}%`,
            width: `${zone.w * 100}%`,
            height: `${zone.h * 100}%`,
          }}
          onPointerDown={(e) => begin("move", e)}
          onPointerMove={follow}
          onPointerUp={end}
          onPointerCancel={end}
        />
      </div>
      {interactive && (
        <span
          className="pointer-events-auto absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize rounded-sm border-2 border-white bg-zinc-900"
          style={{
            left: `${(zone.x + zone.w) * 100}%`,
            top: `${(zone.y + zone.h) * 100}%`,
          }}
          onPointerDown={(e) => begin("resize", e)}
          onPointerMove={follow}
          onPointerUp={end}
          onPointerCancel={end}
        />
      )}
    </div>
  );
}
