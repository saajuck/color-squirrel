"use client";

import { useState } from "react";
import { ColorChip } from "@/components/color-chip";
import { Button } from "@/components/ui/button";
import { formatHex, sameColor, toCss } from "@/lib/color";
import { compositeOver, contrastRatio, formatRatio, wcagVerdicts } from "@/lib/contrast";
import type { Rgba, Tab } from "@/lib/model";

type Choice = { key: string; label: string; color: Rgba };

const WHITE: Choice = { key: "blanc", label: "Blanc", color: { r: 255, g: 255, b: 255, a: 1 } };
const BLACK: Choice = { key: "noir", label: "Noir", color: { r: 0, g: 0, b: 0, a: 1 } };

/** Superposition couleur sur couleur : aperçu en carrés imbriqués et en texte, ratio et verdicts WCAG. */
export function ContrastViewer({ tab }: { tab: Tab }) {
  const choices: Choice[] = [
    ...tab.swatches.map((s) => ({ key: s.id, label: s.name ?? formatHex(s.color), color: s.color })),
    WHITE,
    BLACK,
  ];
  const [bgKey, setBgKey] = useState<string | null>(null);
  const [fgKey, setFgKey] = useState<string | null>(null);
  // Par défaut : la première couleur de l'onglet en fond, la deuxième (ou du blanc) devant.
  const background = choices.find((c) => c.key === bgKey) ?? choices[0];
  const foreground =
    choices.find((c) => c.key === fgKey) ??
    choices.find((c) => c.key !== background.key && c.key !== BLACK.key) ??
    BLACK;

  const ratio = contrastRatio(foreground.color, background.color);
  const verdicts = wcagVerdicts(ratio);
  // Ce que l'œil voit vraiment : le fond posé sur la page blanche.
  const visibleBg = compositeOver(background.color, WHITE.color);

  return (
    <section aria-labelledby="contrast-title" className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4">
      <div className="flex items-center gap-2">
        <h2 id="contrast-title" className="text-sm font-semibold">
          Superposition et contraste
        </h2>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={() => {
            setBgKey(foreground.key);
            setFgKey(background.key);
          }}
        >
          Inverser
        </Button>
      </div>

      <ChoiceRow label="Fond" choices={choices} selected={background.key} onSelect={setBgKey} />
      <ChoiceRow label="Premier plan" choices={choices} selected={foreground.key} onSelect={setFgKey} />

      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <div
          aria-hidden
          className="flex aspect-square items-center justify-center rounded-md border border-zinc-200"
          style={{ background: toCss(visibleBg) }}
        >
          <span className="block h-1/2 w-1/2 rounded-sm" style={{ background: toCss(foreground.color) }} />
        </div>
        <div
          className="flex flex-col justify-center gap-1 rounded-md border border-zinc-200 p-4"
          style={{ background: toCss(visibleBg), color: toCss(foreground.color) }}
        >
          <p className="text-base">Texte courant : portez ce vieux whisky au juge blond qui fume.</p>
          <p className="text-2xl font-semibold">Grand texte 24 px</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <p className="font-mono text-2xl font-semibold" aria-label={`Ratio de contraste ${formatRatio(ratio)}`}>
          {formatRatio(ratio)}
        </p>
        <ul className="flex flex-wrap gap-1.5">
          {verdicts.map((v) => (
            <li
              key={v.label}
              className={`rounded-full px-2 py-0.5 text-xs ${v.pass ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900"}`}
            >
              {v.pass ? "✓" : "✗"} {v.label} ({String(v.threshold).replace(".", ",")})
            </li>
          ))}
        </ul>
      </div>
      {(foreground.color.a < 1 || background.color.a < 1) && (
        <p className="text-xs text-zinc-500">
          Transparence prise en compte : le fond est posé sur du blanc, le premier plan sur ce fond.
        </p>
      )}
      {sameColor(foreground.color, background.color) && (
        <p className="text-xs text-zinc-500">Fond et premier plan sont la même couleur.</p>
      )}
    </section>
  );
}

function ChoiceRow({
  label,
  choices,
  selected,
  onSelect,
}: {
  label: string;
  choices: Choice[];
  selected: string;
  onSelect: (key: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <span className="w-24 text-xs text-zinc-600">{label}</span>
      {choices.map((c) => (
        <button
          key={c.key}
          type="button"
          role="radio"
          aria-checked={c.key === selected}
          aria-label={c.label}
          title={c.label}
          onClick={() => onSelect(c.key)}
          className={`rounded-md p-0.5 ${c.key === selected ? "ring-2 ring-zinc-900" : "ring-1 ring-zinc-200"}`}
        >
          <ColorChip color={c.color} className="h-6 w-6 rounded" />
        </button>
      ))}
    </div>
  );
}
