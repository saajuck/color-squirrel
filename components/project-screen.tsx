"use client";

import Link from "next/link";
import { use, useState } from "react";
import { ContrastViewer } from "@/components/contrast-viewer";
import { ImageTool } from "@/components/image-tool";
import { MoodboardView } from "@/components/moodboard-view";
import { PaletteEditor } from "@/components/palette-editor";
import { TabBar } from "@/components/tab-bar";
import {
  WheelTool,
  type WheelLink,
  type WheelSeed,
} from "@/components/wheel-tool";
import { Button } from "@/components/ui/button";
import { EditableText } from "@/components/ui/editable-text";
import { useProject } from "@/hooks/use-project";
import type { HarmonyKind } from "@/lib/harmonies";
import type { Project, Rgba } from "@/lib/model";
import {
  addTab,
  duplicateTab,
  moveTab,
  removeTab,
  renameProject,
  renameTab,
} from "@/lib/project-ops";
import { addSwatches } from "@/lib/swatch-ops";
import { rgbaToWheelPoint, type WheelPoint } from "@/lib/wheel";

export function ProjectScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { state, update } = useProject(id);

  if (state.status === "loading")
    return <p className="p-6 text-sm text-zinc-500">Chargement…</p>;
  if (state.status === "missing") {
    return (
      <div className="flex flex-col gap-2 p-6">
        <p className="text-sm">
          Ce projet n&apos;existe pas dans ce navigateur.
        </p>
        <Link href="/" className="text-sm underline">
          Retour aux projets
        </Link>
      </div>
    );
  }

  return <Workspace project={state.project} update={update} />;
}

type Update = (op: (project: Project) => Project) => void;

const TOOLS = [
  { id: "roue", label: "Roue" },
  { id: "image", label: "Image" },
] as const;
type ToolId = (typeof TOOLS)[number]["id"];

/** Identifiant réservé de l'onglet Moodboard dans la barre (les onglets-palettes ont des UUID). */
const MOODBOARD = "moodboard";

function Workspace({ project, update }: { project: Project; update: Update }) {
  const [selectedId, setSelectedId] = useState<string>(project.tabs[0].id);
  const onMoodboard = selectedId === MOODBOARD;
  const [tool, setTool] = useState<ToolId>("roue");
  const [wheelSeed, setWheelSeed] = useState<WheelSeed | null>(null);
  const [valueMode, setValueMode] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [baseSwatchId, setBaseSwatchId] = useState<string | null>(null);
  const link: WheelLink = {
    highlightedId,
    onHighlight: setHighlightedId,
    baseSwatchId,
    onBaseSwatch: setBaseSwatchId,
    valueMode,
  };
  /** « Utiliser comme base » : ouvre la roue avec cette couleur comme base. */
  const openInWheel = (color: Rgba, swatchId: string | null = null) => {
    setWheelSeed((current) => ({
      point: rgbaToWheelPoint(color),
      id: (current?.id ?? 0) + 1,
    }));
    setBaseSwatchId(swatchId);
    setTool("roue");
  };
  /** « Reprendre dans la roue » : même harmonie, même angle que celle détectée sur l'image. */
  const openHarmony = (kind: HarmonyKind, point: WheelPoint) => {
    setWheelSeed((current) => ({ point, kind, id: (current?.id ?? 0) + 1 }));
    setBaseSwatchId(null);
    setTool("roue");
  };
  // Si l'onglet sélectionné a disparu (suppression), on retombe sur le premier.
  const activeTab =
    project.tabs.find((t) => t.id === selectedId) ?? project.tabs[0];

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-zinc-200 px-6 py-3">
        <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-900">
          ← Projets
        </Link>
        <EditableText
          label="Nom du projet"
          value={project.name}
          className="text-lg font-semibold"
          onCommit={(value) => update((p) => renameProject(p, value))}
        />
      </header>

      <TabBar
        tabs={project.tabs}
        activeId={onMoodboard ? MOODBOARD : activeTab.id}
        onSelect={setSelectedId}
        onAdd={() => {
          const { project: next, tab } = addTab(project);
          update(() => next);
          setSelectedId(tab.id);
        }}
        onRename={(tabId, name) => update((p) => renameTab(p, tabId, name))}
        onDuplicate={(tabId) => {
          const { project: next, tab } = duplicateTab(project, tabId);
          update(() => next);
          if (tab) setSelectedId(tab.id);
        }}
        onRemove={(tabId) => update((p) => removeTab(p, tabId))}
        onMove={(from, to) => update((p) => moveTab(p, from, to))}
        extra={
          <button
            type="button"
            role="tab"
            aria-selected={onMoodboard}
            onClick={() => setSelectedId(MOODBOARD)}
            className={`ml-2 flex h-8 items-center rounded-md border px-3 text-sm ${
              onMoodboard
                ? "border-zinc-900 bg-zinc-900 text-white"
                : "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            Moodboard
          </button>
        }
      />

      {onMoodboard ? (
        <MoodboardView
          project={project}
          update={update}
          valueMode={valueMode}
          onValueMode={setValueMode}
        />
      ) : (
        <section
          role="tabpanel"
          aria-label={activeTab.name}
          className="grid flex-1 grid-cols-1 gap-6 p-6 lg:grid-cols-2"
        >
          <aside
            aria-label="Outils"
            className="flex flex-col gap-4 lg:border-r lg:border-zinc-200 lg:pr-6"
          >
            <div className="flex items-center gap-2">
              <div
                role="tablist"
                aria-label="Outil"
                className="flex flex-1 gap-1 rounded-lg bg-zinc-100 p-1"
              >
                {TOOLS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tool === t.id}
                    onClick={() => setTool(t.id)}
                    className={`flex-1 rounded-md px-3 py-1 text-sm ${tool === t.id ? "bg-white font-medium shadow-sm" : "text-zinc-600"}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <Button
                size="sm"
                pressed={valueMode}
                title="Voir en valeurs : la roue, la palette et les images en niveaux de gris de valeur, comme une photo en noir et blanc"
                onClick={() => setValueMode(!valueMode)}
              >
                Noir &amp; blanc
              </Button>
            </div>
            {tool === "roue" ? (
              <WheelTool
                tabName={activeTab.name}
                swatches={activeTab.swatches}
                seed={wheelSeed}
                link={link}
                onAdd={(colors) =>
                  update((p) => addSwatches(p, activeTab.id, colors))
                }
              />
            ) : (
              <ImageTool
                project={project}
                tab={activeTab}
                update={update}
                valueMode={valueMode}
                onUseInWheel={openInWheel}
                onUseHarmony={openHarmony}
              />
            )}
          </aside>
          <div className="flex min-w-0 flex-col gap-6">
            <PaletteEditor
              tab={activeTab}
              update={update}
              link={link}
              onUseInWheel={openInWheel}
            />
            <ContrastViewer key={activeTab.id} tab={activeTab} />
          </div>
        </section>
      )}
    </div>
  );
}
