import { toast } from "sonner";

import { destinationOf } from "../destinations";
import type { Action } from "../types";
import { ActionEditorForm } from "./action-editor-form";
import { ActionIcon } from "./destination-icon";
import { TestToolSection } from "./test-tool-section";

interface DetailsFormProps {
  clusterId: string;
  action: Action;
  locked: boolean;
}

/** The Action's settings, edited in place beside the console. */
export function DetailsForm({ clusterId, action, locked }: DetailsFormProps) {
  const destination = destinationOf(action.executor);
  return (
    <ActionEditorForm
      // A different Action starts a fresh draft instead of inheriting the last one's edits.
      key={action.id}
      clusterId={clusterId}
      action={action}
      kind={action.executor.kind}
      locked={locked}
      extraSections={<TestToolSection action={action} locked={locked} />}
      onSaved={() => toast.success("Saved")}
      header={
        <div className="flex h-14 shrink-0 items-center gap-3 border-b px-5">
          <ActionIcon action={action} size="sm" />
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
