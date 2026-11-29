import { MOD_KEY, ShortcutHint } from "@/components/shortcut-hint";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

import type { Route } from "../stores/navigation-store";
import { STAGE_LABEL, type NavItem, type ReleaseStage } from "./nav-items";
import { ACTIVE_NAV, GROUP_LABEL, HINT } from "./sidebar-styles";

interface NavGroupProps {
  label: string;
  items: NavItem[];
  activePage: Route["page"];
  onNavigate: (route: Route) => void;
  /** A dot on a page's item, with what it means for screen readers. */
  indicators?: Partial<Record<Route["page"], string>>;
}

export function NavGroup({ label, items, activePage, onNavigate, indicators = {} }: NavGroupProps) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel className={GROUP_LABEL}>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.page}>
              <SidebarMenuButton
                tooltip={`${item.label}${item.stage ? ` · ${STAGE_LABEL[item.stage]}` : ""} (${MOD_KEY}${item.key})`}
                aria-keyshortcuts={`Meta+${item.key} Control+${item.key}`}
                isActive={activePage === item.page}
                aria-current={activePage === item.page ? "page" : undefined}
                className={ACTIVE_NAV}
                onClick={() => onNavigate(item.route)}
              >
                <item.icon />
                <span>{item.label}</span>
                {item.stage && <StageBadge stage={item.stage} />}
                {indicators[item.page] && <ActivityDot label={indicators[item.page] ?? ""} />}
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

function ActivityDot({ label }: { label: string }) {
  return (
    <span className="relative flex size-2 shrink-0 self-center" role="status" aria-label={label}>
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500/60" />
      <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
    </span>
  );
}
