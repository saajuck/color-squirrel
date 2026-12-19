"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ColorChip } from "@/components/color-chip";
import { MiniWheel } from "@/components/mini-wheel";
import { Button } from "@/components/ui/button";
import { formatHex, formatShare, toCss } from "@/lib/color";
import {
  compareFamilies,
  familiesForHarmony,
  familyName,
  highlightPixels,
  NEUTRAL,
  RING_COLORS,
  type ColorFamily,
  type Comparable,
  type FamilyAnalysis,
} from "@/lib/color-families";
import { detectHarmonies } from "@/lib/harmony-detect";
import { HARMONIES, type HarmonyKind } from "@/lib/harmonies";
import type { Rgba } from "@/lib/model";
import type { WheelPoint } from "@/lib/wheel";

/** Famille repérée sur l'image : indice dans `analysis.families`, ou `NEUTRAL`. */
export type FamilyTarget = number;

type Props = {
  analysis: FamilyAnalysis;
  /** Une zone limite l'analyse : les parts sont alors relatives à la zone. */
  zoned: boolean;
  /** Familles sélectionnées (au plus deux), dans l'ordre du clic : repérées, et comparées à deux. */
  selected: FamilyTarget[];
  onToggle: (target: FamilyTarget) => void;
  onAdd: (colors: Rgba[]) => void;
  onUseInWheel: (color: Rgba) => void;
  onUseHarmony: (kind: HarmonyKind, base: WheelPoint) => void;
};

const tierLabel = (family: ColorFamily) =>
  family.tiers.length === 2 ? "du rompu au vif" : family.tiers[0] === "vif" ? "vif" : "rompu";

const ringCss = (rank: number) => `rgb(${RING_COLORS[rank].join(" ")})`;

/**
 * Familles de couleurs de l'image ou de la zone, indépendantes de leur surface (#35). Un clic repère
 * une famille sur l'image ; une deuxième famille sélectionnée ouvre la comparaison (#37).
 */
export function ColorFamilies({ analysis, zoned, selected, onToggle, onAdd, onUseInWheel, onUseHarmony }: Props) {
  const scope = zoned ? "de la zone" : "de l'image";
  const { families, neutral } = analysis;
  const rankOf = (target: FamilyTarget) => selected.indexOf(target);
  return (
    <section aria-labelledby="color-families-title" className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-3">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 id="color-families-title" className="text-sm font-medium">
          Familles de couleurs
        </h3>
        <span className="text-xs text-zinc-500">
          même les plus petites · clique une famille pour la repérer sur l&apos;image, une deuxième pour les comparer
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
              detail={`${tierLabel(family)} · ${formatShare(family.share)} ${scope}`}
              ramp={family.ramp}
              rank={rankOf(i)}
              onToggle={() => onToggle(i)}
              onAdd={() => onAdd(family.ramp)}
              onUseInWheel={onUseInWheel}
            />
          );
        })}
        {neutral && (
          <FamilyRow
            title="neutres"
            detail={`gris, noirs, blancs · ${formatShare(neutral.share)} ${scope}`}
            ramp={neutral.ramp}
            rank={rankOf(NEUTRAL)}
            onToggle={() => onToggle(NEUTRAL)}
            onAdd={() => onAdd(neutral.ramp)}
            onUseInWheel={onUseInWheel}
          />
        )}
      </ul>
      {selected.length === 2 && <Comparison analysis={analysis} pair={[selected[0], selected[1]]} />}
      {families.length > 0 && <FamilyHarmony analysis={analysis} selected={selected} onUseHarmony={onUseHarmony} />}
    </section>
  );
}

type RowProps = {
  title: string;
  detail: string;
  ramp: Rgba[];
  /** Rang dans la sélection (0 ou 1), -1 si la famille n'est pas sélectionnée. */
  rank: number;
  onToggle: () => void;
  onAdd: () => void;
  onUseInWheel: (color: Rgba) => void;
};

function FamilyRow({ title, detail, ramp, rank, onToggle, onAdd, onUseInWheel }: RowProps) {
  const pressed = rank >= 0;
  return (
    <li className="flex items-center gap-2">
      <button
        type="button"
        aria-pressed={pressed}
        title={pressed ? "Ne plus repérer sur l'image" : "Repérer sur l'image (une deuxième pour comparer)"}
        onClick={onToggle}
        className={`flex min-w-0 flex-1 items-center gap-2 rounded-md border px-2 py-1 text-left ${
          pressed ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 hover:bg-zinc-100"
        }`}
      >
        {pressed && (
          <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: ringCss(rank) }} />
        )}
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm first-letter:uppercase">{title}</span>
          <span className={`truncate text-xs ${pressed ? "text-zinc-300" : "text-zinc-500"}`}>{detail}</span>
        </span>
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

const harmonyLabel = (kind: HarmonyKind) => HARMONIES.find((h) => h.kind === kind)?.label ?? kind;

/**
 * Mini-roue des familles (un point de même taille par famille) et harmonie détectée sur elles (#39) :
 * chaque famille compte, quelle que soit sa surface.
 */
