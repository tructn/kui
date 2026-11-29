import { SidebarSeparator } from "@/components/ui/sidebar";

/**
 * Group labels fade out in the icon strip, leaving bare gaps between groups;
 * a rule keeps the groups visibly apart there.
 */
export function IconModeSeparator() {
  return <SidebarSeparator className="mx-auto hidden h-px w-5 group-data-[collapsible=icon]:block" />;
}
