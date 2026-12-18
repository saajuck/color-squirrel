"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ColorChip } from "@/components/color-chip";
import { Button } from "@/components/ui/button";
import { formatHex, toCss } from "@/lib/color";
import { HARMONIES, harmonyPoints, type HarmonyKind } from "@/lib/harmonies";
import type { Rgba, Swatch } from "@/lib/model";
import {
  hslToRgb255,
  isVisibleAtLightness,
  rgbaToWheelPoint,
  normalizeAngle,
  pointToXY,
  rybToRgbHue,
  wheelPointToRgba,
  xyToPoint,
  type WheelPoint,
} from "@/lib/ryb";

const SIZE = 360;
const RADIUS = SIZE / 2;
const INITIAL_BASE: WheelPoint = { hue: 0, s: 0.85, l: 0.5 };

/** Couleur à prendre comme base (« Partir de cette couleur »). `id` change à chaque demande. */
export type WheelSeed = { color: Rgba; id: number };

type Props = {
  tabName: string;
  /** Couleurs de l'onglet, montrées sur la roue quand leur luminosité correspond. */
  swatches: Swatch[];
  seed: WheelSeed | null;
  onAdd: (colors: Rgba[]) => void;
};

type Mark = { id: string; label: string; color: Rgba; point: WheelPoint };

/**
 * Roue de peintre RJB. Le point 0 est la couleur de base : le déplacer recalcule toute l'harmonie.
 * Les autres points suivent la règle, puis restent réglables un par un.
 */
