import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { MOD_KEY, ShortcutHint } from "@/components/shortcut-hint";
import { useRunningActionCount } from "@/features/actions";
import { ClusterSwitcher } from "@/features/clusters";
import { useTopicSearch } from "@/features/topics";
import { useShortcut } from "@/hooks/use-shortcut";
import { type IconComponent, icons } from "@/lib/icons";

import { GenerationRuns } from "./generation-runs";
import { useNavigation, type Route } from "./stores/navigation-store";
import { useSettingsDialog } from "./stores/settings-dialog-store";

interface NavItem {
  label: string;
  icon: IconComponent;
  page: Route["page"];
  route: Route;
  /** Opens the page with ⌘/Ctrl + this key. */
  key: string;
  /** Marks a page that is still settling, so people know it may change. Omit once it is stable. */
  stage?: ReleaseStage;
}

type ReleaseStage = "beta";

const STAGE_LABEL: Record<ReleaseStage, string> = { beta: "Beta" };

// Ordered the way a cluster is built up: the brokers, the topics they host,
// then the consumer groups reading those topics.
const CLUSTER_ITEMS: NavItem[] = [
  {
    label: "Brokers",
    icon: icons.broker,
    page: "brokers",
    route: { page: "brokers" },
    key: "1",
  },
  {
    label: "Topics",
    icon: icons.topic,
    page: "topics",
    route: { page: "topics" },
    key: "2",
  },
  {
    label: "Consumer groups",
    icon: icons.consumerGroup,
    page: "consumer-groups",
    route: { page: "consumer-groups" },
    key: "3",
  },
];

// Reading meaning out of the messages themselves, not the cluster's state.
const ANALYTICS_ITEMS: NavItem[] = [
  {
    label: "Data Viz",
    icon: icons.dataViz,
    page: "dataviz",
    route: { page: "dataviz" },
    // Added after Actions had ⌘4, which people already use.
    key: "5",
    stage: "beta",
  },
];

// KUI's own work on the cluster's messages rather than views of Kafka state.
const AUTOMATION_ITEMS: NavItem[] = [
  {
    label: "Actions",
    icon: icons.action,
    page: "actions",
    route: { page: "actions" },
    key: "4",
    stage: "beta",
  },
];

const NAV_ITEMS = [...CLUSTER_ITEMS, ...ANALYTICS_ITEMS, ...AUTOMATION_ITEMS];

export function AppSidebar() {
  const route = useNavigation((s) => s.route);
  const navigate = useNavigation((s) => s.navigate);
  const clusterId = useNavigation((s) => s.clusterId);
  const { state, isMobile } = useSidebar();
  // The mobile sidebar is a full-width sheet, never the icon strip.
  const collapsed = state === "collapsed" && !isMobile;
  // Detail pages belong to their list's section.
  const activePage =
    route.page === "topic"
      ? "topics"
      : route.page === "action"
      ? "actions"
      : route.page;
  const go = (key: string) => {
    const item = NAV_ITEMS.find((i) => i.key === key);
    if (item) navigate(item.route);
  };
  useShortcut("mod+1", () => go("1"), clusterId !== null);
  useShortcut("mod+2", () => go("2"), clusterId !== null);
  useShortcut("mod+3", () => go("3"), clusterId !== null);
  useShortcut("mod+4", () => go("4"), clusterId !== null);
  useShortcut("mod+5", () => go("5"), clusterId !== null);
  const runningActions = useRunningActionCount(clusterId);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <ClusterSwitcher />
      </SidebarHeader>
      <SidebarContent>
        {clusterId && (
          <>
            <SearchButton />
            <NavGroup
              label="Cluster"
              items={CLUSTER_ITEMS}
              activePage={activePage}
              onNavigate={navigate}
            />
            <IconModeSeparator />
            <NavGroup
              label="Automation"
              items={AUTOMATION_ITEMS}
              activePage={activePage}
              onNavigate={navigate}
              // Actions keep running on other pages, so the sidebar says so.
              indicators={
                runningActions ? { actions: `${runningActions} running` } : {}
              }
            />
            <IconModeSeparator />
            <NavGroup
              label="Analytics"
              items={ANALYTICS_ITEMS}
              activePage={activePage}
              onNavigate={navigate}
            />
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
  );
}

interface NavGroupProps {
  label: string;
  items: NavItem[];
  activePage: Route["page"];
  onNavigate: (route: Route) => void;
  /** A dot on a page's item, with what it means for screen readers. */
  indicators?: Partial<Record<Route["page"], string>>;
}

function NavGroup({
  label,
  items,
  activePage,
  onNavigate,
  indicators = {},
}: NavGroupProps) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel className={GROUP_LABEL}>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.page}>
              <SidebarMenuButton
                tooltip={`${item.label}${
                  item.stage ? ` · ${STAGE_LABEL[item.stage]}` : ""
                } (${MOD_KEY}${item.key})`}
                aria-keyshortcuts={`Meta+${item.key} Control+${item.key}`}
                isActive={activePage === item.page}
                aria-current={activePage === item.page ? "page" : undefined}
                className={ACTIVE_NAV}
                onClick={() => onNavigate(item.route)}
              >
                <item.icon />
                <span>{item.label}</span>
                {item.stage && <StageBadge stage={item.stage} />}
                {indicators[item.page] && (
                  <span
                    className="relative flex size-2 shrink-0 self-center"
                    role="status"
                    aria-label={indicators[item.page]}
                  >
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500/60" />
                    <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                  </span>
                )}
                <ShortcutHint keys={[MOD_KEY, item.key]} className={HINT} />
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** Hidden in the icon strip, where the tooltip names the stage instead. */
function StageBadge({ stage }: { stage: ReleaseStage }) {
  return (
    <span className="shrink-0 text-[11px] font-medium tracking-wide text-muted-foreground uppercase group-data-[collapsible=icon]:hidden">
      {STAGE_LABEL[stage]}
    </span>
  );
}

/**
 * Group labels fade out in the icon strip, leaving bare gaps between groups;
 * a rule keeps the groups visibly apart there.
 */
function IconModeSeparator() {
  return (
    <SidebarSeparator className="mx-auto hidden h-px w-5 group-data-[collapsible=icon]:block" />
  );
}

/** Group labels stay quieter than the items under them so the pages stand out. */
const GROUP_LABEL = "text-sidebar-foreground/45";

/** Shortcut labels sit at the right of a menu item and hide when the sidebar collapses to icons. */
const HINT = "ml-auto group-data-[collapsible=icon]:hidden";

// shadcn's active fill (--sidebar-accent) is barely lighter than the sidebar and identical to hover,
// so hover and the current page get a stronger neutral tint that also works in dark mode.
const ACTIVE_NAV =
  "hover:bg-sidebar-foreground/10 data-active:bg-sidebar-foreground/10";

function SearchButton() {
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

/** The ⌘B shortcut itself is registered by `SidebarProvider`; this only shows it. */
function CollapseButton({ collapsed }: { collapsed: boolean }) {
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

/** App-wide settings, in their own group just below the cluster pages. */
function SettingsGroup() {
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
