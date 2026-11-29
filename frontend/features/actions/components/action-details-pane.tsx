import { HugeiconsIcon } from "@hugeicons/react";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { toast } from "sonner";

import { usePanelWidths } from "@/app/stores/panel-width-store";
import { LoadingText } from "@/components/query-states";
import { ResizeGrip } from "@/components/resize-grip";
import { useSuppressSelection } from "@/hooks/use-suppress-selection";
import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import { destinationOf } from "../destinations";
import type { PaneTabId, PaneTabsState } from "../pane-tabs";
import { useActionHistory, useExecution } from "../queries";
import type { Action } from "../types";
import { ActionEditorForm } from "./action-editor-form";
import { DestinationIcon } from "./destination-icon";
import { ExecutionView } from "./execution-view";

const PANE_ID = "action-details";
const DEFAULT_WIDTH = 416;
const MIN_WIDTH = 320;
const KEY_STEP = 24;
/** Space the executions and console keep on the left, so the pane can't swallow them. */
const MIN_MAIN_WIDTH = 360;

function clampWidth(width: number): number {
  const max = Math.max(MIN_WIDTH, window.innerWidth - MIN_MAIN_WIDTH);
  return Math.round(Math.min(Math.max(width, MIN_WIDTH), max));
}

interface ActionDetailsPaneProps {
  clusterId: string;
  action: Action;
  /** Settings can't change under a running function, so the form is locked. */
  locked: boolean;
  tabs: PaneTabsState;
  collapsed: boolean;
  onSelect: (tab: PaneTabId) => void;
  onClose: (executionId: number) => void;
  onToggle: () => void;
}

/** Tabbed pane beside the console: the Action's settings plus any executions the user opened. */
export function ActionDetailsPane({
  clusterId,
  action,
  locked,
  tabs,
  collapsed,
  onSelect,
  onClose,
  onToggle,
}: ActionDetailsPaneProps) {
  const history = useActionHistory(action.id, locked);
  const saved = usePanelWidths((s) => s.widths[PANE_ID]);
  const setWidth = usePanelWidths((s) => s.setWidth);
  const [dragging, setDragging] = useState(false);
  const width = clampWidth(saved ?? DEFAULT_WIDTH);
  useSuppressSelection(dragging);
  const tablist = useRef<HTMLDivElement>(null);
  const order: PaneTabId[] = ["details", ...tabs.executions];
  const labels = new Map(history.data?.map((row) => [row.id, `${row.partition}@${row.offset}`]));
  const labelOf = (tab: PaneTabId) => (tab === "details" ? "Details" : (labels.get(tab) ?? `#${tab}`));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    const next = (order.indexOf(tabs.active) + step + order.length) % order.length;
    onSelect(order[next] ?? "details");
    tablist.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
    e.preventDefault();
  };

  return (
    <aside
      aria-label="Side pane"
      style={{ "--pane-width": `${width}px` } as CSSProperties}
      className={cn(
        "relative flex shrink-0 flex-col border-t lg:border-t-0 lg:border-l",
        collapsed ? "lg:w-10" : "max-h-[28rem] lg:max-h-none lg:w-(--pane-width)",
      )}
    >
      {!collapsed && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize side pane"
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={clampWidth(Infinity)}
          aria-valuenow={width}
          tabIndex={0}
          title="Drag to resize · double-click to reset"
          onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) setWidth(PANE_ID, clampWidth(window.innerWidth - e.clientX));
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onDoubleClick={() => setWidth(PANE_ID, DEFAULT_WIDTH)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setWidth(PANE_ID, clampWidth(width + KEY_STEP));
            else if (e.key === "ArrowRight") setWidth(PANE_ID, clampWidth(width - KEY_STEP));
            else return;
            e.preventDefault();
          }}
          className="group absolute inset-y-0 -left-1.5 z-10 hidden w-3 cursor-col-resize touch-none outline-none lg:block"
        >
          <ResizeGrip orientation="vertical" />
        </div>
      )}
      {collapsed ? (
        <div className="flex items-center gap-2 p-1.5 lg:flex-col">
          <ToggleButton collapsed onToggle={onToggle} />
          <button
            type="button"
            onClick={onToggle}
            className="rounded px-1 py-1 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring lg:[writing-mode:vertical-rl]"
          >
            {labelOf(tabs.active)}
          </button>
        </div>
      ) : (
        <div className="flex h-10 shrink-0 items-stretch border-b bg-muted/30">
          <div
            ref={tablist}
            role="tablist"
            aria-label="Side pane tabs"
            onKeyDown={onKeyDown}
            className="flex min-w-0 flex-1 overflow-x-auto"
          >
            {order.map((tab) => (
              <PaneTab
                key={tab}
                label={labelOf(tab)}
                mono={tab !== "details"}
                active={tab === tabs.active}
                onSelect={() => onSelect(tab)}
                onClose={tab === "details" ? undefined : () => onClose(tab)}
              />
            ))}
          </div>
          <div className="flex items-center px-1.5">
            <ToggleButton collapsed={false} onToggle={onToggle} />
          </div>
        </div>
      )}

      {/* Mounted even when hidden: switching tabs or collapsing must not discard unsaved edits. */}
      <div
        role="tabpanel"
        aria-label="Details"
        className={cn("min-h-0 flex-1 flex-col", !collapsed && tabs.active === "details" ? "flex" : "hidden")}
      >
        <DetailsForm clusterId={clusterId} action={action} locked={locked} />
      </div>
      {!collapsed && tabs.active !== "details" && (
        <div role="tabpanel" aria-label={`Execution ${labelOf(tabs.active)}`} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <ExecutionPanel actionId={action.id} executionId={tabs.active} />
        </div>
      )}
    </aside>
  );
}

