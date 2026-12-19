"use client";

import { useDeferredValue, useMemo, useState } from "react";
import {
  ColorFamilies,
  HighlightLayer,
  type FamilyTarget,
} from "@/components/color-families";
import { ELEMENT_RING, ElementPanel } from "@/components/element-panel";
import { ImageInput } from "@/components/image-input";
import { ImagePicker } from "@/components/image-picker";
import { ImageThumbnail } from "@/components/image-thumbnail";
import { Button } from "@/components/ui/button";
import { PaletteExtractor } from "@/components/palette-extractor";
import { PickedMarkers } from "@/components/picked-markers";
import { useAddImage } from "@/hooks/use-add-image";
import { useDecodedImage } from "@/hooks/use-decoded-image";
import { usePaintCatalog, usePaintPrefs } from "@/hooks/use-paints";
import {
  findFamilies,
  matchFamily,
  NEUTRAL,
  NONE,
  prepareFamilyImage,
  toggleSelection,
} from "@/lib/color-families";
import {
  DEFAULT_TOLERANCE,
  describeElement,
  selectElement,
} from "@/lib/elements";
import {
  forgetDecodedImage,
  withPixels,
  type DecodedImage,
} from "@/lib/image-decode";
import { attachImage, detachImage, isImageUsed } from "@/lib/image-ops";
import type { Project, Rgba, Tab } from "@/lib/model";
import { toValueGray } from "@/lib/pixels";
import { store } from "@/lib/store";
import type { HarmonyKind } from "@/lib/harmonies";
import type { WheelPoint } from "@/lib/wheel";
import {
  applyGains,
  neutralGains,
  NeutralRejected,
  type NeutralPoint,
} from "@/lib/white-balance";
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
  /** Noir & blanc : images montrées en gris de valeur (#45). */
  valueMode: boolean;
  onUseInWheel: (color: Rgba) => void;
  onUseHarmony: (kind: HarmonyKind, base: WheelPoint) => void;
};

export function ImageTool({
  project,
  tab,
  update,
  valueMode,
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
                <ImageThumbnail
                  imageId={id}
                  valueMode={valueMode}
                  className="h-14 w-14"
                />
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
          valueMode={valueMode}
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
  valueMode,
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
      savedNeutral={decoded.neutral}
      imageId={imageId}
      tab={tab}
      update={update}
      valueMode={valueMode}
      onUseInWheel={onUseInWheel}
      onUseHarmony={onUseHarmony}
    />
  );
}

type ImageProps = {
  imageId: string;
  tab: Tab;
  update: Update;
  valueMode: boolean;
  onUseInWheel: (color: Rgba) => void;
  onUseHarmony: (kind: HarmonyKind, base: WheelPoint) => void;
};

/** L'élément est la seule cible de son calque. */
const ELEMENT_TARGETS = [0];

/** Famille sélectionnée, retenue par sa teinte pour survivre au recalcul quand la zone bouge. */
type Spotted = { kind: "family"; hue: number } | { kind: "neutral" };

