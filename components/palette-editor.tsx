"use client";

import { rectSortingStrategy } from "@dnd-kit/sortable";
import { useState } from "react";
import { ColorChip } from "@/components/color-chip";
import { SortableItem, SortableList } from "@/components/sortable";
import { Button } from "@/components/ui/button";
import { EditableText } from "@/components/ui/editable-text";
import { PaintMatches, PaintPrefsBar } from "@/components/paint-matches";
import { usePaintCatalog, usePaintPrefs } from "@/hooks/use-paints";
import { formatHex, formatRgba, parseColor } from "@/lib/color";
import { valueGray, valueOf } from "@/lib/wheel";
import type { WheelLink } from "@/components/wheel-tool";
import type { Project, Rgba, Tab } from "@/lib/model";
import { addSwatches, moveSwatch, removeSwatch, renameSwatch, toggleSwatchLock } from "@/lib/swatch-ops";

type Update = (op: (project: Project) => Project) => void;

type Props = {
  tab: Tab;
  update: Update;
  link: WheelLink;
  onUseInWheel: (color: Rgba, swatchId: string) => void;
};

export function PaletteEditor({ tab, update, link, onUseInWheel }: Props) {
  const catalog = usePaintCatalog();
  const [paintPrefs, setPaintPrefs] = usePaintPrefs();
  return (
    <div className="flex flex-col gap-4">
      <ManualColorForm onAdd={(color) => update((p) => addSwatches(p, tab.id, [color]))} />
      <PaintPrefsBar prefs={paintPrefs} onChange={setPaintPrefs} />
      {tab.swatches.length === 0 ? (
        <p className="text-sm text-zinc-500">Cette palette est vide.</p>
      ) : (
        <SortableList
          ids={tab.swatches.map((s) => s.id)}
          strategy={rectSortingStrategy}
          onMove={(from, to) => update((p) => moveSwatch(p, tab.id, from, to))}
        >
          <ul
            aria-label={`Couleurs de ${tab.name}`}
            className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3"
          >
            {tab.swatches.map((swatch) => (
              <SortableItem key={swatch.id} id={swatch.id}>
                {({ node, handle }) => (
                  <li
                    {...node}
                    aria-label={swatch.name ?? formatHex(swatch.color)}
                    onMouseEnter={() => link.onHighlight(swatch.id)}
                    onMouseLeave={() => link.onHighlight(null)}
                    className={`flex flex-col overflow-hidden rounded-lg border bg-white ${
                      link.highlightedId === swatch.id ? "border-zinc-900 ring-2 ring-zinc-900" : "border-zinc-200"
                    }`}
                  >
                    <div className="relative">
                      <ColorChip
                        color={link.valueMode ? valueGray(valueOf(swatch.color)) : swatch.color}
                        className="h-20 w-full"
                      />
                      {link.baseSwatchId === swatch.id && (
                        <span className="absolute top-1 right-1 rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          Base de la roue
                        </span>
                      )}
                      <button
                        type="button"
                        {...handle}
                        aria-label={`Déplacer ${swatch.name ?? formatHex(swatch.color)}`}
                        title="Glisser pour déplacer"
                        className="absolute top-1 left-1 cursor-grab rounded bg-white/80 px-1.5 text-xs text-zinc-700"
                      >
                        ⠿
                      </button>
                    </div>
                    <div className="flex flex-col gap-1 p-2 text-xs">
                      {swatch.locked ? (
                        <span className="px-1 text-sm font-medium">{swatch.name ?? "Sans nom"}</span>
                      ) : (
                        <EditableText
                          label="Nom de la couleur"
                          value={swatch.name ?? "Sans nom"}
                          className={`text-sm ${swatch.name ? "font-medium" : "text-zinc-400"}`}
                          onCommit={(name) => update((p) => renameSwatch(p, tab.id, swatch.id, name))}
                        />
                      )}
                      <code className="px-1 font-mono select-all">{formatHex(swatch.color)}</code>
                      <code className="px-1 font-mono select-all text-zinc-500">{formatRgba(swatch.color)}</code>
                      <span
                        className="px-1 text-zinc-500"
                        title="Clarté perçue : le gris de cette couleur en noir et blanc"
                      >
                        Valeur {Math.round(valueOf(swatch.color) * 100)} %
                      </span>
                      <PaintMatches color={swatch.color} catalog={catalog} prefs={paintPrefs} />
                      <div className="flex gap-1 pt-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          pressed={swatch.locked}
                          onClick={() => update((p) => toggleSwatchLock(p, tab.id, swatch.id))}
                        >
                          {swatch.locked ? "Verrouillée" : "Verrouiller"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Ouvrir la roue avec cette couleur comme base de l'harmonie"
                          onClick={() => onUseInWheel(swatch.color, swatch.id)}
                        >
                          Utiliser comme base
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={swatch.locked}
                          title={swatch.locked ? "Déverrouille la couleur pour la retirer" : undefined}
                          onClick={() => update((p) => removeSwatch(p, tab.id, swatch.id))}
                        >
                          Retirer
                        </Button>
                      </div>
                    </div>
                  </li>
                )}
              </SortableItem>
            ))}
          </ul>
        </SortableList>
      )}
    </div>
  );
}

function ManualColorForm({ onAdd }: { onAdd: (color: NonNullable<ReturnType<typeof parseColor>>) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  const preview = parseColor(text);

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!preview) {
          setError(true);
          return;
        }
        onAdd(preview);
        setText("");
        setError(false);
      }}
    >
      <input
        type="color"
        aria-label="Choisir une couleur"
        value={preview ? formatHex(preview).slice(0, 7) : "#000000"}
        onChange={(e) => {
          setText(e.target.value.toUpperCase());
          setError(false);
        }}
        className="h-9 w-10 cursor-pointer rounded border border-zinc-300 bg-white p-0.5"
      />
      <input
        aria-label="Couleur à ajouter (hex ou rgb)"
        aria-invalid={error}
        placeholder="#FF8000, #FF800080, rgba(255, 128, 0, 0.5)…"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError(false);
        }}
        className="h-9 w-72 rounded-md border border-zinc-300 px-3 font-mono text-sm"
      />
      {preview && <ColorChip color={preview} className="h-9 w-9 rounded-md border border-zinc-300" />}
      <Button type="submit" variant="primary">
        Ajouter
      </Button>
      {error && (
        <span role="alert" className="text-sm text-red-700">
          Couleur illisible.
        </span>
      )}
    </form>
  );
}
