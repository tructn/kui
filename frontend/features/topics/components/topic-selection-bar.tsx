import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";

interface TopicSelectionBarProps {
  count: number;
  onClear: () => void;
  onDelete: () => void;
}

/** Appears over the table while topics are checked, with the bulk delete. */
export function TopicSelectionBar({ count, onClear, onDelete }: TopicSelectionBarProps) {
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-1.5 text-sm">
      <span>
        <span className="font-medium tabular-nums">{count}</span> selected
      </span>
      <Button variant="ghost" size="xs" onClick={onClear}>
        <icons.clear /> Clear
      </Button>
      <div className="flex-1" />
      <Button variant="destructive" size="sm" onClick={onDelete}>
        <icons.delete />
        Delete {count} {count === 1 ? "topic" : "topics"}
      </Button>
    </div>
  );
}
