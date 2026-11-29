import { getVersion } from "@tauri-apps/api/app";
import { useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import {
  CODE_FONT_SIZES,
  UI_FONT_SIZES,
  CODE_FONTS,
  CODE_THEMES,
  UI_FONTS,
  useAppearance,
  type CodeFont,
  type CodeTheme,
  type UiFont,
} from "./stores/appearance-store";
import { AccentPicker } from "@/components/accent-picker";
import { JsonCode } from "@/components/json-code";
import { MOD_KEY, ShortcutHint } from "@/components/shortcut-hint";
import { useShortcut } from "@/hooks/use-shortcut";
import { type IconComponent, icons } from "@/lib/icons";

import { usePrivacy } from "./stores/privacy-store";
import { useSettingsDialog } from "./stores/settings-dialog-store";
import { useUpdates } from "./stores/update-store";
import { useViewStateStore } from "./stores/view-state-store";
import { ThemePicker } from "./theme-picker";

interface Section {
  id: string;
  label: string;
  icon: IconComponent;
  description: string;
  content: () => ReactNode;
}

const SECTIONS: Section[] = [
  {
    id: "general",
    label: "General",
    icon: icons.generalSettings,
    description: "How KUI behaves as you move around it, and what it hides.",
    content: () => <GeneralSettings />,
  },
  {
    id: "appearance",
    label: "Appearance",
    icon: icons.appearance,
    description: "Applies right away and is remembered on this machine.",
    content: () => <AppearanceSettings />,
  },
  {
    id: "updates",
    label: "Updates",
    icon: icons.updates,
    description: "Which versions KUI offers to install, and when it looks for them.",
    content: () => <UpdateSettings />,
  },
  {
    id: "shortcuts",
    label: "Shortcuts",
    icon: icons.shortcuts,
    description: "Move around KUI without the mouse.",
    content: () => <KeyboardShortcuts />,
  },
];

/** The app's one Settings dialog. Open it from anywhere with `useSettingsDialog().show()`, or ⌘,. */
export function SettingsDialog() {
  const { open, setOpen } = useSettingsDialog();
  const show = useSettingsDialog((s) => s.show);
  // ⌘, is the macOS convention for preferences.
  useShortcut("mod+,", show);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/* Fixed height, one section at a time: switching sections doesn't make the dialog jump. */}
      <DialogContent className="flex h-[min(52rem,92vh)] gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <Tabs orientation="vertical" defaultValue={SECTIONS[0].id} className="min-h-0 min-w-0 flex-1 gap-0">
          <div className="flex w-48 shrink-0 flex-col gap-3 border-r bg-muted/40 p-3">
            <DialogTitle className="px-2 pt-1.5 text-base">Settings</DialogTitle>
            <DialogDescription className="sr-only">General behavior, appearance, updates and keyboard shortcuts.</DialogDescription>
            <TabsList className="w-full items-stretch gap-0.5 bg-transparent p-0">
              {SECTIONS.map(({ id, label, icon: Icon }) => (
                <TabsTrigger key={id} value={id} className="h-8 flex-none px-2 font-normal data-active:font-medium">
                  <Icon /> {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {SECTIONS.map((section) => (
            <TabsContent key={section.id} value={section.id} className="min-h-0 min-w-0 overflow-y-auto px-6 pt-5 pb-6">
              <header className="mb-5 pr-8">
                <h2 className="text-base font-semibold">{section.label}</h2>
                <p className="text-sm text-muted-foreground">{section.description}</p>
              </header>
              {section.content()}
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function GeneralSettings() {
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

function AppearanceSettings() {
  const { accent, ribbon, codeTheme, uiFont, codeFont, uiFontSize, codeFontSize, codeLigatures, update, resetFonts } = useAppearance();

  return (
    <div className="flex flex-col gap-6">
      <SettingsGroup>
        <SettingRow label="Theme">
          <ThemePicker />
        </SettingRow>
        <SettingRow label="Accent color" description="Buttons, switches and focus rings.">
          <AccentPicker value={accent} onChange={(value) => update({ accent: value })} />
        </SettingRow>
        <SettingRow label="3D ribbon" description="A raised, glossy finish on accent fills." htmlFor="accent-ribbon">
          <Switch id="accent-ribbon" checked={ribbon} onCheckedChange={(value) => update({ ribbon: value })} />
        </SettingRow>
        <SettingRow label="Code theme" description="Syntax colors in payloads and editors." htmlFor="code-theme">
          <Select value={codeTheme} onValueChange={(v) => update({ codeTheme: v as CodeTheme })}>
            <SelectTrigger size="sm" id="code-theme" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(CODE_THEMES).map(([id, theme]) => (
                <SelectItem key={id} value={id}>
                  {theme.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
      </SettingsGroup>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="px-1 text-xs font-medium text-muted-foreground">Fonts</h3>
          <Button variant="ghost" size="xs" className="text-muted-foreground" onClick={resetFonts}>
            <icons.reset /> Reset
          </Button>
        </div>
        <SettingsGroup>
          <SettingRow label="Interface font">
            <Select value={uiFont} onValueChange={(v) => update({ uiFont: v as UiFont })}>
              <SelectTrigger size="sm" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(UI_FONTS).map(([id, font]) => (
                  <SelectItem key={id} value={id} style={{ fontFamily: font.stack }}>
                    {font.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow label="Interface font size">
            <Select value={String(uiFontSize)} onValueChange={(v) => update({ uiFontSize: Number(v) })}>
              <SelectTrigger size="sm" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UI_FONT_SIZES.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}px
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow label="Code font">
            <Select value={codeFont} onValueChange={(v) => update({ codeFont: v as CodeFont })}>
              <SelectTrigger size="sm" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(CODE_FONTS).map(([id, font]) => (
                  <SelectItem key={id} value={id} style={{ fontFamily: font.stack }}>
                    {font.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow label="Code font size">
            <Select value={String(codeFontSize)} onValueChange={(v) => update({ codeFontSize: Number(v) })}>
              <SelectTrigger size="sm" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CODE_FONT_SIZES.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}px
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow label="Code ligatures" htmlFor="code-ligatures">
            <Switch
              id="code-ligatures"
              checked={codeLigatures}
              onCheckedChange={(checked) => update({ codeLigatures: checked })}
            />
          </SettingRow>

          <div className="bg-muted/40 px-4 py-3">
            <p className="font-mono text-code leading-relaxed text-json-null italic">
              {"// => -> != === <= >= && || :: 0O1lI"}
            </p>
            <JsonCode text={`{ "orderId": "o-1001", "total": 129.90, "paid": true, "note": null }`} />
          </div>
        </SettingsGroup>
      </section>
    </div>
  );
}

type CheckState = { step: "idle" } | { step: "checking" } | { step: "done"; message: string; failed?: boolean };

function UpdateSettings() {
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

const SHORTCUTS: [keys: string[], action: string][] = [
  [[MOD_KEY, "K"], "Search topics"],
  [[MOD_KEY, "1 – 5"], "Go to Brokers, Topics, Consumer groups, Actions, Insights"],
  [[MOD_KEY, ","], "Open Settings"],
  [["↑", "↓"], "Move between table rows (also k / j)"],
  [["Home", "End"], "First / last row"],
  [["Enter"], "Open the focused row"],
  [["["], "Previous page"],
  [["]"], "Next page"],
  [["L"], "Toggle live mode on a topic's messages"],
  [["Esc"], "Close a dialog or panel"],
];

function KeyboardShortcuts() {
  return (
    <SettingsGroup>
      <dl className="divide-y">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={action} className="flex items-center justify-between gap-4 px-4 py-2 text-sm">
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

/** Rows on one card, split by hairlines, like the grouped lists of macOS System Settings. */
function SettingsGroup({ children }: { children: ReactNode }) {
  return <div className="divide-y overflow-hidden rounded-lg border bg-card">{children}</div>;
}

function SettingRow({
  label,
  description,
  htmlFor,
  children,
}: {
  label: string;
  description?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    // Field top-aligns controls next to a FieldContent; center them on the label instead.
    <Field
      orientation="horizontal"
      className="justify-between gap-6 px-4 py-3 has-[>[data-slot=field-content]]:items-center"
    >
      <FieldContent>
        <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
        {description && <FieldDescription>{description}</FieldDescription>}
      </FieldContent>
      {children}
    </Field>
  );
}
