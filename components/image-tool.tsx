"use client";

import { useDeferredValue, useMemo, useState } from "react";
import {
  ColorFamilies,
  FamilyHighlight,
  type FamilyTarget,
} from "@/components/color-families";
import { ImageInput } from "@/components/image-input";
import { ImagePicker } from "@/components/image-picker";
import { ImageThumbnail } from "@/components/image-thumbnail";
import { PaletteExtractor } from "@/components/palette-extractor";
import { PickedMarkers } from "@/components/picked-markers";
import { useAddImage } from "@/hooks/use-add-image";
import { useDecodedImage } from "@/hooks/use-decoded-image";
import {
  findFamilies,
  matchFamily,
  NEUTRAL,
  prepareFamilyImage,
  toggleSelection,
} from "@/lib/color-families";
import { forgetDecodedImage, type DecodedImage } from "@/lib/image-decode";
import { attachImage, detachImage, isImageUsed } from "@/lib/image-ops";
import type { Project, Rgba, Tab } from "@/lib/model";
import { store } from "@/lib/store";
import type { HarmonyKind } from "@/lib/harmonies";
import type { WheelPoint } from "@/lib/wheel";
import type { Zone } from "@/lib/zone";
import {
  addPickedSwatch,
  addSwatches,
  movePickedSwatch,
} from "@/lib/swatch-ops";

type Update = (op: (project: Project) => Project) => void;

type Props = {
  project: Project;
  tab: Tab;
  update: Update;
  onUseInWheel: (color: Rgba) => void;
  onUseHarmony: (kind: HarmonyKind, base: WheelPoint) => void;
};

export function ImageTool({
  project,
  tab,
  update,
  onUseInWheel,
  onUseHarmony,
}: Props) {
  const { addImage, addImageFromUrl, error, busy } = useAddImage(project.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeId =
    selectedId && tab.imageIds.includes(selectedId)
      ? selectedId
      : (tab.imageIds.at(-1) ?? null);

  async function add(pending: Promise<string | null>) {
    const id = await pending;
    if (!id) return;
    update((p) => attachImage(p, tab.id, id));
    setSelectedId(id);
  }

  async function remove(imageId: string) {
    const next = detachImage(project, tab.id, imageId);
    update(() => next);
    if (!isImageUsed(next, imageId)) {
      forgetDecodedImage(imageId);
      await store.deleteImage(imageId);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <ImageInput
        onImage={(blob, origin) => void add(addImage(blob, origin))}
        onUrl={(url) => void add(addImageFromUrl(url))}
        busy={busy}
      />
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {tab.imageIds.length > 0 && (
        <ul aria-label="Images de l'onglet" className="flex flex-wrap gap-2">
          {tab.imageIds.map((id, i) => (
            <li key={id} className="relative">
              <button
                type="button"
                aria-pressed={id === activeId}
                aria-label={`Image ${i + 1}`}
                onClick={() => setSelectedId(id)}
                className={`block overflow-hidden rounded-md border-2 ${id === activeId ? "border-zinc-900" : "border-transparent"}`}
              >
                <ImageThumbnail imageId={id} className="h-14 w-14" />
              </button>
              <button
                type="button"
                aria-label={`Retirer l'image ${i + 1} de l'onglet`}
                onClick={() => void remove(id)}
                className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-zinc-900 text-xs leading-5 text-white"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {activeId && (
        <ActiveImage
          key={activeId}
          imageId={activeId}
          tab={tab}
          update={update}
          onUseInWheel={onUseInWheel}
          onUseHarmony={onUseHarmony}
        />
      )}
    </div>
  );
}

function ActiveImage({
  imageId,
  tab,
  update,
  onUseInWheel,
  onUseHarmony,
}: ImageProps) {
  const decoded = useDecodedImage(imageId);
  if (decoded.status === "loading")
    return <p className="text-sm text-zinc-500">Chargement de l&apos;image…</p>;
  if (decoded.status === "error") {
    return (
      <p role="alert" className="text-sm text-red-700">
        {decoded.message}
      </p>
    );
  }
  return (
    <LoadedImage
      image={decoded.image}
      imageId={imageId}
      tab={tab}
      update={update}
      onUseInWheel={onUseInWheel}
      onUseHarmony={onUseHarmony}
    />
  );
}

type ImageProps = {
  imageId: string;
  tab: Tab;
  update: Update;
  onUseInWheel: (color: Rgba) => void;
  onUseHarmony: (kind: HarmonyKind, base: WheelPoint) => void;
};

/** Famille sélectionnée, retenue par sa teinte pour survivre au recalcul quand la zone bouge. */
type Spotted = { kind: "family"; hue: number } | { kind: "neutral" };

function LoadedImage({
  image,
  imageId,
  tab,
  update,
  onUseInWheel,
  onUseHarmony,
}: ImageProps & { image: DecodedImage }) {
  const [zone, setZone] = useState<Zone | null>(null);
  const [spotted, setSpotted] = useState<Spotted[]>([]);
  // Préparée une fois par image ; l'analyse suit la zone, en sautant les étapes d'un glisser.
  const familyImage = useMemo(() => prepareFamilyImage(image.pixels), [image]);
  const deferredZone = useDeferredValue(zone);
  const families = useMemo(
    () => findFamilies(familyImage, deferredZone),
    [familyImage, deferredZone],
  );
  // Mémorisé : le calque de repérage ne se redessine que si la sélection ou l'analyse change.
  const targets = useMemo(
    () =>
      spotted
        .map((s) =>
          s.kind === "neutral"
            ? families.neutral
              ? NEUTRAL
              : null
            : matchFamily(families.families, s.hue),
        )
        .filter(
          (t, i, all): t is FamilyTarget => t !== null && all.indexOf(t) === i,
        ),
    [spotted, families],
  );
  const spotOf = (target: FamilyTarget): Spotted =>
    target === NEUTRAL
      ? { kind: "neutral" }
      : { kind: "family", hue: families.families[target].hue };

  return (
    <div className="flex flex-col gap-3">
      <ImagePicker
        image={image}
        zone={zone}
        onZoneChange={setZone}
        onPick={({ color, x, y }) =>
          update((p) =>
            addPickedSwatch(p, tab.id, color, {
              imageId,
              x: (x + 0.5) / image.pixels.width,
              y: (y + 0.5) / image.pixels.height,
            }),
          )
        }
        overlay={({ sampleSize }) => (
          <>
            {targets.length > 0 && (
              <FamilyHighlight analysis={families} targets={targets} />
            )}
            <PickedMarkers
              image={image}
              imageId={imageId}
              swatches={tab.swatches}
              sampleSize={sampleSize}
              onMove={(swatchId, color, origin) =>
                update((p) =>
                  movePickedSwatch(p, tab.id, swatchId, color, origin),
                )
              }
            />
          </>
        )}
      />
      <PaletteExtractor
        image={image}
        zone={zone}
        onAdd={(colors) => update((p) => addSwatches(p, tab.id, colors))}
        onUseInWheel={onUseInWheel}
      />
      <ColorFamilies
        analysis={families}
        zoned={zone !== null}
        selected={targets}
        onToggle={(target) =>
          setSpotted(
            toggleSelection(targets, target, (x, y) => x === y).map(spotOf),
          )
        }
        onAdd={(colors) => update((p) => addSwatches(p, tab.id, colors))}
        onUseInWheel={onUseInWheel}
        onUseHarmony={onUseHarmony}
      />
    </div>
  );
}
