import { useShortcut } from "@/hooks/use-shortcut";

import { useNavigation } from "../stores/navigation-store";
import type { NavItem } from "./nav-items";

/** Registers ⌘/Ctrl + the item's key. A component, since a hook can't run once per item in a loop. */
export function NavShortcut({ item, enabled }: { item: NavItem; enabled: boolean }) {
  const navigate = useNavigation((s) => s.navigate);
  useShortcut(`mod+${item.key}`, () => navigate(item.route), enabled);
  return null;
}
