import { useState } from "react";

import { useClusterId, useNavigation } from "@/app/stores/navigation-store";
import { ErrorBoundary } from "@/components/error-boundary";
import { PageHeader } from "@/components/page-header";
import { ErrorState, LoadingText } from "@/components/query-states";
import { VerticalSplit } from "@/components/vertical-split";
import { icons } from "@/lib/icons";

import { startBlocker } from "../functions";
import { INITIAL_PANE_TABS, closeAllExecutions, closeExecution, openExecution, selectTab } from "../pane-tabs";
import { isFunctionActive, useActions, useFunctionOutput, useFunctionProject } from "../queries";
import type { Action } from "../types";
import { ActionDetailsPane } from "./action-details-pane";
import { DeleteAction } from "./delete-action";
import { ExecutionsPanel } from "./executions-panel";
import { ConsoleToggleButton } from "./console-toggle-button";
import { FunctionConsole } from "./function-console";
import { LambdaControls } from "./lambda-controls";
import { PanelFrame } from "./panel-frame";
import { ExportActionsButton } from "./share-buttons";
import { FunctionStateBadge } from "./status-badges";

/** One Action: its function's console and the executions of the messages sent to it. */
export function ActionPage({ actionId }: { actionId: string }) {
  const clusterId = useClusterId();
  const navigate = useNavigation((s) => s.navigate);
  const actions = useActions(clusterId);
  const action = actions.data?.find((a) => a.id === actionId);
  const crumbs = [{ label: "Actions", onSelect: () => navigate({ page: "actions" }) }];

  if (!action) {
    return (
      <>
        <PageHeader crumbs={crumbs} title="Action" />
        <div className="p-4">
          {actions.error && <ErrorState error={actions.error} onRetry={() => actions.refetch()} />}
          {actions.isPending && <LoadingText />}
          {actions.data && <p className="text-sm text-muted-foreground">This action no longer exists.</p>}
        </div>
      </>
    );
  }
  return <LoadedActionPage key={action.id} clusterId={clusterId} action={action} crumbs={crumbs} />;
}

interface LoadedActionPageProps {
  clusterId: string;
  action: Action;
  crumbs: { label: string; onSelect: () => void }[];
}

function LoadedActionPage({ clusterId, action, crumbs }: LoadedActionPageProps) {
  const navigate = useNavigation((s) => s.navigate);
  const output = useFunctionOutput(action.id);
  const project = useFunctionProject(action.id);
  const running = isFunctionActive(output.data?.state);
  const [tabs, setTabs] = useState(INITIAL_PANE_TABS);
  const [collapsed, setCollapsed] = useState(false);
  const [consoleCollapsed, setConsoleCollapsed] = useState(false);
  const blocker = project.data ? startBlocker(project.data.launch) : "Open the function's folder in the settings";

  return (
    <>
      <PageHeader
        crumbs={crumbs}
        title={
          <span className="flex items-center gap-2">
            {action.name}
            <FunctionStateBadge state={output.data?.state} />
          </span>
        }
        description={
          <span className="flex items-center gap-1.5 font-mono">
            {action.source.topic}
            <icons.flowsTo className="size-3" aria-label="invokes" />
            {action.executor.functionName}
          </span>
        }
        actions={
          <>
            <DeleteAction
              clusterId={clusterId}
              action={action}
              locked={running}
              onDeleted={() => navigate({ page: "actions" })}
            />
            <ExportActionsButton clusterId={clusterId} actionIds={[action.id]} />
            <LambdaControls action={action} blocker={running ? null : blocker} />
          </>
        }
      />
      {/* Outside the header, so Delete and Stop stay reachable when the body fails to render. */}
      <ErrorBoundary>
        <div className="flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row lg:overflow-hidden">
          <VerticalSplit
            label="Resize executions and console"
            bottomCollapsed={consoleCollapsed}
            className="min-w-0 flex-1 gap-2 p-4 max-lg:h-[40rem] max-lg:flex-none"
            top={
              <ExecutionsPanel
                action={action}
                live={running}
                openId={tabs.active === "details" ? null : tabs.active}
                onOpen={(id) => {
                  setTabs(openExecution(id));
                  setCollapsed(false);
                }}
                onCleared={() => setTabs(closeAllExecutions)}
              />
            }
            bottom={
              <PanelFrame
                title="Console"
                icon={icons.console}
                className={consoleCollapsed ? undefined : "flex-1"}
                collapsed={consoleCollapsed}
                meta={<FunctionStateBadge state={output.data?.state} />}
                actions={
                  <ConsoleToggleButton collapsed={consoleCollapsed} onToggle={() => setConsoleCollapsed((c) => !c)} />
                }
              >
                <FunctionConsole output={output.data} className="flex-1 rounded-none border-0" />
              </PanelFrame>
            }
          />
          <ActionDetailsPane
            clusterId={clusterId}
            action={action}
            locked={running}
            tabs={tabs}
            collapsed={collapsed}
            onSelect={(tab) => {
              setTabs((t) => selectTab(t, tab));
            }}
            onClose={(id) => setTabs((t) => closeExecution(t, id))}
            onToggle={() => setCollapsed((c) => !c)}
          />
        </div>
      </ErrorBoundary>
    </>
  );
}
