import { useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseKeyValueLines } from "@/lib/key-value";

import { spliceSnippet, type Draft } from "../draft";
import { LOCALES, type Locale } from "../types";
import { PlaceholderPicker } from "./placeholder-picker";
import { TemplateEditor, type TemplateEditorHandle } from "./template-editor";

type Part = "value" | "key" | "headers";

interface TemplateTabsProps {
  draft: Draft;
  onEdit: (patch: Partial<Draft>) => void;
  disabled: boolean;
  /** The locale picker shows only when set: it applies to scenario templates, not hand-edited ones. */
  locale: { value: Locale; onChange: (locale: Locale) => void } | null;
}

/** Edits the template's value, key and headers, one tab each, with a picker for `{{placeholders}}`. */
export function TemplateTabs({ draft, onEdit, disabled, locale }: TemplateTabsProps) {
  const [part, setPart] = useState<Part>("value");
  const editors = {
    value: useRef<TemplateEditorHandle>(null),
    headers: useRef<TemplateEditorHandle>(null),
  };
  const keyInput = useRef<HTMLInputElement>(null);
  const headerCount = parseKeyValueLines(draft.headers).length;

  /** Inserts a placeholder at the cursor of whichever tab is open. */
  function insertPlaceholder(snippet: string) {
    if (part !== "key") {
      editors[part].current?.insert(snippet);
      return;
    }
    const field = keyInput.current;
    const start = field?.selectionStart ?? draft.key.length;
    const end = field?.selectionEnd ?? draft.key.length;
    const { text, cursor } = spliceSnippet(draft.key, start, end, snippet);
    onEdit({ key: text });
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(cursor, cursor);
    });
  }

  return (
    <Tabs value={part} onValueChange={(v) => setPart(v as Part)} className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <TabsList>
          <TabsTrigger value="value">Value</TabsTrigger>
          <TabsTrigger value="key">Key</TabsTrigger>
          <TabsTrigger value="headers">
            Headers
            {headerCount > 0 && <span className="text-xs text-muted-foreground tabular-nums">{headerCount}</span>}
          </TabsTrigger>
        </TabsList>
        <div className="ml-auto flex items-center gap-2">
          {locale && (
            <Select value={locale.value} onValueChange={(v) => locale.onChange(v as Locale)}>
              <SelectTrigger size="sm" aria-label="Locale for names and addresses">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOCALES.map((l) => (
                  <SelectItem key={l.value} value={l.value}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <PlaceholderPicker onInsert={insertPlaceholder} />
        </div>
      </div>
      <TabsContent value="value">
        <TemplateEditor
          ref={editors.value}
          aria-label="Value template"
          className="h-[28rem]"
          disabled={disabled}
          value={draft.value}
          onChange={(value) => onEdit({ value })}
        />
      </TabsContent>
      <TabsContent value="key" className="flex flex-col gap-2">
        <Input
          id="generate-key"
          ref={keyInput}
          aria-label="Key template"
          className="font-mono"
          placeholder="No key"
          value={draft.key}
          onChange={(e) => onEdit({ key: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">
          Leave empty to send messages without a key. Records with the same key land on the same partition.
        </p>
      </TabsContent>
      <TabsContent value="headers" className="flex flex-col gap-2">
        <TemplateEditor
          ref={editors.headers}
          aria-label="Header templates"
          className="h-40"
          placeholder="trace-id={{uuid}}"
          disabled={disabled}
          value={draft.headers}
          onChange={(headers) => onEdit({ headers })}
        />
        <p className="text-xs text-muted-foreground">One name=template per line.</p>
      </TabsContent>
    </Tabs>
  );
}
