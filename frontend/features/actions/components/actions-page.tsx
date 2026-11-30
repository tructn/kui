import { useCallback, useState } from "react";

import { useClusterId, useNavigation } from "@/app/stores/navigation-store";
import { PageHeader } from "@/components/page-header";
import { ErrorState, LoadingText } from "@/components/query-states";

import type { AvailableDestination, ExecutorKind } from "../destinations";
import { useActions, useActionStatuses } from "../queries";
import type { Action } from "../types";
import { ActionsTable } from "./actions-table";
import { GettingStarted } from "./getting-started";
import { ManualSetupDialog } from "./manual-setup-dialog";
import { NewActionMenu } from "./new-action-menu";
import { NewActionSheet } from "./new-action-sheet";
import { RefreshActionsButton } from "./refresh-actions-button";
import { ExportActionsButton, ImportActionsButton } from "./share-buttons";

export function ActionsPage() {
  const clusterId = useClusterId();
  const navigate = useNavigation((s) => s.navigate);
  const actions = useActions(clusterId);
  const statuses = useActionStatuses(clusterId);
  const [creating, setCreating] = useState<ExecutorKind | null>(null);
  const statusOf = useCallback((id: string) => statuses.data?.find((s) => s.actionId === id), [statuses.data]);
  const list = actions.data ?? [];
  const create = (destination: AvailableDestination) => setCreating(destination.kind);
  const open = (action: Action) => navigate({ page: "action", actionId: action.id });

  return (
    <>
      <PageHeader
        title="Actions"
        description={actions.data ? `${list.length} action${list.length === 1 ? "" : "s"}` : undefined}
        actions={
          <>
            <RefreshActionsButton clusterId={clusterId} />
            {list.length > 0 && (
              <>
                <ImportActionsButton clusterId={clusterId} />
                <ExportActionsButton clusterId={clusterId} actionIds={list.map((a) => a.id)} label="Export all" />
                <NewActionMenu onSelect={create} />
              </>
            )}
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
        {actions.error && <ErrorState error={actions.error} onRetry={() => actions.refetch()} />}
        {actions.isPending && <LoadingText />}
        {actions.data && list.length === 0 && <GettingStarted clusterId={clusterId} onSelect={create} />}
        {list.length > 0 && <ActionsTable clusterId={clusterId} actions={list} statusOf={statusOf} onOpen={open} />}
      </div>

      <NewActionSheet clusterId={clusterId} kind={creating} onClose={() => setCreating(null)} />
      <ManualSetupDialog />
    </>
  );
}
