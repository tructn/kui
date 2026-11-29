import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";

export function ConsoleToggleButton({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const label = collapsed ? "Expand console" : "Collapse console";
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      title={label}
      aria-expanded={!collapsed}
      onClick={onToggle}
    >
      <icons.toggleConsole />
    </Button>
  );
}
