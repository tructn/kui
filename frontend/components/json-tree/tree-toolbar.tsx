import { CopyIndicator } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";

interface TreeToolbarProps {
  /** The document's size, e.g. "3 keys"; null hides it along with the per-node counts. */
  size: string | null;
  showCounts: boolean;
  onToggleCounts: () => void;
  /** Briefly true after a selection was copied. */
  copiedSelection: boolean;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

export function TreeToolbar({
  size,
  showCounts,
  onToggleCounts,
  copiedSelection,
  onExpandAll,
  onCollapseAll,
}: TreeToolbarProps) {
  return (
    <div className="flex items-center gap-1 border-b border-border/60 px-2 py-1">
      {size && <span className="px-1 font-sans text-xs text-muted-foreground">{size}</span>}
      <div className="flex-1" />
      {copiedSelection && (
        <span className="flex animate-in items-center gap-1 px-1 font-sans text-xs text-muted-foreground duration-200 fade-in-0 slide-in-from-right-1 [&_svg]:size-3">
          <CopyIndicator copied /> Copied selection
        </span>
      )}
      <Button
        variant={showCounts ? "secondary" : "ghost"}
        size="xs"
        aria-pressed={showCounts}
        title="Show how many keys or items each node has"
        onClick={onToggleCounts}
      >
        <icons.counts /> Counts
      </Button>
      <Button variant="ghost" size="xs" onClick={onExpandAll}>
        <icons.expandAll /> Expand all
      </Button>
      <Button variant="ghost" size="xs" onClick={onCollapseAll}>
        <icons.collapseAll /> Collapse all
      </Button>
    </div>
  );
}
