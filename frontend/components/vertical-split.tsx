import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { ResizeGrip } from "@/components/resize-grip";
import { useSuppressSelection } from "@/hooks/use-suppress-selection";
import { clampSplit } from "@/lib/split";
import { cn } from "@/lib/utils";

const KEY_STEP = 0.05;

interface VerticalSplitProps {
  top: ReactNode;
  bottom: ReactNode;
  /** Share of the height the top pane starts with. */
  initial?: number;
  /** Names the divider for assistive tech, e.g. "Resize executions and console". */
  label: string;
  /** Shrinks the bottom pane to its content and gives the top pane the rest; the divider is hidden. */
  bottomCollapsed?: boolean;
  className?: string;
}

/** Two stacked panes with a draggable, keyboard-operable divider that overlays the boundary between them instead of taking space. Each pane is a flex column that sizes its own scrolling content. */
export function VerticalSplit({ top, bottom, initial = 0.55, label, bottomCollapsed = false, className }: VerticalSplitProps) {
  const container = useRef<HTMLDivElement>(null);
  const [fraction, setFraction] = useState(() => clampSplit(initial));
  const [dragging, setDragging] = useState(false);
  useSuppressSelection(dragging);

  const dragTo = (clientY: number) => {
    const rect = container.current?.getBoundingClientRect();
    if (rect && rect.height > 0) setFraction(clampSplit((clientY - rect.top) / rect.height));
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const endDrag = () => setDragging(false);
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) dragTo(e.clientY);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowUp") setFraction((f) => clampSplit(f - KEY_STEP));
    else if (e.key === "ArrowDown") setFraction((f) => clampSplit(f + KEY_STEP));
    else return;
    e.preventDefault();
  };

  return (
    <div ref={container} className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex min-h-0 flex-col" style={{ flex: bottomCollapsed ? "1 1 0%" : `0 0 ${fraction * 100}%` }}>
        {top}
      </div>
      {!bottomCollapsed && (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(fraction * 100)}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={onKeyDown}
          className="group relative z-10 h-0 shrink-0 touch-none outline-none"
        >
          <div className="absolute inset-x-0 -top-1.5 h-3 cursor-row-resize" />
          <ResizeGrip orientation="horizontal" />
        </div>
      )}
      <div className={cn("flex min-h-0 flex-col", bottomCollapsed ? "shrink-0" : "flex-1")}>{bottom}</div>
    </div>
  );
}
