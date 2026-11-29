import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { usePanelWidths } from "@/app/stores/panel-width-store";
import { ResizeGrip } from "@/components/resize-grip";
import { useSuppressSelection } from "@/hooks/use-suppress-selection";
import { clampWidth } from "@/lib/split";
import { cn } from "@/lib/utils";

const KEY_STEP = 24;
/** Always leave the main area this much room, however wide the pane is dragged. */
const MAIN_MIN_WIDTH = 360;

interface ResizableSidePaneProps {
  /** Remembers the width under this id. */
  panelId: string;
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  /** Names the pane, e.g. "Fields". */
  label: string;
  className?: string;
  children: ReactNode;
}

/** A pane on the left of a page whose right edge drags (or arrow-keys) to resize; double-click resets it. */
export function ResizableSidePane({
  panelId,
  defaultWidth,
  minWidth,
  maxWidth,
  label,
  className,
  children,
}: ResizableSidePaneProps) {
  const pane = useRef<HTMLElement>(null);
  const saved = usePanelWidths((s) => s.widths[panelId]);
  const setWidth = usePanelWidths((s) => s.setWidth);
  const [dragging, setDragging] = useState(false);
  useSuppressSelection(dragging);

  const limit = (w: number) => {
    const left = pane.current?.getBoundingClientRect().left ?? 0;
    return clampWidth(w, minWidth, Math.min(maxWidth, window.innerWidth - left - MAIN_MIN_WIDTH));
  };
  const width = clampWidth(saved ?? defaultWidth, minWidth, maxWidth);

  function startDrag(e: PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  }

  function drag(e: PointerEvent<HTMLDivElement>) {
    const left = pane.current?.getBoundingClientRect().left;
    if (left !== undefined && e.currentTarget.hasPointerCapture(e.pointerId)) setWidth(panelId, limit(e.clientX - left));
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowLeft") setWidth(panelId, limit(width - KEY_STEP));
    else if (e.key === "ArrowRight") setWidth(panelId, limit(width + KEY_STEP));
    else return;
    e.preventDefault();
  }

  return (
    <aside ref={pane} aria-label={label} className={cn("relative flex shrink-0 flex-col border-r", className)} style={{ width }}>
      {children}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={`Resize ${label.toLowerCase()}`}
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        aria-valuenow={width}
        tabIndex={0}
        title="Drag to resize · double-click to reset"
        className="group absolute inset-y-0 -right-1.5 z-10 w-3 cursor-col-resize touch-none outline-none"
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onDoubleClick={() => setWidth(panelId, defaultWidth)}
        onKeyDown={onKeyDown}
      >
        <ResizeGrip orientation="vertical" />
      </div>
    </aside>
  );
}
