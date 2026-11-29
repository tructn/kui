import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DndContextProps,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useState } from "react";

import type { ChartField, Shelf } from "./spec";

const SHELVES: readonly string[] = ["x", "y", "series"] satisfies Shelf[];

function isShelf(id: unknown): id is Shelf {
  return typeof id === "string" && SHELVES.includes(id);
}

function asField(data: Record<string, unknown> | undefined): ChartField | null {
  const field = data?.field;
  if (typeof field !== "object" || field === null) return null;
  return "path" in field && "kind" in field ? (field as ChartField) : null;
}

/** Drag a field from the list onto a shelf. Spread `contextProps` on the `DndContext`. */
export function useFieldDrag(onDrop: (shelf: Shelf, field: ChartField) => void) {
  const [dragging, setDragging] = useState<ChartField | null>(null);
  const sensors = useSensors(
    // A few pixels of movement before dragging starts, so clicking the + menu never drags.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor),
  );

  const contextProps: Pick<DndContextProps, "sensors" | "onDragStart" | "onDragEnd" | "onDragCancel"> = {
    sensors,
    onDragStart: (event: DragStartEvent) => setDragging(asField(event.active.data.current)),
    onDragEnd: (event: DragEndEvent) => {
      setDragging(null);
      const field = asField(event.active.data.current);
      const shelf = event.over?.id;
      if (field && isShelf(shelf)) onDrop(shelf, field);
    },
    onDragCancel: () => setDragging(null),
  };

  return { dragging, contextProps };
}
