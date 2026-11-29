import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { icons } from "@/lib/icons";

import type { useChartData } from "../queries";
import type { ChartSpec } from "../spec";
import type { useDraft } from "../spec-store";
import { ChartMenu } from "./chart-menu";

interface HeaderActionsProps {
  clusterId: string;
  spec: ChartSpec;
  draft: ReturnType<typeof useDraft>;
  chart: ReturnType<typeof useChartData>;
  canExport: boolean;
  exporting: boolean;
  /** Whether the drawn chart can be saved as an image. */
  canExportImage: boolean;
  onExport: (format: "csv" | "png") => void;
}

/** The page header's buttons: undo and redo, re-read, export, and saved charts. */
export function HeaderActions({
  clusterId,
  spec,
  draft,
  chart,
  canExport,
  exporting,
  canExportImage,
  onExport,
}: HeaderActionsProps) {
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Undo"
        title="Undo (⌘Z)"
        disabled={!draft.canUndo}
        onClick={draft.undo}
      >
        <icons.undo />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Redo"
        title="Redo (⇧⌘Z)"
        disabled={!draft.canRedo}
        onClick={draft.redo}
      >
        <icons.redo />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Read the topic again"
        disabled={!chart.data && !chart.isFetching}
        onClick={() => chart.refetch()}
      >
        <icons.refresh className={chart.isFetching ? "animate-spin" : undefined} />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Export the chart" disabled={!canExport || exporting}>
            <icons.download />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={!canExportImage} onSelect={() => onExport("png")}>
            <icons.exportImage /> Image (PNG)
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onExport("csv")}>
            <icons.table /> Data (CSV)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChartMenu
        clusterId={clusterId}
        spec={spec}
        savedId={draft.savedId}
        onOpen={draft.open}
        onNew={draft.startNew}
        onSaved={draft.markSaved}
      />
    </>
  );
}