function ToggleButton({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const label = collapsed ? "Expand side pane" : "Collapse side pane";
  return (
    <Button variant="ghost" size="icon-xs" aria-label={label} title={label} aria-expanded={!collapsed} onClick={onToggle}>
      <HugeiconsIcon icon={icons.toggleDetails} />
    </Button>
  );
}

interface PaneTabProps {
  label: string;
  mono: boolean;
  active: boolean;
  onSelect: () => void;
  onClose?: () => void;
}

function PaneTab({ label, mono, active, onSelect, onClose }: PaneTabProps) {
  return (
    <div
      role="presentation"
      className={cn(
        "relative flex shrink-0 items-center border-r text-xs",
        active ? "bg-background text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {active && <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-primary" />}
      <button
        type="button"
        role="tab"
        aria-selected={active}
        tabIndex={active ? 0 : -1}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (onClose && e.key === "Delete") onClose();
        }}
        className={cn(
          "h-full px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          mono ? "pr-1 font-mono" : "font-medium",
        )}
      >
        {mono && <span className="mr-1 font-sans text-muted-foreground">Run</span>}
        {label}
      </button>
      {onClose && (
        <button
          type="button"
          aria-label={`Close run ${label}`}
          tabIndex={-1}
          onClick={onClose}
          className="mr-1.5 rounded p-0.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <HugeiconsIcon icon={icons.close} className="size-3" />
        </button>
      )}
    </div>
  );
}

function DetailsForm({
  clusterId,
  action,
  locked,
}: Pick<ActionDetailsPaneProps, "clusterId" | "action" | "locked">) {
  const destination = destinationOf(action.executor);
  return (
    <ActionEditorForm
      // A different Action starts a fresh draft instead of inheriting the last one's edits.
      key={action.id}
      clusterId={clusterId}
      action={action}
      kind={action.executor.kind}
      locked={locked}
      onSaved={() => toast.success("Saved")}
      header={
        <div className="flex h-14 shrink-0 items-center gap-3 border-b px-5">
          <DestinationIcon id={destination.id} size="sm" />
          <div className="flex min-w-0 flex-col">
            <h2 className="text-sm font-medium">Action settings</h2>
            <span className="truncate text-xs text-muted-foreground">
              {destination.title} · {destination.runtime}
            </span>
          </div>
        </div>
      }
    />
  );
}

function ExecutionPanel({ actionId, executionId }: { actionId: string; executionId: number }) {
  const execution = useExecution(actionId, executionId);
  const detail = execution.data;
  if (execution.isPending) return <LoadingText />;
  if (!detail) return <p className="p-4 text-sm text-muted-foreground">This execution is no longer in the history.</p>;
  return <ExecutionView detail={detail} />;
}