function FamilyHarmony({
  analysis,
  selected,
  onUseHarmony,
}: {
  analysis: FamilyAnalysis;
  selected: FamilyTarget[];
  onUseHarmony: (kind: HarmonyKind, base: WheelPoint) => void;
}) {
  const { families } = analysis;
  const harmonies = useMemo(() => detectHarmonies(familiesForHarmony(families)), [families]);
  // L'harmonie choisie est retenue par type : elle reste affichée tant qu'elle fait partie des résultats.
  const [chosenKind, setChosenKind] = useState<HarmonyKind | null>(null);
  const shown = harmonies.find((h) => h.kind === chosenKind) ?? harmonies[0] ?? null;
  return (
    <div className="flex items-start gap-3 border-t border-zinc-100 pt-2">
      <MiniWheel
        label={`Les ${families.length} familles sur la roue`}
        harmony={shown}
        dots={families.map((family, i) => {
          const rank = selected.indexOf(i);
          return {
            key: `${i}-${Math.round(family.hue)}`,
            point: { hue: family.wheelHue, l: family.value },
            color: family.color,
            radius: 6,
            ring: rank >= 0 ? ringCss(rank) : undefined,
            title: capitalize(familyName(family.hue)),
          };
        })}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-xs font-medium text-zinc-700">Harmonie détectée</span>
        {shown && (
          <>
            <div role="radiogroup" aria-label="Harmonies détectées" className="flex flex-wrap gap-1">
              {harmonies.map((h) => (
                <button
                  key={h.kind}
                  type="button"
                  role="radio"
                  aria-checked={h.kind === shown.kind}
                  onClick={() => setChosenKind(h.kind)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${
                    h.kind === shown.kind ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 hover:bg-zinc-100"
                  }`}
                >
                  {harmonyLabel(h.kind)} <span className="opacity-70">{Math.round(h.score * 100)} %</span>
                </button>
              ))}
            </div>
            <Button size="sm" onClick={() => onUseHarmony(shown.kind, shown.base)}>
              Reprendre dans la roue
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const pct = (v: number) => `${Math.round(v * 100)} %`;
const deg = (v: number) => `${Math.round(v)}°`;

/** Comparaison de deux familles : teinte sur la roue de l'app, valeur, saturation (#37). */
function Comparison({ analysis, pair }: { analysis: FamilyAnalysis; pair: [FamilyTarget, FamilyTarget] }) {
  const describe = (target: FamilyTarget): Comparable & { name: string; swatch: Rgba } => {
    if (target === NEUTRAL) {
      const neutral = analysis.neutral!;
      return { ...neutral, wheelHue: null, name: "neutres", swatch: neutral.ramp[Math.floor(neutral.ramp.length / 2)] };
    }
    const family = analysis.families[target];
    return { ...family, name: familyName(family.hue), swatch: family.color };
  };
  const [a, b] = pair.map(describe);
  const c = compareFamilies(a, b);
  const strong = c.moreSaturated === 0 ? a : b;
  const weak = c.moreSaturated === 0 ? b : a;

  let hue: string;
  if (c.hueGap === null || c.relation === null) {
    hue = "Les neutres n'ont pas de teinte : seules la valeur et la saturation se comparent.";
  } else {
    hue = `${deg(c.hueGap)} d'écart sur la roue · le plus proche : ${c.relation.label} (${c.relation.angle}°)`;
    if (c.relation.angle !== 180) hue += ` · à ${deg(180 - c.hueGap)} des complémentaires`;
  }

  return (
    <div role="group" aria-label={`Comparaison ${a.name} et ${b.name}`} className="flex flex-col gap-2 rounded-md bg-zinc-50 p-2.5">
      <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
        <Named name={a.name} swatch={a.swatch} rank={0} />
        <span aria-hidden className="text-zinc-400">
          ↔
        </span>
        <Named name={b.name} swatch={b.swatch} rank={1} />
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-zinc-500">Teinte</dt>
        <dd>{hue}</dd>
        <dt className="text-zinc-500">Valeur</dt>
        <dd>
          médiane {pct(a.value)} et {pct(b.value)} · lumières {pct(a.valueHigh)} et {pct(b.valueHigh)}
        </dd>
        <dt className="text-zinc-500">Saturation</dt>
        <dd>
          {capitalize(strong.name)} :{" "}
          {c.chromaRatio.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} fois plus saturé que{" "}
          {weak.wheelHue === null ? "les neutres" : weak.name}
        </dd>
      </dl>
    </div>
  );
}

function Named({ name, swatch, rank }: { name: string; swatch: Rgba; rank: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className="h-4 w-4 rounded-full border-2"
        style={{ background: toCss(swatch), borderColor: ringCss(rank) }}
      />
      <span className="first-letter:uppercase">{name}</span>
    </span>
  );
}

/**
 * Calque posé sur l'image : les pixels visés restent visibles, cernés de leur couleur (jaune, puis cyan,
 * ou celles données), le reste est assombri. Dessiné à la taille de l'analyse et étiré sur l'image.
 */
export function HighlightLayer({
  width,
  height,
  labels,
  targets,
  colors,
}: {
  width: number;
  height: number;
  labels: Int16Array;
  targets: number[];
  colors?: ReadonlyArray<readonly [number, number, number]>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    el.width = width;
    el.height = height;
    ctx.putImageData(new ImageData(highlightPixels(labels, width, height, targets, 2, colors), width, height), 0, 0);
  }, [width, height, labels, targets, colors]);
  return (
    <canvas
      ref={canvas}
      aria-hidden
      data-testid="family-highlight"
      className="pointer-events-none absolute inset-0 h-full w-full rounded-md"
    />
  );
}
