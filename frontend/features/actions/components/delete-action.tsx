import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";

import type { Action } from "../types";
import { DeleteActionDialog } from "./delete-action-dialog";

interface DeleteActionProps {
  clusterId: string;
  action: Action;
  /** A running function still reads the Action, so it can't be deleted until stopped. */
  locked: boolean;
  onDeleted: () => void;
}

export function DeleteAction({ clusterId, action, locked, onDeleted }: DeleteActionProps) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        aria-label={`Delete ${action.name}`}
        title={locked ? "Stop the function to delete" : undefined}
        disabled={locked}
        onClick={() => setConfirming(true)}
      >
        <HugeiconsIcon icon={icons.delete} /> Delete
      </Button>
      <DeleteActionDialog
        clusterId={clusterId}
        action={action}
        open={confirming}
        onOpenChange={setConfirming}
        onDeleted={onDeleted}
      />
    </>
  );
}
