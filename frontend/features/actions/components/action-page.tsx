import { useState } from "react";

import { useClusterId, useNavigation } from "@/app/stores/navigation-store";
import { ErrorBoundary } from "@/components/error-boundary";
import { PageHeader } from "@/components/page-header";
import { ErrorState, LoadingText } from "@/components/query-states";
import { icons } from "@/lib/icons";

import { INITIAL_PANE_TABS, closeAllExecutions, closeExecution, openExecution, selectTab } from "../pane-tabs";
import { isActive } from "../draft";
import { useActions, useActionStatuses } from "../queries";
import type { Action } from "../types";
import { ActionDetailsPane } from "./action-details-pane";
import { DeleteAction } from "./delete-action";
import { ExecutionsPanel } from "./executions-panel";
import { LambdaControls } from "./lambda-controls";
import { ManualSetupDialog } from "./manual-setup-dialog";
import { ExportActionsButton } from "./share-buttons";
import { RunStateBadge } from "./status-badges";

/** One Action: the executions of the messages sent to its function. */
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
  const run = useActionStatuses(clusterId).data?.find((s) => s.actionId === action.id)?.state;
  const running = run != null && isActive(run);
  const [tabs, setTabs] = useState(INITIAL_PANE_TABS);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      <PageHeader
        crumbs={crumbs}
        title={
          <span className="flex items-center gap-2">
            {action.name}
            <RunStateBadge state={run} />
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
            <LambdaControls action={action} />
          </>
        }
      />
      {/* Outside the header, so Delete and Stop stay reachable when the body fails to render. */}
      <ErrorBoundary>
        <div className="flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row lg:overflow-hidden">
          <div className="flex min-w-0 flex-1 flex-col p-4 max-lg:h-[40rem] max-lg:flex-none">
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
          </div>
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
      <ManualSetupDialog />
    </>
  );
}
