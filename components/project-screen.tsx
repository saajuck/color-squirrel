"use client";

import Link from "next/link";
import { use } from "react";
import { EditableText } from "@/components/ui/editable-text";
import { useProject } from "@/hooks/use-project";
import { renameProject } from "@/lib/project-ops";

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

  const { project } = state;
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
    </div>
  );
}
