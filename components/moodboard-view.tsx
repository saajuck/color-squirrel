"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { ColorChip } from "@/components/color-chip";
import { ImageInput } from "@/components/image-input";
import { ImageThumbnail } from "@/components/image-thumbnail";
import { Button } from "@/components/ui/button";
import { useAddImage } from "@/hooks/use-add-image";
import { formatHex } from "@/lib/color";
import { decodeImage, forgetDecodedImage } from "@/lib/image-decode";
import { isImageUsed } from "@/lib/image-ops";
import type { MoodboardItem, Project, Rgba, Tab } from "@/lib/model";
import {
  addImageItem,
  addPaletteItem,
  BOARD_SIZE,
  MIN_ITEM_SIZE,
  removeItem,
  restackItem,
  setItemFrame,
} from "@/lib/moodboard-ops";
import { sampleAverage } from "@/lib/pixels";
import { store } from "@/lib/store";
import { valueGray, valueOf } from "@/lib/wheel";
import { addSwatches } from "@/lib/swatch-ops";

type Update = (op: (project: Project) => Project) => void;
type Frame = Pick<MoodboardItem, "x" | "y" | "w" | "h">;

type Props = {
  project: Project;
  update: Update;
  /** Noir & blanc : images et palettes en gris de valeur (#45), état partagé avec les onglets. */
  valueMode: boolean;
  onValueMode: (on: boolean) => void;
};

