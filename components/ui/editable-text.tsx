"use client";

import { useState } from "react";

type Props = {
  value: string;
  onCommit: (value: string) => void;
  label: string;
  className?: string;
};

/** Texte qui devient un champ au clic. Entrée ou perte du focus valide, Échap annule. */
export function EditableText({ value, onCommit, label, className = "" }: Props) {
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <button
        type="button"
        title={`Renommer : ${label}`}
        className={`rounded px-1 text-left hover:bg-zinc-100 ${className}`}
        onClick={() => setDraft(value)}
      >
        {value}
      </button>
    );
  }

  const commit = () => {
    if (draft.trim() && draft.trim() !== value) onCommit(draft.trim());
    setDraft(null);
  };

  return (
    <input
      autoFocus
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setDraft(null);
      }}
      className={`rounded border border-zinc-300 px-1 ${className}`}
    />
  );
}
