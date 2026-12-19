"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ColorChip } from "@/components/color-chip";
import { Button } from "@/components/ui/button";
import { formatHex, toCss } from "@/lib/color";
import { HARMONIES, harmonyPoints, type HarmonyKind } from "@/lib/harmonies";
import type { Rgba, Swatch } from "@/lib/model";
import { normalizeAngle } from "@/lib/ryb";
import {
  INTENSITY_TOLERANCE,
  pointToXY,
  rgbaToWheelPoint,
  valueGray,
  valueOf,
  wheelPointToRgba,
  wheelRgb,
  xyToPoint,
  type WheelPoint,
} from "@/lib/wheel";

const SIZE = 360;
const RADIUS = SIZE / 2;
const INITIAL_BASE: WheelPoint = { hue: 0, c: 0.9, l: 0.6 };

/** Couleur à prendre comme base (« Utiliser comme base »). `id` change à chaque demande. */
export type WheelSeed = { color: Rgba; id: number };

/** État partagé entre la roue et la palette : survol, couleur d'origine de la base, mode valeurs. */
export type WheelLink = {
  highlightedId: string | null;
  onHighlight: (swatchId: string | null) => void;
  baseSwatchId: string | null;
  onBaseSwatch: (swatchId: string | null) => void;
  valueMode: boolean;
};

type Props = {
  tabName: string;
  swatches: Swatch[];
  seed: WheelSeed | null;
  link: WheelLink;
  onAdd: (colors: Rgba[]) => void;
};

type Mark = { id: string; label: string; color: Rgba; point: WheelPoint };

/**
 * Roue de peintre RJB en valeur perçue : angle = teinte, rayon = valeur (blanc au centre par défaut),
 * l'intensité se règle au curseur. Le point 0 est la couleur de base : le déplacer recalcule toute
 * l'harmonie ; les autres points suivent la règle, puis restent réglables un par un.
 */