function LoadedImage({
  image: original,
  savedNeutral,
  imageId,
  tab,
  update,
  valueMode,
  onUseInWheel,
  onUseHarmony,
}: ImageProps & { image: DecodedImage; savedNeutral: NeutralPoint | null }) {
  const [zone, setZone] = useState<Zone | null>(null);
  const [spotted, setSpotted] = useState<Spotted[]>([]);
  // Balance des blancs (#38) : les gains se calculent sur l'original ; tout le reste lit l'image corrigée.
  const [neutral, setNeutral] = useState<NeutralPoint | null>(savedNeutral);
  const [showOriginal, setShowOriginal] = useState(false);
  const [neutralError, setNeutralError] = useState<string | null>(null);
  const gains = useMemo(() => {
    if (!neutral) return null;
    try {
      return neutralGains(original.pixels, neutral);
    } catch {
      return null;
    }
  }, [original, neutral]);
  const image = useMemo(
    () =>
      gains && !showOriginal
        ? withPixels(original, applyGains(original.pixels, gains))
        : original,
    [original, gains, showOriginal],
  );

  // Noir & blanc (#45) : filtre d'affichage, les prélèvements et analyses lisent `image`.
  const view = useMemo(
    () => (valueMode ? withPixels(image, toValueGray(image.pixels)) : image),
    [image, valueMode],
  );

  function placeNeutral(point: NeutralPoint) {
    try {
      neutralGains(original.pixels, point);
    } catch (error) {
      setNeutralError(
        error instanceof NeutralRejected ? error.message : "Point inutilisable.",
      );
      return;
    }
    setNeutralError(null);
    setNeutral(point);
    setShowOriginal(false);
    void store.setImageNeutral(imageId, point);
  }

  function removeNeutral() {
    setNeutral(null);
    setNeutralError(null);
    setShowOriginal(false);
    void store.setImageNeutral(imageId, null);
  }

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
  // Pots sur la rampe de l'élément (#47) : mêmes catalogue et réglages que la palette.
  const paintCatalog = usePaintCatalog();
  const [paintPrefs] = usePaintPrefs();

  // Élément peint (#36) : désigné d'un clic, isolé sur l'image d'analyse, réglable en tolérance.
  const [elementPoint, setElementPoint] = useState<{ x: number; y: number } | null>(null);
  const [tolerance, setTolerance] = useState(DEFAULT_TOLERANCE);
  const deferredTolerance = useDeferredValue(tolerance);
  const element = useMemo(() => {
    if (!elementPoint) return null;
    const x = Math.min(familyImage.width - 1, Math.floor(elementPoint.x * familyImage.width));
    const y = Math.min(familyImage.height - 1, Math.floor(elementPoint.y * familyImage.height));
    const mask = selectElement(familyImage, x, y, deferredTolerance);
    if (!mask) return { summary: null, labels: null };
    const labels = new Int16Array(mask.length).fill(NONE);
    for (let i = 0; i < mask.length; i++) if (mask[i]) labels[i] = 0;
    return { summary: describeElement(familyImage, mask), labels };
  }, [familyImage, elementPoint, deferredTolerance]);

  const spotOf = (target: FamilyTarget): Spotted =>
    target === NEUTRAL
      ? { kind: "neutral" }
      : { kind: "family", hue: families.families[target].hue };

  return (
    <div className="flex flex-col gap-3">
      <ImagePicker
        image={image}
        view={view}
        zone={zone}
        onZoneChange={setZone}
        neutral={neutral}
        onNeutral={placeNeutral}
        onElement={setElementPoint}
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
            {element?.labels ? (
              <HighlightLayer
                width={familyImage.width}
                height={familyImage.height}
                labels={element.labels}
                targets={ELEMENT_TARGETS}
                colors={ELEMENT_RING}
              />
            ) : (
              targets.length > 0 && (
                <HighlightLayer
                  width={families.width}
                  height={families.height}
                  labels={families.labels}
                  targets={targets}
                />
              )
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
      {neutralError && (
        <p role="alert" className="text-xs text-red-700">
          {neutralError}
        </p>
      )}
      {neutral && gains && (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-zinc-50 px-2 py-1.5 text-xs text-zinc-700">
          <span>
            {showOriginal
              ? "Photo d'origine affichée (balance des blancs non corrigée)."
              : "Balance des blancs corrigée d'après le point neutre (N)."}
          </span>
          <Button
            size="sm"
            variant="ghost"
            pressed={showOriginal}
            onClick={() => setShowOriginal(!showOriginal)}
          >
            Voir l&apos;original
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Retirer le point neutre"
            onClick={removeNeutral}
          >
            Retirer
          </Button>
        </div>
      )}
      {element && (
        <ElementPanel
          summary={element.summary}
          tolerance={tolerance}
          onTolerance={setTolerance}
          onAdd={(colors) => update((p) => addSwatches(p, tab.id, colors))}
          onUseInWheel={onUseInWheel}
          onClose={() => setElementPoint(null)}
          catalog={paintCatalog}
          paintPrefs={paintPrefs}
        />
      )}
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
        onToggle={(target) => {
          // Le dernier geste l'emporte : choisir une famille referme l'élément.
          setElementPoint(null);
          setSpotted(
            toggleSelection(targets, target, (x, y) => x === y).map(spotOf),
          );
        }}
        onAdd={(colors) => update((p) => addSwatches(p, tab.id, colors))}
        onUseInWheel={onUseInWheel}
        onUseHarmony={onUseHarmony}
      />
    </div>
  );
}
