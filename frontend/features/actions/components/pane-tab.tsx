import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

interface PaneTabProps {
  label: string;
  /** Execution tabs show a monospace message address after a "Run" prefix. */
  mono: boolean;
  active: boolean;
  onSelect: () => void;
  /** Present for tabs that can be closed. */
  onClose?: () => void;
}

export function PaneTab({ label, mono, active, onSelect, onClose }: PaneTabProps) {
  return (
    <div
      role="presentation"
      className={cn(
        "relative flex shrink-0 items-center border-r text-xs",
        active ? "bg-background text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {active && <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-primary" />}
      <button
        type="button"
        role="tab"
        aria-selected={active}
        tabIndex={active ? 0 : -1}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (onClose && e.key === "Delete") onClose();
        }}
        className={cn(
          "h-full px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          mono ? "pr-1 font-mono" : "font-medium",
        )}
      >
        {mono && <span className="mr-1 font-sans text-muted-foreground">Run</span>}
        {label}
      </button>
      {onClose && (
        <button
          type="button"
          aria-label={`Close run ${label}`}
          tabIndex={-1}
          onClick={onClose}
          className="mr-1.5 rounded p-0.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <icons.close className="size-3" />
        </button>
      )}
    </div>
  );
}