export function WheelTool({ tabName, swatches, seed, link, onAdd }: Props) {
  const [kind, setKind] = useState<HarmonyKind>("complementaire");
  const [points, setPoints] = useState<WheelPoint[]>(() =>
    harmonyPoints("complementaire", seed ? rgbaToWheelPoint(seed.color) : INITIAL_BASE),
  );
  const [selected, setSelected] = useState(0);
  const [darkCenter, setDarkCenter] = useState(false);
  const [seenSeed, setSeenSeed] = useState(seed?.id ?? null);
  // Nouvelle demande « Utiliser comme base » alors que la roue est déjà affichée.
  if (seed && seed.id !== seenSeed) {
    setSeenSeed(seed.id);
    setPoints(harmonyPoints(kind, rgbaToWheelPoint(seed.color)));
    setSelected(0);
  }
  const point = points[selected] ?? points[0];
  const colors = points.map((p) => wheelPointToRgba(p));
  const show = (c: Rgba) => (link.valueMode ? valueGray(valueOf(c)) : c);

  const marks: Mark[] = swatches.map((s) => ({
    id: s.id,
    label: s.name ?? formatHex(s.color),
    color: s.color,
    point: rgbaToWheelPoint(s.color),
  }));

  function setPoint(index: number, next: WheelPoint) {
    if (index === 0) link.onBaseSwatch(null);
    setPoints((current) => (index === 0 ? harmonyPoints(kind, next) : current.map((p, i) => (i === index ? next : p))));
  }

  function chooseKind(next: HarmonyKind) {
    setKind(next);
    setPoints((current) => harmonyPoints(next, current[0]));
    setSelected(0);
  }

  function startFromMark(mark: Mark) {
    setPoints(harmonyPoints(kind, mark.point));
    setSelected(0);
    link.onBaseSwatch(mark.id);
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
        marks={marks}
        selected={selected}
        intensity={point.c}
        darkCenter={darkCenter}
        link={link}
        onSelect={setSelected}
        onMove={setPoint}
        onMark={startFromMark}
      />

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-600">
        <Legend shape="base">Couleur de base</Legend>
        <Legend shape="harmony">Harmonie</Legend>
        {marks.length > 0 && <Legend shape="mark">Couleurs de l&apos;onglet (clic = base)</Legend>}
        <Button size="sm" variant="ghost" onClick={() => setDarkCenter(!darkCenter)}>
          {darkCenter ? "Blanc au centre" : "Noir au centre"}
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <Slider
          label="Valeur"
          hint="0 = noir, 100 = blanc"
          value={point.l}
          onChange={(l) => setPoint(selected, { ...point, l })}
        />
        <Slider
          label="Intensité"
          hint="part de la couleur la plus vive possible à cette valeur"
          value={point.c}
          onChange={(c) => setPoint(selected, { ...point, c })}
        />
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
              <ColorChip color={show(color)} className="h-10 w-full" />
              <span className="flex justify-between px-1 py-0.5 font-mono text-[10px]">
                <span>{formatHex(color).slice(0, 7)}</span>
                <span className="text-zinc-500">V {Math.round(valueOf(color) * 100)}</span>
              </span>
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

function Legend({ shape, children }: { shape: "base" | "harmony" | "mark"; children: ReactNode }) {
  const style = {
    base: "h-3.5 w-3.5 border-2 border-zinc-900 bg-zinc-300",
    harmony: "h-2.5 w-2.5 border-2 border-white bg-zinc-400 shadow-[0_0_0_1px_#a1a1aa]",
    mark: "h-2.5 w-2.5 border-[2.5px] border-zinc-900 bg-white ring-2 ring-zinc-200",
  }[shape];
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={`inline-block rounded-full ${style}`} />
      {children}
    </span>
  );
}

type WheelProps = {
  points: WheelPoint[];
  marks: Mark[];
  selected: number;
  intensity: number;
  darkCenter: boolean;
  link: WheelLink;
  onSelect: (index: number) => void;
  onMove: (index: number, point: WheelPoint) => void;
  onMark: (mark: Mark) => void;
};

function Wheel({ points, marks, selected, intensity, darkCenter, link, onSelect, onMove, onMark }: WheelProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const xy = (p: Pick<WheelPoint, "hue" | "l">) => pointToXY(p, RADIUS, darkCenter);

  useEffect(() => {
    const el = canvas.current;
    if (el) drawWheel(el, intensity, darkCenter, link.valueMode);
  }, [intensity, darkCenter, link.valueMode]);

  function positionFromEvent(e: PointerEvent): Pick<WheelPoint, "hue" | "l"> {
    const rect = area.current!.getBoundingClientRect();
    return xyToPoint(e.clientX - rect.left - RADIUS, e.clientY - rect.top - RADIUS, RADIUS, darkCenter);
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
    // Haut = vers le blanc quand le blanc est au centre, vers le noir sinon : on suit le rayon.
    const towardEdge = darkCenter ? 0.05 : -0.05;
    const moves: Record<string, WheelPoint> = {
      ArrowRight: { ...p, hue: normalizeAngle(p.hue + step) },
      ArrowLeft: { ...p, hue: normalizeAngle(p.hue - step) },
      ArrowUp: { ...p, l: Math.min(1, Math.max(0, p.l - towardEdge)) },
      ArrowDown: { ...p, l: Math.min(1, Math.max(0, p.l + towardEdge)) },
    };
    const next = moves[e.key];
    if (!next) return;
    e.preventDefault();
    onMove(index, next);
  }

  const base = xy(points[0]);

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
          const b = xy(p);
          return (
            <line
              key={i}
              x1={RADIUS + base.x}
              y1={RADIUS + base.y}
              x2={RADIUS + b.x}
              y2={RADIUS + b.y}
              stroke={link.valueMode ? "#e11d48" : "white"}
              strokeOpacity={0.8}
              strokeWidth={1.5}
            />
          );
        })}
      </svg>
      {marks.map((mark) => {
        const { x, y } = xy(mark.point);
        const highlighted = link.highlightedId === mark.id;
        // L'intensité n'est pas dans la position : on atténue les couleurs loin du curseur.
        const faded = Math.abs(mark.point.c - intensity) > INTENSITY_TOLERANCE && !highlighted;
        const size = highlighted ? 20 : 14;
        return (
          <button
            key={mark.id}
            type="button"
            aria-label={`Couleur de l'onglet ${mark.label}, valeur ${Math.round(mark.point.l * 100)} % : en faire la couleur de base`}
            title={`${mark.label} — valeur ${Math.round(mark.point.l * 100)} %, intensité ${Math.round(mark.point.c * 100)} %`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onMark(mark)}
            onMouseEnter={() => link.onHighlight(mark.id)}
            onMouseLeave={() => link.onHighlight(null)}
            onFocus={() => link.onHighlight(mark.id)}
            onBlur={() => link.onHighlight(null)}
            className={`absolute z-10 rounded-full border-[2.5px] border-zinc-900 ring-2 ring-white transition-[width,height,opacity] ${
              faded ? "opacity-40" : ""
            }`}
            style={{
              width: size,
              height: size,
              left: RADIUS + x - size / 2,
              top: RADIUS + y - size / 2,
              background: toCss({ ...(link.valueMode ? valueGray(mark.point.l) : mark.color), a: 1 }),
            }}
          />
        );
      })}
      {points.map((p, i) => {
        const { x, y } = xy(p);
        const size = i === 0 ? 24 : 16;
        const color = wheelPointToRgba(p);
        return (
          <button
            key={i}
            type="button"
            data-point={i}
            aria-label={`${i === 0 ? "Couleur de base" : `Couleur ${i + 1}`} : teinte ${Math.round(p.hue)}°, valeur ${Math.round(p.l * 100)} %. Flèches pour régler.`}
            onKeyDown={(e) => onKeyDown(i, e)}
            onFocus={() => onSelect(i)}
            className={`absolute z-20 rounded-full border-2 shadow ${
              i === 0 ? "border-zinc-900" : i === selected ? "border-zinc-900" : "border-white"
            } ${i === selected ? "ring-2 ring-white" : ""}`}
            style={{
              width: size,
              height: size,
              left: RADIUS + x - size / 2,
              top: RADIUS + y - size / 2,
              background: toCss(link.valueMode ? valueGray(p.l) : color),
            }}
          />
        );
      })}
    </div>
  );
}

function drawWheel(canvas: HTMLCanvasElement, intensity: number, darkCenter: boolean, valueMode: boolean) {
  const ratio = window.devicePixelRatio || 1;
  const px = Math.round(SIZE * ratio);
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const image = ctx.createImageData(px, px);
  const r = px / 2;
  const out: [number, number, number] = [0, 0, 0];
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const dist = Math.hypot(dx, dy);
      if (dist > r) continue;
      const { hue, l } = xyToPoint(dx, dy, r, darkCenter);
      if (valueMode) {
        const gray = valueGray(l).r;
        out[0] = out[1] = out[2] = gray;
      } else {
        wheelRgb(hue, intensity, l, out);
      }
      const o = (y * px + x) * 4;
      image.data[o] = out[0];
      image.data[o + 1] = out[1];
      image.data[o + 2] = out[2];
      // Bord légèrement adouci.
      image.data[o + 3] = Math.round(Math.min(1, r - dist) * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
}

function Slider({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-center gap-3 text-sm" title={hint}>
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
