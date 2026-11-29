import { MOD_KEY, ShortcutHint } from "@/components/shortcut-hint";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { icons } from "@/lib/icons";

import { useSettingsDialog } from "../stores/settings-dialog-store";
import { ACTIVE_NAV, GROUP_LABEL, HINT } from "./sidebar-styles";

/** App-wide settings, in their own group just below the cluster pages. */
export function SettingsGroup() {
  const showSettings = useSettingsDialog((s) => s.show);
  const settingsOpen = useSettingsDialog((s) => s.open);
  return (
    <SidebarGroup>
      <SidebarGroupLabel className={GROUP_LABEL}>General</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={`Settings (${MOD_KEY},)`}
              aria-keyshortcuts="Meta+, Control+,"
              isActive={settingsOpen}
              className={ACTIVE_NAV}
              onClick={() => showSettings()}
            >
              <icons.settings />
              <span>Settings</span>
              <ShortcutHint keys={[MOD_KEY, ","]} className={HINT} />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
