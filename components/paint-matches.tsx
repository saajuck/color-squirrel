"use client";

import { useMemo, useState } from "react";
import { ColorChip } from "@/components/color-chip";
import type { PaintPrefs } from "@/hooks/use-paints";
import { parseColor } from "@/lib/color";
import type { Rgba } from "@/lib/model";
import { matchQuality, nearestPaints, PAINT_BRANDS, paintLabel, type Paint } from "@/lib/paints";

const QUALITY_STYLE = {
  "très proche": "text-emerald-700",
  proche: "text-emerald-700",
  approchant: "text-amber-700",
  éloigné: "text-red-700",
} as const;

/**
 * Pots les plus proches d'une couleur : le meilleur par marque, et les 3 meilleurs à la demande.
 * `lightnessTolerance` (kL de CIEDE2000) tolère un écart de valeur, pour un ton pris dans l'ombre ou la lumière.
 */
export function PaintMatches({
  color,
  catalog,
  prefs,
  lightnessTolerance = 1,
}: {
  color: Rgba;
  catalog: Paint[] | null;
  prefs: PaintPrefs;
  lightnessTolerance?: number;
}) {
  const [open, setOpen] = useState(false);
  const matches = useMemo(
    () =>
      catalog && prefs.brands.length > 0
        ? nearestPaints(catalog, color, {
            brands: prefs.brands,
            includeSpecial: prefs.includeSpecial,
            figuresOnly: prefs.figuresOnly,
            perBrand: 3,
            lightnessTolerance,
          })
        : null,
    [catalog, color, prefs, lightnessTolerance],
  );

  if (prefs.brands.length === 0) return null;
  if (!matches) return <p className="px-1 text-[11px] text-zinc-400">Recherche des pots…</p>;

  return (
    <div className="flex flex-col gap-1 border-t border-zinc-100 pt-1.5">
      <ul aria-label="Pots de peinture proches" className="flex flex-col gap-1">
        {[...matches].flatMap(([brand, list]) =>
          (open ? list : list.slice(0, 1)).map(({ paint, deltaE }, i) => {
            const quality = matchQuality(deltaE);
            return (
              <li
                key={`${brand}-${paint.name}-${paint.range}`}
                className="flex items-start gap-1.5 text-[11px] leading-tight"
                title={`${brand} ${paint.range} — ${paintLabel(paint)} — ΔE ${deltaE.toFixed(1)}`}
              >
                <ColorChip
                  color={parseColor(paint.hex)!}
                  className="mt-0.5 h-3 w-3 shrink-0 rounded-sm border border-zinc-300"
                />
                <span className="min-w-0 flex-1">
                  {i === 0 && <span className="font-medium">{brand} · </span>}
                  {paint.name}
                  <span className="text-zinc-400">
                    {paint.code ? ` ${paint.code}` : ""} · {paint.range}
                  </span>
                </span>
                <span className={`shrink-0 ${QUALITY_STYLE[quality]}`}>
                  {quality === "très proche" ? "≈" : ""}ΔE {deltaE.toFixed(1)}
                </span>
              </li>
            );
          }),
        )}
      </ul>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="self-start px-1 text-[11px] text-zinc-500 underline"
      >
        {open ? "Moins de pots" : "3 pots par marque"}
      </button>
    </div>
  );
}

/** Choix des marques et des gammes translucides, au-dessus de la palette. */
export function PaintPrefsBar({ prefs, onChange }: { prefs: PaintPrefs; onChange: (prefs: PaintPrefs) => void }) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
      <legend className="sr-only">Correspondance peintures</legend>
      <span className="font-medium text-zinc-900">Pots proches :</span>
      {PAINT_BRANDS.map((brand) => (
        <label key={brand} className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={prefs.brands.includes(brand)}
            onChange={(e) =>
              onChange({
                ...prefs,
                brands: PAINT_BRANDS.filter((b) => (b === brand ? e.target.checked : prefs.brands.includes(b))),
              })
            }
          />
          {brand}
        </label>
      ))}
      <label
        className="flex items-center gap-1"
        title="Lavis, Contrast, encres, glacis, métalliques, effets : leur rendu dépend de la sous-couche ou de la lumière"
      >
        <input
          type="checkbox"
          checked={prefs.includeSpecial}
          onChange={(e) => onChange({ ...prefs, includeSpecial: e.target.checked })}
        />
        Inclure lavis, Contrast, encres et métalliques
      </label>
      <label
        className="flex items-center gap-1"
        title="Écarte les gammes aérographe (Air, Model Air, Game Air…), blindés et maquette (AFV, Panzer Aces, Mecha, Naval…)"
      >
        <input
          type="checkbox"
          checked={prefs.figuresOnly}
          onChange={(e) => onChange({ ...prefs, figuresOnly: e.target.checked })}
        />
        Gammes figurines seulement
      </label>
    </fieldset>
  );
}
