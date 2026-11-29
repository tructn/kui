import { AccentPicker } from "@/components/accent-picker";
import { JsonCode } from "@/components/json-code";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { icons } from "@/lib/icons";

import {
  CODE_FONT_SIZES,
  CODE_FONTS,
  CODE_THEMES,
  UI_FONT_SIZES,
  UI_FONTS,
  useAppearance,
  type CodeFont,
  type CodeTheme,
  type UiFont,
} from "../stores/appearance-store";
import { ThemePicker } from "../theme-picker";
import { SettingRow, SettingsGroup } from "./settings-layout";

const LIGATURE_SAMPLE = "// => -> != === <= >= && || :: 0O1lI";
const CODE_SAMPLE = `{ "orderId": "o-1001", "total": 129.90, "paid": true, "note": null }`;

export function AppearanceSettings() {
  const { accent, ribbon, codeTheme, uiFont, codeFont, uiFontSize, codeFontSize, codeLigatures, update, resetFonts } =
    useAppearance();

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
          <SettingSelect
            id="code-theme"
            value={codeTheme}
            onChange={(v) => update({ codeTheme: v as CodeTheme })}
            options={Object.entries(CODE_THEMES).map(([id, theme]) => ({ value: id, label: theme.label }))}
          />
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
            <SettingSelect
              value={uiFont}
              onChange={(v) => update({ uiFont: v as UiFont })}
              options={Object.entries(UI_FONTS).map(([id, font]) => ({
                value: id,
                label: font.label,
                fontFamily: font.stack,
              }))}
            />
          </SettingRow>
          <SettingRow label="Interface font size">
            <SettingSelect
              value={String(uiFontSize)}
              onChange={(v) => update({ uiFontSize: Number(v) })}
              options={UI_FONT_SIZES.map((size) => ({ value: String(size), label: `${size}px` }))}
            />
          </SettingRow>
          <SettingRow label="Code font">
            <SettingSelect
              value={codeFont}
              onChange={(v) => update({ codeFont: v as CodeFont })}
              options={Object.entries(CODE_FONTS).map(([id, font]) => ({
                value: id,
                label: font.label,
                fontFamily: font.stack,
              }))}
            />
          </SettingRow>
          <SettingRow label="Code font size">
            <SettingSelect
              value={String(codeFontSize)}
              onChange={(v) => update({ codeFontSize: Number(v) })}
              options={CODE_FONT_SIZES.map((size) => ({ value: String(size), label: `${size}px` }))}
            />
          </SettingRow>
          <SettingRow label="Code ligatures" htmlFor="code-ligatures">
            <Switch
              id="code-ligatures"
              checked={codeLigatures}
              onCheckedChange={(checked) => update({ codeLigatures: checked })}
            />
          </SettingRow>
          <div className="bg-muted/40 px-4 py-3">
            <p className="font-mono text-code leading-relaxed text-json-null italic">{LIGATURE_SAMPLE}</p>
            <JsonCode text={CODE_SAMPLE} />
          </div>
        </SettingsGroup>
      </section>
    </div>
  );
}

interface SettingSelectOption {
  value: string;
  label: string;
  /** Previews the option in its own typeface. */
  fontFamily?: string;
}

interface SettingSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SettingSelectOption[];
  id?: string;
}

function SettingSelect({ value, onChange, options, id }: SettingSelectProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" id={id} className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} style={{ fontFamily: option.fontFamily }}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
