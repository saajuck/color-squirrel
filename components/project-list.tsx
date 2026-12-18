"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EditableText } from "@/components/ui/editable-text";
import { useProjects } from "@/hooks/use-projects";
import { createProject, renameProject } from "@/lib/project-ops";
import { store } from "@/lib/store";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

export function ProjectList() {
  const { projects, reload } = useProjects();
  const [name, setName] = useState("");

  async function create() {
    await store.saveProject(createProject(name));
    setName("");
    await reload();
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <input
          aria-label="Nom du nouveau projet"
          placeholder="Nom du nouveau projet"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-9 flex-1 rounded-md border border-zinc-300 px-3 text-sm"
        />
        <Button type="submit" variant="primary">
          Nouveau projet
        </Button>
      </form>

      {projects === null ? (
        <p className="text-sm text-zinc-500">Chargement…</p>
      ) : projects.length === 0 ? (
        <p className="text-sm text-zinc-500">Aucun projet pour l&apos;instant.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200">
          {projects.map((project) => (
            <li key={project.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <EditableText
                  label="Nom du projet"
                  value={project.name}
                  className="font-medium"
                  onCommit={async (value) => {
                    await store.saveProject(renameProject(project, value));
                    await reload();
                  }}
                />
                <span className="px-1 text-xs text-zinc-500">
                  {project.tabs.length} onglet{project.tabs.length > 1 ? "s" : ""} · modifié le{" "}
                  {dateFormat.format(project.updatedAt)}
                </span>
              </div>
              <Link
                href={`/projets/${project.id}`}
                className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700"
              >
                Ouvrir
              </Link>
              <Button
                variant="danger"
                onClick={async () => {
                  if (!confirm(`Supprimer « ${project.name} » et ses images ? C'est définitif.`)) return;
                  await store.deleteProject(project.id);
                  await reload();
                }}
              >
                Supprimer
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
