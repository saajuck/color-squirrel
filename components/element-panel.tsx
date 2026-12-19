"use client";

import { ColorChip } from "@/components/color-chip";
import { Button } from "@/components/ui/button";
import { formatHex, formatShare } from "@/lib/color";
import { familyName } from "@/lib/color-families";
import { MAX_TOLERANCE, MIN_TOLERANCE, type ElementSummary } from "@/lib/elements";
import type { Rgba } from "@/lib/model";

/** Liseré de l'élément sur l'image : magenta, distinct du jaune et du cyan des familles. */
export const ELEMENT_RING = [[232, 121, 249]] as const;

type Props = {
  /** null : le point cliqué est neutre (gris, noir, blanc) ou transparent. */
  summary: ElementSummary | null;
  tolerance: number;
  onTolerance: (tolerance: number) => void;
  onAdd: (colors: Rgba[]) => void;
  onUseInWheel: (color: Rgba) => void;
  onClose: () => void;
};

/** Élément peint sélectionné d'un clic (#36) : sa rampe complète et la rotation de sa teinte. */
export function ElementPanel({ summary, tolerance, onTolerance, onAdd, onUseInWheel, onClose }: Props) {
  return (
    <section aria-labelledby="element-title" className="flex flex-col gap-2 rounded-lg border border-fuchsia-300 p-3">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 id="element-title" className="text-sm font-medium">
          Élément
        </h3>
        <span className="text-xs text-zinc-500">
          {summary ? `${formatShare(summary.share)} de l'image · cerné de magenta` : "aucun"}
        </span>
        <Button size="sm" variant="ghost" className="ml-auto" aria-label="Fermer l'élément" onClick={onClose}>
          Fermer
        </Button>
      </div>
      {!summary ? (
        <p className="text-xs text-zinc-500">Ce point est neutre (gris, noir, blanc) : clique sur une couleur.</p>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <ol aria-label="Tons de l'élément, de l'ombre à la lumière" className="flex flex-1 overflow-hidden rounded-md border border-zinc-200">
              {summary.ramp.map((color, k) => (
                <li key={k} className="flex-1">
                  <button
                    type="button"
                    aria-label={`${formatHex(color)}, ton ${k + 1} sur ${summary.ramp.length} : partir de cette couleur dans la roue`}
                    title={`${formatHex(color)} — clic : ouvrir dans la roue`}
                    onClick={() => onUseInWheel(color)}
                    className="block w-full hover:opacity-80"
                  >
                    <ColorChip color={color} className="h-9 w-full" />
                  </button>
                </li>
              ))}
            </ol>
            <Button size="sm" variant="ghost" aria-label="Ajouter les tons de l'élément à l'onglet" title="Ajouter ces tons à l'onglet" onClick={() => onAdd(summary.ramp)}>
              +
            </Button>
          </div>
          <p className="text-xs text-zinc-700">
            <Drift summary={summary} />
          </p>
        </>
      )}
      <label className="flex items-center gap-2 text-xs text-zinc-600">
        Tolérance
        <input
          type="range"
          min={MIN_TOLERANCE}
          max={MAX_TOLERANCE}
          step={0.005}
          value={tolerance}
          onChange={(e) => onTolerance(Number(e.target.value))}
          className="flex-1"
        />
        <span className="w-10 tabular-nums">{tolerance.toFixed(3).replace(".", ",")}</span>
      </label>
      <p className="text-xs text-zinc-500">
        Plus haut, l&apos;élément déborde sur ses voisins ; plus bas, il se fragmente.
      </p>
    </section>
  );
}

function Drift({ summary }: { summary: ElementSummary }) {
  const turn = Math.round(Math.abs(summary.drift));
  if (turn < 10) {
    return (
      <>
        Teinte stable de l&apos;ombre à la lumière ({familyName(summary.lightOkHue)}, {turn}° d&apos;écart sur la
        roue).
      </>
    );
  }
  return (
    <>
      Ombres {familyName(summary.shadowOkHue)} ({Math.round(summary.shadowHue)}°), lumières{" "}
      {familyName(summary.lightOkHue)} ({Math.round(summary.lightHue)}°) : la teinte tourne de {turn}° sur la roue.
    </>
  );
}
