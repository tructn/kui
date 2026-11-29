import { MOD_KEY, ShortcutHint } from "@/components/shortcut-hint";

import { SettingsGroup } from "./settings-layout";

const SHORTCUTS: [keys: string[], action: string][] = [
  [[MOD_KEY, "K"], "Search topics"],
  [
    [MOD_KEY, "1 – 5"],
    "Go to Brokers, Topics, Consumer groups, Actions, Data viz",
  ],
  [[MOD_KEY, ","], "Open Settings"],
  [["↑", "↓"], "Move between table rows (also k / j)"],
  [["Home", "End"], "First / last row"],
  [["Enter"], "Open the focused row"],
  [["["], "Previous page"],
  [["]"], "Next page"],
  [["L"], "Toggle live mode on a topic's messages"],
  [["Esc"], "Close a dialog or panel"],
];

export function KeyboardShortcuts() {
  return (
    <SettingsGroup>
      <dl className="divide-y">
        {SHORTCUTS.map(([keys, action]) => (
          <div
            key={action}
            className="flex items-center justify-between gap-4 px-4 py-2 text-sm"
          >
            <dt>{action}</dt>
            <dd>
              <ShortcutHint keys={keys} />
              <span className="sr-only">{keys.join(" + ")}</span>
            </dd>
          </div>
        ))}
      </dl>
    </SettingsGroup>
  );
}
