import type { ComponentProps } from "react";

import { TableCell, TableRow } from "@/components/ui/table";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

import { useFunctionOutput } from "../queries";
import type { Action, RunStatus } from "../types";
import { ActionIcon } from "./destination-icon";
import { LambdaControls } from "./lambda-controls";
import { FunctionStateBadge } from "./status-badges";

interface ActionRowProps {
  action: Action;
  status: RunStatus | undefined;
  rowProps: ComponentProps<typeof TableRow>;
}

export function ActionRow({ action, status, rowProps }: ActionRowProps) {
  const output = useFunctionOutput(action.id);
  const failed = status?.failed ?? 0;
  return (
    <TableRow {...rowProps}>
      <TableCell>
        <div className="flex min-w-0 items-center gap-2">
          <ActionIcon action={action} size="sm" />
          {/* The row is the keyboard target, so the name only takes clicks. */}
          <button type="button" tabIndex={-1} className="truncate text-left font-medium hover:underline">
            {action.name}
          </button>
        </div>
      </TableCell>
      <TableCell>
        <FunctionStateBadge state={output.data?.state} />
      </TableCell>
      <TableCell className="truncate font-mono text-muted-foreground">{action.source.topic}</TableCell>
      <TableCell className="truncate font-mono text-muted-foreground">{action.executor.functionName}</TableCell>
      <TableCell className="text-right font-mono tabular-nums">{formatNumber(status?.processed ?? 0)}</TableCell>
      <TableCell
        className={cn("text-right font-mono tabular-nums", failed > 0 ? "text-destructive" : "text-muted-foreground")}
      >
        {formatNumber(failed)}
      </TableCell>
      {/* Keep Start and Stop clicks from opening the row. */}
      <TableCell onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1">
          <LambdaControls action={action} />
        </div>
      </TableCell>
    </TableRow>
  );
}