export function WheelTool({ tabName, swatches, seed, onAdd }: Props) {
  const [kind, setKind] = useState<HarmonyKind>("complementaire");
  const [points, setPoints] = useState<WheelPoint[]>(() =>
    harmonyPoints("complementaire", seed ? rgbaToWheelPoint(seed.color) : INITIAL_BASE),
  );
  const [selected, setSelected] = useState(0);
  const [seenSeed, setSeenSeed] = useState(seed?.id ?? null);
  // Nouvelle demande « Partir de cette couleur » alors que la roue est déjà affichée.
  if (seed && seed.id !== seenSeed) {
    setSeenSeed(seed.id);
    setPoints(harmonyPoints(kind, rgbaToWheelPoint(seed.color)));
    setSelected(0);
  }
  const point = points[selected] ?? points[0];
  const colors = points.map((p) => wheelPointToRgba(p));

  const marks: Mark[] = swatches.map((s) => ({
    id: s.id,
    label: s.name ?? formatHex(s.color),
    color: s.color,
    point: rgbaToWheelPoint(s.color),
  }));
  const visibleMarks = marks.filter((m) => isVisibleAtLightness(m.point, point.l));
  const hiddenCount = marks.length - visibleMarks.length;

  function startFrom(color: Rgba) {
    setPoints(harmonyPoints(kind, rgbaToWheelPoint(color)));
    setSelected(0);
  }

  function setPoint(index: number, next: WheelPoint) {
    setPoints((current) => (index === 0 ? harmonyPoints(kind, next) : current.map((p, i) => (i === index ? next : p))));
  }

  function chooseKind(next: HarmonyKind) {
    setKind(next);
    setPoints((current) => harmonyPoints(next, current[0]));
    setSelected(0);
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-label="Harmonie" className="flex flex-wrap gap-1">
        {HARMONIES.map((h) => (
          <button
            key={h.kind}
            type="button"
            role="radio"
            aria-checked={kind === h.kind}
            onClick={() => chooseKind(h.kind)}
            className={`rounded-full border px-2.5 py-1 text-xs ${
              kind === h.kind ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 hover:bg-zinc-100"
            }`}
          >
            {h.label}
          </button>
        ))}
      </div>

      <Wheel
        points={points}
        marks={visibleMarks}
        selected={selected}
        lightness={point.l}
        onSelect={setSelected}
        onMove={setPoint}
        onMark={(mark) => startFrom(mark.color)}
      />
      {marks.length > 0 && (
        <p className="-mt-2 text-center text-xs text-zinc-500">
          Points cerclés de noir : couleurs de l&apos;onglet (clic = couleur de base).
          {hiddenCount > 0 &&
            ` ${hiddenCount} masquée${hiddenCount > 1 ? "s" : ""} : luminosité trop éloignée de ${Math.round(point.l * 100)} %.`}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <Slider label="Saturation" value={point.s} onChange={(s) => setPoint(selected, { ...point, s })} />
        <Slider label="Luminosité" value={point.l} onChange={(l) => setPoint(selected, { ...point, l })} />
      </div>

      <ul aria-label="Couleurs de l'harmonie" className="flex gap-2">
        {colors.map((color, i) => (
          <li key={i} className="flex-1">
            <button
              type="button"
              aria-pressed={i === selected}
              aria-label={`${i === 0 ? "Couleur de base" : `Couleur ${i + 1}`} ${formatHex(color)}`}
              onClick={() => setSelected(i)}
              className={`flex w-full flex-col overflow-hidden rounded-md border text-left ${
                i === selected ? "border-zinc-900 ring-1 ring-zinc-900" : "border-zinc-200"
              }`}
            >
              <ColorChip color={color} className="h-10 w-full" />
              <code className="px-1 py-0.5 font-mono text-[10px]">{formatHex(color).slice(0, 7)}</code>
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => onAdd([colors[selected]])}>
          Ajouter la couleur sélectionnée
        </Button>
        <Button size="sm" variant="primary" onClick={() => onAdd(colors)}>
          Ajouter l&apos;harmonie à « {tabName} »
        </Button>
      </div>
    </div>
  );
}

type WheelProps = {
  points: WheelPoint[];
  marks: Mark[];
  onMark: (mark: Mark) => void;
  selected: number;
  lightness: number;
  onSelect: (index: number) => void;
  onMove: (index: number, point: WheelPoint) => void;
};

function Wheel({ points, marks, onMark, selected, lightness, onSelect, onMove }: WheelProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);

  useEffect(() => {
    const el = canvas.current;
    if (el) drawWheel(el, lightness);
  }, [lightness]);

  function positionFromEvent(e: PointerEvent): Pick<WheelPoint, "hue" | "s"> {
    const rect = area.current!.getBoundingClientRect();
    return xyToPoint(e.clientX - rect.left - RADIUS, e.clientY - rect.top - RADIUS, RADIUS);
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    const handle = (e.target as HTMLElement).closest<HTMLElement>("[data-point]");
    const index = handle ? Number(handle.dataset.point) : selected;
    dragging.current = index;
    onSelect(index);
    e.currentTarget.setPointerCapture(e.pointerId);
    onMove(index, { ...points[index], ...positionFromEvent(e) });
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const index = dragging.current;
    if (index === null) return;
    onMove(index, { ...points[index], ...positionFromEvent(e) });
  }

  function onKeyDown(index: number, e: KeyboardEvent) {
    const p = points[index];
    const step = e.shiftKey ? 15 : 5;
    const moves: Record<string, WheelPoint> = {
      ArrowRight: { ...p, hue: normalizeAngle(p.hue + step) },
      ArrowLeft: { ...p, hue: normalizeAngle(p.hue - step) },
      ArrowUp: { ...p, s: Math.min(1, p.s + 0.05) },
      ArrowDown: { ...p, s: Math.max(0, p.s - 0.05) },
    };
    const next = moves[e.key];
    if (!next) return;
    e.preventDefault();
    onMove(index, next);
  }

  return (
    <div
      ref={area}
      className="relative mx-auto touch-none select-none"
      style={{ width: SIZE, height: SIZE }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (dragging.current = null)}
      onPointerCancel={() => (dragging.current = null)}
    >
      <canvas
        ref={canvas}
        aria-hidden
        className="absolute inset-0 rounded-full"
        style={{ width: SIZE, height: SIZE }}
      />
      <svg aria-hidden className="pointer-events-none absolute inset-0" width={SIZE} height={SIZE}>
        {points.slice(1).map((p, i) => {
          const a = pointToXY(points[0], RADIUS);
          const b = pointToXY(p, RADIUS);
          return (
            <line
              key={i}
              x1={RADIUS + a.x}
              y1={RADIUS + a.y}
              x2={RADIUS + b.x}
              y2={RADIUS + b.y}
              stroke="white"
              strokeOpacity={0.8}
              strokeWidth={1.5}
            />
          );
        })}
      </svg>
      {marks.map((mark) => {
        const { x, y } = pointToXY(mark.point, RADIUS);
        return (
          <button
            key={mark.id}
            type="button"
            aria-label={`Couleur de l'onglet ${mark.label} : en faire la couleur de base`}
            title={mark.label}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onMark(mark)}
            className="absolute h-3.5 w-3.5 rounded-full border-[2.5px] border-zinc-900 ring-2 ring-white"
            style={{ left: RADIUS + x - 7, top: RADIUS + y - 7, background: toCss({ ...mark.color, a: 1 }) }}
          />
        );
      })}
      {points.map((p, i) => {
        const { x, y } = pointToXY(p, RADIUS);
        const size = i === 0 ? 22 : 16;
        return (
          <button
            key={i}
            type="button"
            data-point={i}
            aria-label={`${i === 0 ? "Couleur de base" : `Couleur ${i + 1}`} : teinte ${Math.round(p.hue)}°, saturation ${Math.round(p.s * 100)} %. Flèches pour régler.`}
            onKeyDown={(e) => onKeyDown(i, e)}
            onFocus={() => onSelect(i)}
            className={`absolute rounded-full border-2 shadow ${i === selected ? "border-zinc-900" : "border-white"}`}
            style={{
              width: size,
              height: size,
              left: RADIUS + x - size / 2,
              top: RADIUS + y - size / 2,
              background: toCss(wheelPointToRgba(p)),
            }}
          />
        );
      })}
    </div>
  );
}

function drawWheel(canvas: HTMLCanvasElement, lightness: number) {
  const ratio = window.devicePixelRatio || 1;
  const px = Math.round(SIZE * ratio);
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const image = ctx.createImageData(px, px);
  const r = px / 2;
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const dist = Math.hypot(dx, dy);
      if (dist > r) continue;
      const { hue, s } = xyToPoint(dx, dy, r);
      const [cr, cg, cb] = hslToRgb255(rybToRgbHue(hue), s, lightness);
      const o = (y * px + x) * 4;
      image.data[o] = cr;
      image.data[o + 1] = cg;
      image.data[o + 2] = cb;
      // Bord légèrement adouci.
      image.data[o + 3] = Math.round(Math.min(1, r - dist) * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="flex items-center gap-3 text-sm">
      <span className="w-24 text-zinc-600">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="flex-1"
      />
      <span className="w-10 text-right font-mono text-xs">{Math.round(value * 100)} %</span>
    </label>
  );
}
