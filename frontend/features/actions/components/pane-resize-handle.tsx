import { useState, type PointerEvent } from "react";

import { ResizeGrip } from "@/components/resize-grip";
import { useSuppressSelection } from "@/hooks/use-suppress-selection";

import { clampPaneWidth, DEFAULT_PANE_WIDTH, MIN_PANE_WIDTH, PANE_KEY_STEP } from "../pane-width";

interface PaneResizeHandleProps {
  width: number;
  onWidthChange: (width: number) => void;
}

/** The pane's left edge: drag it, or use the arrow keys, to resize; double-click resets. */
export function PaneResizeHandle({ width, onWidthChange }: PaneResizeHandleProps) {
  const [dragging, setDragging] = useState(false);
  useSuppressSelection(dragging);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize side pane"
      aria-valuemin={MIN_PANE_WIDTH}
      aria-valuemax={clampPaneWidth(Infinity, window.innerWidth)}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          onWidthChange(clampPaneWidth(window.innerWidth - e.clientX, window.innerWidth));
        }
      }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onDoubleClick={() => onWidthChange(DEFAULT_PANE_WIDTH)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onWidthChange(clampPaneWidth(width + PANE_KEY_STEP, window.innerWidth));
        else if (e.key === "ArrowRight") onWidthChange(clampPaneWidth(width - PANE_KEY_STEP, window.innerWidth));
        else return;
        e.preventDefault();
      }}
      className="group absolute inset-y-0 -left-1.5 z-10 hidden w-3 cursor-col-resize touch-none outline-none lg:block"
    >
      <ResizeGrip orientation="vertical" />
    </div>
  );
}
