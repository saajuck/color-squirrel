"use client";

import Link from "next/link";
import { use, useState } from "react";
import { ContrastViewer } from "@/components/contrast-viewer";
import { ImageTool } from "@/components/image-tool";
import { MoodboardView } from "@/components/moodboard-view";
import { PaletteEditor } from "@/components/palette-editor";
import { TabBar } from "@/components/tab-bar";
import { WheelTool, type WheelSeed } from "@/components/wheel-tool";
import { EditableText } from "@/components/ui/editable-text";
import { useProject } from "@/hooks/use-project";
import type { Project, Rgba } from "@/lib/model";
import { addTab, duplicateTab, moveTab, removeTab, renameProject, renameTab } from "@/lib/project-ops";
import { addSwatches } from "@/lib/swatch-ops";

export function ProjectScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { state, update } = useProject(id);

  if (state.status === "loading") return <p className="p-6 text-sm text-zinc-500">Chargement…</p>;
  if (state.status === "missing") {
    return (
      <div className="flex flex-col gap-2 p-6">
        <p className="text-sm">Ce projet n&apos;existe pas dans ce navigateur.</p>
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
  /** « Partir de cette couleur » : ouvre la roue avec cette couleur comme base. */
  const openInWheel = (color: Rgba) => {
    setWheelSeed((current) => ({ color, id: (current?.id ?? 0) + 1 }));
    setTool("roue");
  };
  // Si l'onglet sélectionné a disparu (suppression), on retombe sur le premier.
  const activeTab = project.tabs.find((t) => t.id === selectedId) ?? project.tabs[0];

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
              onMoodboard ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            Moodboard
          </button>
        }
      />

      {onMoodboard ? (
        <MoodboardView project={project} update={update} />
      ) : (
        <section
          role="tabpanel"
          aria-label={activeTab.name}
          className="grid flex-1 grid-cols-1 gap-6 p-6 lg:grid-cols-2"
        >
          <aside aria-label="Outils" className="flex flex-col gap-4 lg:border-r lg:border-zinc-200 lg:pr-6">
            <div role="tablist" aria-label="Outil" className="flex gap-1 rounded-lg bg-zinc-100 p-1">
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
            {tool === "roue" ? (
              <WheelTool
                tabName={activeTab.name}
                swatches={activeTab.swatches}
                seed={wheelSeed}
                onAdd={(colors) => update((p) => addSwatches(p, activeTab.id, colors))}
              />
            ) : (
              <ImageTool project={project} tab={activeTab} update={update} onUseInWheel={openInWheel} />
            )}
          </aside>
          <div className="flex min-w-0 flex-col gap-6">
            <PaletteEditor tab={activeTab} update={update} onUseInWheel={openInWheel} />
            <ContrastViewer key={activeTab.id} tab={activeTab} />
          </div>
        </section>
      )}
    </div>
  );
}
