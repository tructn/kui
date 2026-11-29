import { MOD_KEY, ShortcutHint } from "@/components/shortcut-hint";
import { SidebarMenuButton, useSidebar } from "@/components/ui/sidebar";
import { icons } from "@/lib/icons";

import { HINT } from "./sidebar-styles";

/** The ⌘B shortcut itself is registered by `SidebarProvider`; this only shows it. */
export function CollapseButton({ collapsed }: { collapsed: boolean }) {
  const { toggleSidebar } = useSidebar();
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    <SidebarMenuButton
      tooltip={`${label} (${MOD_KEY}B)`}
      aria-label={label}
      aria-keyshortcuts="Meta+B Control+B"
      onClick={toggleSidebar}
      className="text-muted-foreground"
    >
      <icons.toggleSidebar />
      <span>Collapse</span>
      <ShortcutHint keys={[MOD_KEY, "B"]} className={HINT} />
    </SidebarMenuButton>
  );
}
