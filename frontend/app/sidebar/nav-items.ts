import { type IconComponent, icons } from "@/lib/icons";

import type { Route } from "../stores/navigation-store";

export type ReleaseStage = "beta";

export const STAGE_LABEL: Record<ReleaseStage, string> = { beta: "Beta" };

export interface NavItem {
  label: string;
  icon: IconComponent;
  page: Route["page"];
  route: Route;
  /** Opens the page with ⌘/Ctrl + this key. */
  key: string;
  /** Marks a page that is still settling, so people know it may change. Omit once it is stable. */
  stage?: ReleaseStage;
}

// The dashboard summarizes the rest, then the pages are ordered the way a cluster is built up:
// the brokers, the topics they host, then the consumer groups reading those topics.
export const CLUSTER_ITEMS: NavItem[] = [
  // ⌘0, not ⌘1: Brokers through Data Viz kept the keys people already use.
  { label: "Dashboard", icon: icons.dashboard, page: "dashboard", route: { page: "dashboard" }, key: "0" },
  { label: "Brokers", icon: icons.broker, page: "brokers", route: { page: "brokers" }, key: "1" },
  { label: "Topics", icon: icons.topic, page: "topics", route: { page: "topics" }, key: "2" },
  {
    label: "Consumer groups",
    icon: icons.consumerGroup,
    page: "consumer-groups",
    route: { page: "consumer-groups" },
    key: "3",
  },
];

// KUI's own work on the cluster's messages rather than views of Kafka state.
export const AUTOMATION_ITEMS: NavItem[] = [
  { label: "Actions", icon: icons.action, page: "actions", route: { page: "actions" }, key: "4", stage: "beta" },
];

// Reading meaning out of the messages themselves, not the cluster's state.
export const ANALYTICS_ITEMS: NavItem[] = [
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

export const NAV_ITEMS = [...CLUSTER_ITEMS, ...ANALYTICS_ITEMS, ...AUTOMATION_ITEMS];

/** The sidebar entry a route belongs to: a detail page sits under its list's entry. */
export function activePageFor(route: Route): Route["page"] {
  switch (route.page) {
    case "topic":
      return "topics";
    case "action":
      return "actions";
    default:
      return route.page;
  }
}
