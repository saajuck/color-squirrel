"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "@/lib/model";
import { store } from "@/lib/store";

type State = { status: "loading" } | { status: "missing" } | { status: "ready"; project: Project };

/**
 * Charge un projet et expose `update`, qui applique une opération pure puis enregistre.
 * L'état local est mis à jour tout de suite ; les écritures sont faites dans l'ordre.
 */
export function useProject(id: string) {
  const [state, setState] = useState<State>({ status: "loading" });
  const current = useRef<Project | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    void store.getProject(id).then((project) => {
      if (cancelled) return;
      current.current = project ?? null;
      setState(project ? { status: "ready", project } : { status: "missing" });
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const update = useCallback((op: (project: Project) => Project) => {
    const before = current.current;
    if (!before) return;
    const after = op(before);
    if (after === before) return;
    current.current = after;
    setState({ status: "ready", project: after });
    queue.current = queue.current.then(() => store.saveProject(after));
  }, []);

  return { state, update };
}
