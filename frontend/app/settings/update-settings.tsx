import { getVersion } from "@tauri-apps/api/app";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { icons } from "@/lib/icons";

import { useUpdates } from "../stores/update-store";
import { SettingRow, SettingsGroup } from "./settings-layout";

type CheckState = { step: "idle" } | { step: "checking" } | { step: "done"; message: string; failed?: boolean };

export function UpdateSettings() {
  const { checkAutomatically, includeReleaseCandidates, setPrefs, check, setDialogOpen } = useUpdates();
  const [version, setVersion] = useState<string>();
  const [state, setState] = useState<CheckState>({ step: "idle" });

  useEffect(() => {
    getVersion().then(setVersion, () => undefined);
  }, []);

  async function checkNow() {
    setState({ step: "checking" });
    try {
      const available = await check();
      if (available) {
        setState({ step: "idle" });
        setDialogOpen(true);
      } else {
        setState({ step: "done", message: "You have the latest version." });
      }
    } catch (error) {
      setState({ step: "done", message: `Could not check: ${(error as Error).message}`, failed: true });
    }
  }

  return (
    <SettingsGroup>
      <SettingRow
        label={`KUI ${version ?? ""}`}
        description={
          state.step === "done" ? (
            <span className={state.failed ? "text-destructive" : undefined}>{state.message}</span>
          ) : (
            "The version you're running."
          )
        }
      >
        <Button variant="outline" size="sm" disabled={state.step === "checking"} onClick={checkNow}>
          {state.step === "checking" ? <Spinner /> : <icons.checkForUpdates />} Check now
        </Button>
      </SettingRow>

      <SettingRow
        label="Check for updates automatically"
        description="At startup and every few hours while KUI is open."
        htmlFor="check-updates"
      >
        <Switch
          id="check-updates"
          checked={checkAutomatically}
          onCheckedChange={(checked) => setPrefs({ checkAutomatically: checked })}
        />
      </SettingRow>

      <SettingRow
        label="Include release candidates"
        description="Get versions such as 0.3.0-rc.1 before their release, to try new features early. They may have bugs."
        htmlFor="release-candidates"
      >
        <Switch
          id="release-candidates"
          checked={includeReleaseCandidates}
          onCheckedChange={(checked) => {
            setPrefs({ includeReleaseCandidates: checked });
            setState({ step: "idle" });
          }}
        />
      </SettingRow>
    </SettingsGroup>
  );
}
