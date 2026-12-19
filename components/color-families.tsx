"use client";

import { useEffect, useRef } from "react";
import { ColorChip } from "@/components/color-chip";
import { Button } from "@/components/ui/button";
import { formatHex } from "@/lib/color";
import {
  familyName,
  highlightPixels,
  NEUTRAL,
  type ColorFamily,
  type FamilyAnalysis,
} from "@/lib/color-families";
import type { Rgba } from "@/lib/model";

/** Famille repérée sur l'image : indice dans `analysis.families`, ou `NEUTRAL`. */
export type FamilyTarget = number;

type Props = {
  analysis: FamilyAnalysis;
  /** Une zone limite l'analyse : les parts sont alors relatives à la zone. */
  zoned: boolean;
  highlighted: FamilyTarget | null;
  onHighlight: (target: FamilyTarget | null) => void;
  onAdd: (colors: Rgba[]) => void;
  onUseInWheel: (color: Rgba) => void;
};

const percent = (share: number) =>
  `${(share * 100).toLocaleString("fr-FR", { maximumFractionDigits: share < 0.01 ? 2 : 1 })} %`;

const tierLabel = (family: ColorFamily) =>
  family.tiers.length === 2 ? "du rompu au vif" : family.tiers[0] === "vif" ? "vif" : "rompu";

/**
 * Familles de couleurs de l'image ou de la zone, indépendantes de leur surface (#35) : un clic sur une
 * famille la repère sur l'image, un clic sur un ton l'ouvre dans la roue.
 */
export function ColorFamilies({ analysis, zoned, highlighted, onHighlight, onAdd, onUseInWheel }: Props) {
  const scope = zoned ? "de la zone" : "de l'image";
  const { families, neutral } = analysis;
  return (
    <section aria-labelledby="color-families-title" className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-3">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 id="color-families-title" className="text-sm font-medium">
          Familles de couleurs
        </h3>
        <span className="text-xs text-zinc-500">
          même les plus petites · clique une famille pour la repérer sur l&apos;image
        </span>
      </div>
      {families.length === 0 && (
        <p className="text-xs text-zinc-500">Aucune couleur franche {scope} : rien que des neutres.</p>
      )}
      <ul aria-label="Familles de couleurs" className="flex flex-col gap-1.5">
        {families.map((family, i) => {
          const name = familyName(family.hue);
          return (
            <FamilyRow
              key={`${i}-${Math.round(family.hue)}`}
              title={name}
              detail={`${tierLabel(family)} · ${percent(family.share)} ${scope}`}
              ramp={family.ramp}
              pressed={highlighted === i}
              onToggle={() => onHighlight(highlighted === i ? null : i)}
              onAdd={() => onAdd(family.ramp)}
              onUseInWheel={onUseInWheel}
            />
          );
        })}
        {neutral && (
          <FamilyRow
            title="neutres"
            detail={`gris, noirs, blancs · ${percent(neutral.share)} ${scope}`}
            ramp={neutral.ramp}
            pressed={highlighted === NEUTRAL}
            onToggle={() => onHighlight(highlighted === NEUTRAL ? null : NEUTRAL)}
            onAdd={() => onAdd(neutral.ramp)}
            onUseInWheel={onUseInWheel}
          />
        )}
      </ul>
    </section>
  );
}

type RowProps = {
  title: string;
  detail: string;
  ramp: Rgba[];
  pressed: boolean;
  onToggle: () => void;
  onAdd: () => void;
  onUseInWheel: (color: Rgba) => void;
};

function FamilyRow({ title, detail, ramp, pressed, onToggle, onAdd, onUseInWheel }: RowProps) {
  return (
    <li className="flex items-center gap-2">
      <button
        type="button"
        aria-pressed={pressed}
        title={pressed ? "Ne plus repérer sur l'image" : "Repérer sur l'image"}
        onClick={onToggle}
        className={`flex min-w-0 flex-1 flex-col rounded-md border px-2 py-1 text-left ${
          pressed ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 hover:bg-zinc-100"
        }`}
      >
        <span className="truncate text-sm first-letter:uppercase">{title}</span>
        <span className={`truncate text-xs ${pressed ? "text-zinc-300" : "text-zinc-500"}`}>{detail}</span>
      </button>
      <ol aria-label={`Tons ${title}, de l'ombre à la lumière`} className="flex overflow-hidden rounded-md border border-zinc-200">
        {ramp.map((color, k) => (
          <li key={k}>
            <button
              type="button"
              aria-label={`${formatHex(color)}, ton ${k + 1} sur ${ramp.length} : partir de cette couleur dans la roue`}
              title={`${formatHex(color)} — clic : ouvrir dans la roue`}
              onClick={() => onUseInWheel(color)}
              className="block hover:opacity-80"
            >
              <ColorChip color={color} className="h-9 w-7 sm:w-9" />
            </button>
          </li>
        ))}
      </ol>
      <Button size="sm" variant="ghost" aria-label={`Ajouter les tons ${title} à l'onglet`} title="Ajouter ces tons à l'onglet" onClick={onAdd}>
        +
      </Button>
    </li>
  );
}

/**
 * Calque posé sur l'image : la famille repérée reste visible, cernée de jaune, le reste est assombri.
 * Dessiné à la taille de l'analyse et étiré sur l'image.
 */
export function FamilyHighlight({ analysis, target }: { analysis: FamilyAnalysis; target: FamilyTarget }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const { width, height, labels } = analysis;
    el.width = width;
    el.height = height;
    ctx.putImageData(new ImageData(highlightPixels(labels, width, height, target), width, height), 0, 0);
  }, [analysis, target]);
  return (
    <canvas
      ref={canvas}
      aria-hidden
      data-testid="family-highlight"
      className="pointer-events-none absolute inset-0 h-full w-full rounded-md"
    />
  );
}
