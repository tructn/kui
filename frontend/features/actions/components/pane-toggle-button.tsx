import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";

export function PaneToggleButton({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const label = collapsed ? "Expand side pane" : "Collapse side pane";
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      title={label}
      aria-expanded={!collapsed}
      onClick={onToggle}
    >
      <icons.toggleDetails />
    </Button>
  );
}
