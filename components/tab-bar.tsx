"use client";

import { horizontalListSortingStrategy } from "@dnd-kit/sortable";
import type { ReactNode } from "react";
import { SortableItem, SortableList } from "@/components/sortable";
import { Button } from "@/components/ui/button";
import { EditableText } from "@/components/ui/editable-text";
import type { Tab } from "@/lib/model";

type Props = {
  tabs: Tab[];
  activeId: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
  onMove: (fromId: string, toId: string) => void;
  /** Onglets supplémentaires non réordonnables, affichés après les palettes (ex. le moodboard). */
  extra?: ReactNode;
};

export function TabBar({ tabs, activeId, onSelect, onAdd, onRename, onDuplicate, onRemove, onMove, extra }: Props) {
  const active = tabs.find((t) => t.id === activeId);

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-6 py-2">
      <div role="tablist" aria-label="Palettes du projet" className="flex flex-wrap items-center gap-1">
        <SortableList ids={tabs.map((t) => t.id)} strategy={horizontalListSortingStrategy} onMove={onMove}>
          {tabs.map((tab) => (
            <SortableItem key={tab.id} id={tab.id}>
              {({ node, handle }) => (
                <button
                  {...node}
                  {...handle}
                  type="button"
                  role="tab"
                  aria-selected={tab.id === activeId}
                  onClick={() => onSelect(tab.id)}
                  className={`flex h-8 items-center gap-2 rounded-md px-3 text-sm ${
                    tab.id === activeId ? "bg-zinc-900 text-white" : "text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  {tab.swatches.length > 0 && (
                    <span className="flex">
                      {tab.swatches.slice(0, 4).map((s) => (
                        <span
                          key={s.id}
                          className="-ml-1 h-3 w-3 rounded-full border border-white first:ml-0"
                          style={{ background: `rgb(${s.color.r} ${s.color.g} ${s.color.b} / ${s.color.a})` }}
                        />
                      ))}
                    </span>
                  )}
                  {tab.name}
                </button>
              )}
            </SortableItem>
          ))}
        </SortableList>
        <Button variant="ghost" size="sm" onClick={onAdd} aria-label="Nouvel onglet">
          + Onglet
        </Button>
        {extra}
      </div>

      {active && (
        <div className="ml-auto flex items-center gap-1">
          <EditableText
            key={active.id}
            label="Nom de l'onglet"
            value={active.name}
            className="text-sm"
            onCommit={(name) => onRename(active.id, name)}
          />
          <Button variant="ghost" size="sm" onClick={() => onDuplicate(active.id)}>
            Dupliquer
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={tabs.length <= 1}
            title={tabs.length <= 1 ? "Un projet garde au moins un onglet" : undefined}
            onClick={() => {
              if (confirm(`Supprimer l'onglet « ${active.name} » ?`)) onRemove(active.id);
            }}
          >
            Supprimer
          </Button>
        </div>
      )}
    </div>
  );
}
