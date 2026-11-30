import type { ComponentProps } from "react";

import { RowIconButton } from "@/components/row-icon-button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";

import type { TopicSummary } from "../types";
import { DeleteTopicButton } from "./delete-topic-button";

interface TopicRowProps {
  clusterId: string;
  topic: TopicSummary;
  checked: boolean;
  onCheckedChange: (on: boolean) => void;
  favourite: boolean;
  onToggleFavourite: () => void;
  rowProps: ComponentProps<typeof TableRow>;
}

export function TopicRow({
  clusterId,
  topic: t,
  checked,
  onCheckedChange,
  favourite,
  onToggleFavourite,
  rowProps,
}: TopicRowProps) {
  return (
    <TableRow {...rowProps} data-state={checked ? "selected" : undefined}>
      <TableCell className="px-0" onClick={(e) => e.stopPropagation()}>
        {!t.internal && (
          <Checkbox
            className="mx-auto"
            aria-label={`Select ${t.name}`}
            checked={checked}
            onCheckedChange={(on) => onCheckedChange(on === true)}
          />
        )}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <span className="font-mono">{t.name}</span>
          {t.internal && <Badge variant="outline">internal</Badge>}
          {t.underReplicatedPartitions > 0 && (
            <Badge variant="destructive">{t.underReplicatedPartitions} under-replicated</Badge>
          )}
        </div>
      </TableCell>
      <TableCell className="text-right font-mono tabular-nums">{t.partitions}</TableCell>
      <TableCell className="text-right font-mono tabular-nums">{t.replicationFactor}</TableCell>
      <TableCell className="text-right font-mono tabular-nums">{formatNumber(t.messageCount)}</TableCell>
      {/* React events bubble out of the dialog's portal, so keep its clicks from opening the row. */}
      <TableCell onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end">
          <RowIconButton
            aria-label={favourite ? `Remove ${t.name} from favourites` : `Add ${t.name} to favourites`}
            aria-pressed={favourite}
            className={favourite ? "text-amber-500" : "text-muted-foreground"}
            onClick={onToggleFavourite}
          >
            <icons.favourite className={favourite ? "fill-current" : undefined} />
          </RowIconButton>
          {!t.internal && (
            <DeleteTopicButton
              clusterId={clusterId}
              topic={t.name}
              trigger={
                <RowIconButton aria-label={`Delete ${t.name}`} className="text-muted-foreground hover:text-destructive">
                  <icons.delete />
                </RowIconButton>
              }
            />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
