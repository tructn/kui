import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import { useActionStatuses, useFunctionRunning, useSendToAction } from "../queries";
import { isActive } from "../draft";
import { destinationOf } from "../destinations";
import { DestinationIcon } from "./destination-icon";
import type { Action } from "../types";

interface SendToActionButtonProps {
  clusterId: string;
  /** The Actions that read this message's topic. */
  actions: Action[];
  message: { partition: number; offset: number };
  /** `row`: an icon in a message-table row. `panel`: a labelled button, for the message side panel. */
  variant?: "row" | "panel";
}

// Grey like the other row icons; red only on the hovered row (`group/row` is the message table's row)
// or while its menu is open.
const TRIGGER_BUTTON = cn(
  "text-muted-foreground [&_svg]:size-(--text-code) hover:bg-red-500/15 hover:text-red-700 dark:hover:text-red-400",
  "group-hover/row:text-red-600 dark:group-hover/row:text-red-500",
  "data-[state=open]:bg-red-500/15 data-[state=open]:text-red-600 dark:data-[state=open]:text-red-500",
);

/** Pick a lambda and push this one message into it, to step through it in a debugger. */
export function SendToActionButton({ clusterId, actions, message, variant = "row" }: SendToActionButtonProps) {
  const send = useSendToAction(clusterId);
  const { partition, offset } = message;
  const icon = send.isPending ? <Spinner /> : <icons.sendToAction />;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "row" ? (
          <Button
            variant="ghost"
            size="icon-xs"
            className={TRIGGER_BUTTON}
            aria-busy={send.isPending}
            aria-label={`Trigger a lambda with partition ${partition}, offset ${offset}`}
            title="Trigger a lambda with this message"
          >
            {icon}
          </Button>
        ) : (
          <Button variant="outline" size="sm" aria-busy={send.isPending}>
            {icon} Trigger lambda
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={variant === "row" ? "right" : "bottom"}
        align="start"
        className="min-w-52"
      >
        <DropdownMenuLabel className="text-xs text-muted-foreground">Trigger lambda</DropdownMenuLabel>
        {actions.map((action) => (
          <DebugMenuItem
            key={action.id}
            clusterId={clusterId}
            action={action}
            onSend={() => send.mutate({ action, partition, offset })}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DebugMenuItem({ clusterId, action, onSend }: { clusterId: string; action: Action; onSend: () => void }) {
  const running = useFunctionRunning(action.id);
  const streaming = useActionStatuses(clusterId).data?.some((s) => s.actionId === action.id && isActive(s.state));
  const hint = !running ? "Start it first" : streaming ? "Stops the stream" : null;
  return (
    <DropdownMenuItem disabled={!running} onSelect={onSend}>
      <DestinationIcon id={destinationOf(action.executor).id} size="sm" />
      <div className="flex min-w-0 flex-col">
        <span className="truncate">{action.name}</span>
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </div>
    </DropdownMenuItem>
  );
}
