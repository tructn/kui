import { MOD_KEY, ShortcutHint } from "@/components/shortcut-hint";
import { SidebarGroup, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { useTopicSearch } from "@/features/topics";
import { icons } from "@/lib/icons";

import { HINT } from "./sidebar-styles";

export function SearchButton() {
  const openSearch = useTopicSearch((s) => s.setOpen);
  return (
    <SidebarGroup className="pb-0">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            tooltip={`Search topics (${MOD_KEY}K)`}
            aria-keyshortcuts="Meta+K Control+K"
            onClick={() => openSearch(true)}
            variant="outline"
            className="text-muted-foreground"
          >
            <icons.search />
            <span>Search topics</span>
            <ShortcutHint keys={[MOD_KEY, "K"]} className={HINT} />
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarGroup>
  );
}
