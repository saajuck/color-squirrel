"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, type SortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

type ListProps = {
  ids: string[];
  strategy: SortingStrategy;
  onMove: (fromId: string, toId: string) => void;
  children: ReactNode;
};

/** Liste réordonnable à la souris et au clavier (espace pour saisir, flèches, espace pour poser). */
export function SortableList({ ids, strategy, onMove, children }: ListProps) {
  const sensors = useSensors(
    // Une distance minimale laisse passer les clics simples sur les éléments.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id) onMove(String(active.id), String(over.id));
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={strategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

type NodeProps = { ref: (node: HTMLElement | null) => void; style: CSSProperties };
type HandleProps = HTMLAttributes<HTMLElement>;

type ItemProps = {
  id: string;
  disabled?: boolean;
  /**
   * `node` va sur l'élément qui bouge, `handle` sur ce qu'on saisit (le même élément, ou une poignée
   * dédiée quand l'élément contient des champs : sinon la barre d'espace d'un champ lancerait le déplacement).
   */
  children: (props: { node: NodeProps; handle: HandleProps; isDragging: boolean }) => ReactNode;
};

export function SortableItem({ id, disabled, children }: ItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  // On garde le rôle propre de l'élément (onglet, bouton…) au lieu du role="button" générique.
  const { role: _role, ...a11y } = attributes;
  void _role;
  return children({
    node: {
      ref: setNodeRef,
      style: { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined },
    },
    handle: { ...a11y, ...listeners },
    isDragging,
  });
}
