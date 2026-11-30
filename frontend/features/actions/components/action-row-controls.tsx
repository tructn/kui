import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { icons } from "@/lib/icons";

import { isActive } from "../draft";
import { isFunctionActive, useFunctionOutput } from "../queries";
import type { Action, RunStatus } from "../types";
import { DeleteActionDialog } from "./delete-action-dialog";
import { LambdaControls } from "./lambda-controls";

interface ActionRowControlsProps {
  action: Action;
  status: RunStatus | undefined;
}

/** Start or Stop, with the rarer, destructive Delete behind a menu. */
export function ActionRowControls({ action, status }: ActionRowControlsProps) {
  const output = useFunctionOutput(action.id);
  const [confirming, setConfirming] = useState(false);
  const functionRunning = isFunctionActive(output.data?.state);
  // The same test LambdaControls uses to pick Stop, so both halves share a look.
  const running = functionRunning || (status != null && isActive(status.state));

  return (
    <>
      {/* Buttons clip their fill inside a transparent border, which would show as a gap between the halves. */}
      <ButtonGroup className="[&>*:not(:last-child)]:border-r-0">
        <LambdaControls action={action} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              variant={running ? "outline" : "default"}
              // Reads as the trailing chevron of one button, like "New action".
              className="pr-2 pl-0.5"
              aria-label={`More actions for ${action.name}`}
            >
              <icons.chevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {/* A running function still reads the Action, so it can't be deleted until stopped. */}
            <DropdownMenuItem variant="destructive" disabled={functionRunning} onSelect={() => setConfirming(true)}>
              <icons.delete /> {functionRunning ? "Stop the function to delete" : "Delete"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </ButtonGroup>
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
