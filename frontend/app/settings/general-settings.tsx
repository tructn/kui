import { Switch } from "@/components/ui/switch";

import { usePrivacy } from "../stores/privacy-store";
import { useViewStateStore } from "../stores/view-state-store";
import { SettingRow, SettingsGroup } from "./settings-layout";

export function GeneralSettings() {
  const remember = useViewStateStore((s) => s.remember);
  const setRemember = useViewStateStore((s) => s.setRemember);
  const { maskBootstrapServers, maskClusterNames, update } = usePrivacy();

  return (
    <div className="flex flex-col gap-6">
      <SettingsGroup>
        <SettingRow
          label="Remember sorting and filters"
          description="Keep sorting, search, and filters when you switch pages or restart KUI."
          htmlFor="remember-view-state"
        >
          <Switch id="remember-view-state" checked={remember} onCheckedChange={setRemember} />
        </SettingRow>
      </SettingsGroup>

      <section className="flex flex-col gap-2">
        <h3 className="px-1 text-xs font-medium text-muted-foreground">Privacy</h3>
        <SettingsGroup>
          <SettingRow
            label="Hide bootstrap servers"
            description="Show made-up hosts like ねこ.local for bootstrap servers and brokers, for screenshots and screen sharing."
            htmlFor="mask-bootstrap-servers"
          >
            <Switch
              id="mask-bootstrap-servers"
              checked={maskBootstrapServers}
              onCheckedChange={(checked) => update({ maskBootstrapServers: checked })}
            />
          </SettingRow>
          <SettingRow
            label="Hide cluster names"
            description="Show clusters under made-up names like Captain Lag. Editing a cluster still shows its real name."
            htmlFor="mask-cluster-names"
          >
            <Switch
              id="mask-cluster-names"
              checked={maskClusterNames}
              onCheckedChange={(checked) => update({ maskClusterNames: checked })}
            />
          </SettingRow>
        </SettingsGroup>
      </section>
    </div>
  );
}
