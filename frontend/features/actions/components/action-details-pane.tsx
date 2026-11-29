import { useRef, type CSSProperties, type KeyboardEvent } from "react";

import { usePanelWidths } from "@/app/stores/panel-width-store";
import { cn } from "@/lib/utils";

import type { PaneTabId, PaneTabsState } from "../pane-tabs";
import { clampPaneWidth, DEFAULT_PANE_WIDTH } from "../pane-width";
import { useActionHistory } from "../queries";
import type { Action } from "../types";
import { DetailsForm } from "./details-form";
import { ExecutionPanel } from "./execution-panel";
import { PaneResizeHandle } from "./pane-resize-handle";
import { PaneTab } from "./pane-tab";
import { PaneToggleButton } from "./pane-toggle-button";

const PANE_ID = "action-details";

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
  const width = clampPaneWidth(saved ?? DEFAULT_PANE_WIDTH, window.innerWidth);
  const tablist = useRef<HTMLDivElement>(null);
  const order: PaneTabId[] = ["details", ...tabs.executions];
  const labels = new Map(history.data?.map((row) => [row.id, `${row.partition}@${row.offset}`]));
  const labelOf = (tab: PaneTabId) => (tab === "details" ? "Details" : labels.get(tab) ?? `#${tab}`);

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
        collapsed ? "lg:w-10" : "max-h-[28rem] lg:max-h-none lg:w-(--pane-width)"
      )}
    >
      {!collapsed && <PaneResizeHandle width={width} onWidthChange={(w) => setWidth(PANE_ID, w)} />}
      {collapsed ? (
        <div className="flex items-center gap-2 p-1.5 lg:flex-col">
          <PaneToggleButton collapsed onToggle={onToggle} />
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
            <PaneToggleButton collapsed={false} onToggle={onToggle} />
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
        <div
          role="tabpanel"
          aria-label={`Execution ${labelOf(tabs.active)}`}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          <ExecutionPanel actionId={action.id} executionId={tabs.active} />
        </div>
      )}
    </aside>
  );
}
