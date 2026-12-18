"use client";

import { useCallback, useEffect, useState } from "react";
import type { Project } from "@/lib/model";
import { store } from "@/lib/store";

/** Liste des projets, rechargée après chaque modification. */
export function useProjects() {
  const [projects, setProjects] = useState<Project[] | null>(null);

  const reload = useCallback(async () => {
    setProjects(await store.listProjects());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void store.listProjects().then((list) => {
      if (!cancelled) setProjects(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return { projects, reload };
}