export function MoodboardView({ project, update, valueMode, onValueMode }: Props) {
  const { addImage, addImageFromUrl, error, busy } = useAddImage(project.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pipette, setPipette] = useState(false);
  const [targetId, setTargetId] = useState(project.tabs[0].id);
  const target = project.tabs.find((t) => t.id === targetId) ?? project.tabs[0];
  const [picked, setPicked] = useState<Rgba | null>(null);

  async function placeImage(pending: Promise<string | null>) {
    const id = await pending;
    if (!id) return;
    const stored = await store.getImage(id);
    if (!stored) return;
    let itemId = "";
    update((p) => {
      const r = addImageItem(p, id, stored);
      itemId = r.itemId;
      return r.project;
    });
    setSelectedId(itemId);
  }

  async function remove(item: MoodboardItem) {
    const next = removeItem(project, item.id);
    update(() => next);
    setSelectedId(null);
    if (item.kind === "image" && !isImageUsed(next, item.imageId)) {
      forgetDecodedImage(item.imageId);
      await store.deleteImage(item.imageId);
    }
  }

  async function pickFrom(imageId: string, relX: number, relY: number) {
    const stored = await store.getImage(imageId);
    if (!stored) return;
    const { pixels } = await decodeImage(imageId, stored.blob);
    const x = Math.min(pixels.width - 1, Math.floor(relX * pixels.width));
    const y = Math.min(pixels.height - 1, Math.floor(relY * pixels.height));
    const color = sampleAverage(pixels, x, y, 1);
    setPicked(color);
    update((p) => addSwatches(p, target.id, [color]));
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <section aria-labelledby="mb-palettes" className="flex flex-col gap-2">
          <h2 id="mb-palettes" className="text-sm font-semibold">
            Poser une palette
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {project.tabs.map((tab) => (
              <Button
                key={tab.id}
                size="sm"
                onClick={() => {
                  let itemId: string | null = null;
                  update((p) => {
                    const r = addPaletteItem(p, tab.id);
                    itemId = r.itemId;
                    return r.project;
                  });
                  setSelectedId(itemId);
                }}
              >
                + {tab.name}
              </Button>
            ))}
          </div>
        </section>

        <section aria-labelledby="mb-images" className="flex flex-col gap-2">
          <h2 id="mb-images" className="text-sm font-semibold">
            Ajouter une image
          </h2>
          <ImageInput
            onImage={(blob, origin) => void placeImage(addImage(blob, origin))}
            onUrl={(url) => void placeImage(addImageFromUrl(url))}
            busy={busy}
          />
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
        </section>

        <section aria-labelledby="mb-pipette" className="flex flex-col gap-2">
          <h2 id="mb-pipette" className="text-sm font-semibold">
            Pipette sur les images
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" pressed={pipette} onClick={() => setPipette(!pipette)}>
              Pipette
            </Button>
            <label className="flex items-center gap-1 text-xs text-zinc-600">
              vers
              <select
                value={target.id}
                onChange={(e) => setTargetId(e.target.value)}
                className="rounded border border-zinc-300 px-1 py-0.5"
              >
                {project.tabs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="flex items-center gap-2 text-xs text-zinc-500" aria-live="polite">
            {picked ? (
              <>
                <ColorChip color={picked} className="h-4 w-4 rounded border border-zinc-300" />
                {formatHex(picked)} ajoutée à « {target.name} »
              </>
            ) : pipette ? (
              "Clique sur une image du moodboard pour prélever une couleur."
            ) : (
              "Active la pipette pour prélever dans les images posées."
            )}
          </p>
        </section>
      </div>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          pressed={valueMode}
          title="Voir en valeurs : images et palettes en niveaux de gris de valeur, comme une photo en noir et blanc"
          onClick={() => onValueMode(!valueMode)}
        >
          Noir &amp; blanc
        </Button>
        {valueMode && (
          <span className="text-xs text-zinc-500">
            Gris de valeur : la pipette prélève toujours les vraies couleurs.
          </span>
        )}
      </div>

      <div className="overflow-auto rounded-lg border border-zinc-200 bg-zinc-50" style={{ maxHeight: "75vh" }}>
        <div
          role="application"
          aria-label="Moodboard"
          aria-roledescription="moodboard"
          className="relative"
          style={{
            width: BOARD_SIZE.width,
            height: BOARD_SIZE.height,
            backgroundImage: "radial-gradient(#d4d4d8 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setSelectedId(null);
          }}
        >
          {project.moodboard.items.length === 0 && (
            <p className="absolute top-10 left-10 text-sm text-zinc-500">
              Le moodboard est vide : pose une palette ou ajoute une image.
            </p>
          )}
          {project.moodboard.items.map((item) => (
            <BoardItem
              key={item.id}
              item={item}
              tab={item.kind === "palette" ? project.tabs.find((t) => t.id === item.tabId) : undefined}
              selected={item.id === selectedId}
              pipette={pipette}
              valueMode={valueMode}
              onSelect={() => setSelectedId(item.id)}
              onFrame={(frame) => update((p) => setItemFrame(p, item.id, frame))}
              onRestack={(to) => update((p) => restackItem(p, item.id, to))}
              onRemove={() => void remove(item)}
              onPick={(relX, relY) => item.kind === "image" && void pickFrom(item.imageId, relX, relY)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

type ItemProps = {
  item: MoodboardItem;
  tab?: Tab;
  selected: boolean;
  pipette: boolean;
  valueMode: boolean;
  onSelect: () => void;
  onFrame: (frame: Partial<Frame>) => void;
  onRestack: (to: "front" | "back") => void;
  onRemove: () => void;
  onPick: (relX: number, relY: number) => void;
};

function BoardItem({
  item,
  tab,
  selected,
  pipette,
  valueMode,
  onSelect,
  onFrame,
  onRestack,
  onRemove,
  onPick,
}: ItemProps) {
  const [live, setLive] = useState<Frame | null>(null);
  const [gesture, setGesture] = useState<{
    kind: "move" | "resize";
    startX: number;
    startY: number;
    frame: Frame;
  } | null>(null);
  const frame = live ?? item;
  const picking = pipette && item.kind === "image";
  const label = item.kind === "palette" ? `Palette ${tab?.name ?? ""}` : "Image";

  function begin(kind: "move" | "resize", e: PointerEvent<HTMLElement>) {
    e.stopPropagation();
    onSelect();
    e.currentTarget.setPointerCapture(e.pointerId);
    setGesture({ kind, startX: e.clientX, startY: e.clientY, frame: { x: item.x, y: item.y, w: item.w, h: item.h } });
  }

  function follow(e: PointerEvent<HTMLElement>) {
    if (!gesture) return;
    const dx = e.clientX - gesture.startX;
    const dy = e.clientY - gesture.startY;
    const f = gesture.frame;
    if (gesture.kind === "move") {
      setLive({ ...f, x: Math.max(0, f.x + dx), y: Math.max(0, f.y + dy) });
    } else if (item.kind === "image") {
      // Une image garde ses proportions.
      const w = Math.max(MIN_ITEM_SIZE, f.w + dx);
      setLive({ ...f, w, h: Math.max(MIN_ITEM_SIZE, Math.round((w * f.h) / f.w)) });
    } else {
      setLive({ ...f, w: Math.max(MIN_ITEM_SIZE, f.w + dx), h: Math.max(MIN_ITEM_SIZE, f.h + dy) });
    }
  }

  function end() {
    if (live) onFrame(live);
    setLive(null);
    setGesture(null);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = 10;
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const d = deltas[e.key];
    if (d) {
      e.preventDefault();
      if (!e.shiftKey) {
        onFrame({ x: item.x + d[0], y: item.y + d[1] });
      } else if (item.kind === "image") {
        // Une image garde ses proportions : droite/bas agrandissent, gauche/haut réduisent.
        const w = Math.max(MIN_ITEM_SIZE, item.w + (d[0] || d[1]));
        onFrame({ w, h: Math.round((w * item.h) / item.w) });
      } else {
        onFrame({ w: item.w + d[0], h: item.h + d[1] });
      }
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      onRemove();
    }
  }

  return (
    <div
      role="group"
      aria-label={label}
      tabIndex={0}
      onFocus={onSelect}
      onKeyDown={onKeyDown}
      className={`absolute touch-none ${selected ? "z-20 outline-2 outline-offset-2 outline-zinc-900" : ""} ${
        picking ? "cursor-crosshair" : "cursor-move"
      }`}
      style={{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }}
      onPointerDown={(e) => {
        if (picking) {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          onPick((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
          return;
        }
        begin("move", e);
      }}
      onPointerMove={follow}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {item.kind === "image" ? (
        <ImageThumbnail
          imageId={item.imageId}
          valueMode={valueMode}
          className="pointer-events-none h-full w-full rounded-sm shadow"
        />
      ) : (
        <PaletteStrip tab={tab} valueMode={valueMode} />
      )}

      {selected && !picking && (
        <>
          <div
            className="absolute -top-9 left-0 flex gap-1 rounded-md bg-white p-0.5 shadow"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <Button size="sm" variant="ghost" onClick={() => onRestack("front")}>
              Premier plan
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onRestack("back")}>
              Arrière-plan
            </Button>
            <Button size="sm" variant="danger" onClick={onRemove}>
              Retirer
            </Button>
          </div>
          <span
            aria-hidden
            className="absolute -right-1.5 -bottom-1.5 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-white bg-zinc-900"
            onPointerDown={(e) => begin("resize", e)}
            onPointerMove={follow}
            onPointerUp={end}
            onPointerCancel={end}
          />
        </>
      )}
    </div>
  );
}

/** Bande de nuancier liée à un onglet : elle affiche ses couleurs actuelles. */
function PaletteStrip({ tab, valueMode }: { tab?: Tab; valueMode: boolean }) {
  return (
    <div className="pointer-events-none flex h-full w-full flex-col overflow-hidden rounded-md border border-zinc-200 bg-white shadow">
      <span className="truncate px-2 py-1 text-xs font-medium">{tab?.name}</span>
      {tab && tab.swatches.length > 0 ? (
        <div className="flex flex-1">
          {tab.swatches.map((s) => (
            <ColorChip
              key={s.id}
              color={valueMode ? valueGray(valueOf(s.color)) : s.color}
              className="h-full flex-1"
            />
          ))}
        </div>
      ) : (
        <span className="flex flex-1 items-center justify-center text-xs text-zinc-400">Palette vide</span>
      )}
    </div>
  );
}
