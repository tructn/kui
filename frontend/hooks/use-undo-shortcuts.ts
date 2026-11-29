import { useEffect, useRef } from "react";

import { undoAction } from "@/lib/undo-keys";

import { isEditable } from "./use-shortcut";

/**
 * Undo and redo on ⌘Z / ⇧⌘Z (Ctrl on Windows and Linux). Text fields keep their own undo,
 * so the keys only count when the user isn't typing.
 */
export function useUndoShortcuts(onUndo: () => void, onRedo: () => void) {
  const latest = useRef({ onUndo, onRedo });
  useEffect(() => {
    latest.current = { onUndo, onRedo };
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditable(event.target)) return;
      const action = undoAction(event);
      if (!action) return;
      event.preventDefault();
      if (action === "undo") latest.current.onUndo();
      else latest.current.onRedo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
