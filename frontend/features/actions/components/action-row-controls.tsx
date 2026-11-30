import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { icons } from "@/lib/icons";

import { isActive } from "../draft";
import type { Action, RunStatus } from "../types";
import { DeleteActionDialog } from "./delete-action-dialog";

interface ActionRowControlsProps {
  action: Action;
  status: RunStatus | undefined;
}

/** Streaming starts only on the action's own page; the row offers just the destructive Delete, behind a menu. */
export function ActionRowControls({ action, status }: ActionRowControlsProps) {
  const [confirming, setConfirming] = useState(false);
  const running = status != null && isActive(status.state);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" aria-label={`Action menu for ${action.name}`}>
            Action <icons.chevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {/* A running Action is still reading the topic, so it can't be deleted until stopped. */}
          <DropdownMenuItem variant="destructive" disabled={running} onSelect={() => setConfirming(true)}>
            <icons.delete /> {running ? "Stop to delete" : "Delete"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteActionDialog
        clusterId={action.clusterId}
        action={action}
        open={confirming}
        onOpenChange={setConfirming}
        onDeleted={() => {}}
      />
    </>
  );
}
