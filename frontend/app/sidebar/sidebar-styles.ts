/** Group labels stay quieter than the items under them so the pages stand out. */
export const GROUP_LABEL = "text-sidebar-foreground/45";

/** Shortcut labels sit at the right of a menu item and hide when the sidebar collapses to icons. */
export const HINT = "ml-auto group-data-[collapsible=icon]:hidden";

// shadcn's active fill (--sidebar-accent) is barely lighter than the sidebar and identical to hover,
// so hover and the current page get a stronger neutral tint that also works in dark mode.
export const ACTIVE_NAV = "hover:bg-sidebar-foreground/10 data-active:bg-sidebar-foreground/10";
