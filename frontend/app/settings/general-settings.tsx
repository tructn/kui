import { useState } from "react";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DATE_FORMAT_PRESETS, formatEpoch, isTimeZone, isValidDateFormat, TIME_ZONES } from "@/lib/date-format";

import { useDateFormat } from "../stores/date-format-store";
import { MAX_REFRESH_SECONDS, useRefresh } from "../stores/refresh-store";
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
          description="Keep sorting, search and filters across pages and restarts."
          htmlFor="remember-view-state"
        >
          <Switch id="remember-view-state" checked={remember} onCheckedChange={setRemember} />
        </SettingRow>
      </SettingsGroup>

      <section className="flex flex-col gap-2">
        <h3 className="px-1 text-xs font-medium text-muted-foreground">Auto refresh</h3>
        <SettingsGroup>
          <RefreshIntervalSetting />
        </SettingsGroup>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="px-1 text-xs font-medium text-muted-foreground">Date and time</h3>
        <SettingsGroup>
          <DateFormatSetting />
        </SettingsGroup>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="px-1 text-xs font-medium text-muted-foreground">Privacy</h3>
        <SettingsGroup>
          <SettingRow
            label="Hide bootstrap servers"
            description="Show fake hosts like ねこ.local. Handy for screenshots."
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
            description="Show fake names like Captain Lag. Editing still shows the real one."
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

function RefreshIntervalSetting() {
  const seconds = useRefresh((s) => s.intervalSeconds);
  const setSeconds = useRefresh((s) => s.setIntervalSeconds);
  // The field keeps what is typed, including an empty box; only a number is saved.
  const [draft, setDraft] = useState(String(seconds));

  function type(value: string) {
    setDraft(value);
    if (value.trim() !== "" && Number.isFinite(Number(value))) setSeconds(Number(value));
  }

  return (
    <SettingRow
      label="Refresh interval"
      description="Seconds between refreshes when Live is on, as on the Dashboard. 0 turns auto refresh off completely."
      htmlFor="refresh-interval"
    >
      <Input
        id="refresh-interval"
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_REFRESH_SECONDS}
        step={1}
        value={draft}
        onChange={(event) => type(event.target.value)}
        onBlur={() => setDraft(String(seconds))}
        className="h-8 w-24 font-mono"
      />
    </SettingRow>
  );
}

const CUSTOM = "custom";

/** How times are written, and in which zone. */
function DateFormatSetting() {
  const pattern = useDateFormat((s) => s.pattern);
  const setPattern = useDateFormat((s) => s.setPattern);
  const timeZone = useDateFormat((s) => s.timeZone);
  const setTimeZone = useDateFormat((s) => s.setTimeZone);
  const [custom, setCustom] = useState(!(DATE_FORMAT_PRESETS as readonly string[]).includes(pattern));
  // The field keeps what is typed; only a usable pattern is saved.
  const [draft, setDraft] = useState(pattern);
  const valid = isValidDateFormat(draft);
  const now = Date.now();

  function choose(value: string) {
    if (value === CUSTOM) {
      setCustom(true);
      return;
    }
    setCustom(false);
    setDraft(value);
    setPattern(value);
  }

  function type(value: string) {
    setDraft(value);
    if (isValidDateFormat(value)) setPattern(value);
  }

  return (
    <>
      <SettingRow
        label="Format"
        description={
          <>
            Shown as <span className="font-mono">{formatEpoch(now, { pattern: valid ? draft : pattern, timeZone }, true)}</span>.
          </>
        }
        htmlFor="date-format"
      >
        <Select value={custom ? CUSTOM : pattern} onValueChange={choose}>
          <SelectTrigger size="sm" id="date-format" className="w-56 font-mono">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DATE_FORMAT_PRESETS.map((preset) => (
              <SelectItem key={preset} value={preset} className="font-mono">
                {preset}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM}>Custom…</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>
      <SettingRow
        label="Time zone"
        description="Used for displayed times and the date picker. UK switches between GMT and BST."
        htmlFor="date-time-zone"
      >
        <Select value={timeZone} onValueChange={(value) => isTimeZone(value) && setTimeZone(value)}>
          <SelectTrigger size="sm" id="date-time-zone" className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(TIME_ZONES).map(([zone, label]) => (
              <SelectItem key={zone} value={zone}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>
      {custom && (
        <SettingRow
          label="Custom format"
          description={
            <>
              <span className="font-mono">yyyy</span> year, <span className="font-mono">MM</span> month,{" "}
              <span className="font-mono">dd</span> day, <span className="font-mono">HH</span> hour (<span className="font-mono">hh</span> with{" "}
              <span className="font-mono">a</span> for AM/PM), <span className="font-mono">mm</span> minute,{" "}
              <span className="font-mono">ss</span> second, <span className="font-mono">SSS</span> millisecond,{" "}
              <span className="font-mono">z</span> zone. Quote text like <span className="font-mono">'at'</span>.
            </>
          }
          htmlFor="date-format-custom"
        >
          <Input
            id="date-format-custom"
            value={draft}
            onChange={(event) => type(event.target.value)}
            aria-invalid={!valid}
            spellCheck={false}
            maxLength={64}
            className="h-8 w-56 font-mono"
          />
        </SettingRow>
      )}
    </>
  );
}
