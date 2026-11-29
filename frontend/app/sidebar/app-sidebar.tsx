import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { useRunningActionCount } from "@/features/actions";
import { ClusterSwitcher } from "@/features/clusters";

import { GenerationRuns } from "../generation-runs";
import { useNavigation } from "../stores/navigation-store";
import { CollapseButton } from "./collapse-button";
import { IconModeSeparator } from "./icon-mode-separator";
import { NavGroup } from "./nav-group";
import { activePageFor, ANALYTICS_ITEMS, AUTOMATION_ITEMS, CLUSTER_ITEMS, NAV_ITEMS } from "./nav-items";
import { NavShortcut } from "./nav-shortcut";
import { SearchButton } from "./search-button";
import { SettingsGroup } from "./settings-group";

export function AppSidebar() {
  const route = useNavigation((s) => s.route);
  const navigate = useNavigation((s) => s.navigate);
  const clusterId = useNavigation((s) => s.clusterId);
  const { state, isMobile } = useSidebar();
  // The mobile sidebar is a full-width sheet, never the icon strip.
  const collapsed = state === "collapsed" && !isMobile;
  const activePage = activePageFor(route);
  const runningActions = useRunningActionCount(clusterId);

  return (
    <>
      {/* Outside <Sidebar>: its mobile sheet unmounts its children while closed, which would drop the shortcuts. */}
      {NAV_ITEMS.map((item) => (
        <NavShortcut key={item.page} item={item} enabled={clusterId !== null} />
      ))}
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <ClusterSwitcher />
        </SidebarHeader>
        <SidebarContent>
          {clusterId && (
            <>
              <SearchButton />
              <NavGroup label="Cluster" items={CLUSTER_ITEMS} activePage={activePage} onNavigate={navigate} />
              <IconModeSeparator />
              <NavGroup
                label="Automation"
                items={AUTOMATION_ITEMS}
                activePage={activePage}
                onNavigate={navigate}
                // Actions keep running on other pages, so the sidebar says so.
                indicators={runningActions ? { actions: `${runningActions} running` } : {}}
              />
              <IconModeSeparator />
              <NavGroup label="Analytics" items={ANALYTICS_ITEMS} activePage={activePage} onNavigate={navigate} />
              <IconModeSeparator />
            </>
          )}
          <SettingsGroup />
        </SidebarContent>
        <SidebarFooter>
          <GenerationRuns />
          <SidebarMenu>
            <SidebarMenuItem>
              <CollapseButton collapsed={collapsed} />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
    </>
  );
}
