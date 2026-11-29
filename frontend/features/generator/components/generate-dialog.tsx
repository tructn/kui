import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";

import { sameDraft, toDraft, toTemplate, type Draft } from "../draft";
import { inferStructures, type SampleRecord } from "../infer";
import { clampRate, DEFAULT_COUNT, DEFAULT_RATE, isRateTooHigh } from "../limits";
import { PRESETS, type Preset } from "../presets";
import { usePreview } from "../queries";
import { runKey, startGeneration, useGeneration } from "../run-store";
import type { Locale } from "../types";
import { AUTO_PARTITION, GenerationOptions } from "./generation-options";
import { GenerationProgress } from "./generation-progress";
import { PresetPicker } from "./preset-picker";
import { RecordPreview } from "./record-preview";
import { StructurePicker } from "./structure-picker";
import { TemplateTabs } from "./template-tabs";

interface GenerateDialogProps {
  clusterId: string;
  topic: string;
  partitions: number[];
  /** Messages already loaded for the topic, read when the dialog opens to learn its structure. */
  getSamples?: () => SampleRecord[];
}

/** Fills a topic with fake data built from a `{{placeholder}}` template. */
export function GenerateDialog({ clusterId, topic, partitions, getSamples }: GenerateDialogProps) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [samples, setSamples] = useState<SampleRecord[]>([]);
  // Memoized: it walks every sampled message, and the dialog re-renders on each keystroke.
  const structures = useMemo(() => inferStructures(samples), [samples]);
  const sampled = structures.reduce((n, s) => n + s.count, 0);
  // Null until edited: the template then follows the topic's most common structure.
  const [draft, setDraft] = useState<Draft | null>(null);
  const current = draft ?? toDraft(structures[0]?.template ?? PRESETS[0].template);
  const [locale, setLocale] = useState<Locale>("en");
  const [partition, setPartition] = useState(AUTO_PARTITION);
  const [count, setCount] = useState(DEFAULT_COUNT);
  const [rate, setRate] = useState(DEFAULT_RATE);
  const run = useGeneration((s) => s.runs[runKey(clusterId, topic)]);

  const activePreset = PRESETS.find((p) => sameDraft(toDraft(p.template), current))?.label ?? null;
  const activeStructure = structures.find((s) => sameDraft(toDraft(s.template), current))?.id ?? null;
  const template = toTemplate(current, activePreset ? locale : "en");
  const preview = usePreview(useDebouncedValue(template));
  const rateTooHigh = isRateTooHigh(rate);

  function openChange(next: boolean) {
    // Read once per opening: the page on screen, not a new read from Kafka.
    if (next) setSamples(getSamples?.() ?? []);
    setOpen(next);
  }

  const apply = (picked: Preset["template"]) => setDraft(toDraft(picked));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    startGeneration(
      clusterId,
      {
        topic,
        partition: partition === AUTO_PARTITION ? null : Number(partition),
        template,
        count: Number(count),
        rate: clampRate(rate),
      },
      queryClient,
    );
  }

  return (
    <Dialog open={open} onOpenChange={openChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <icons.generate /> Generate
        </Button>
      </DialogTrigger>
      <DialogContent
        className="flex max-h-[90vh] flex-col sm:max-w-5xl"
        onOpenAutoFocus={(event) => {
          // Focusing the first chip would open its tooltip, which should only show on hover.
          event.preventDefault();
          event.currentTarget instanceof HTMLElement && event.currentTarget.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Generate fake data</DialogTitle>
          <DialogDescription>
            {structures.length > 0
              ? "Starts from the shape of the topic's loaded messages. Pick another scenario or tweak the template, and send."
              : "Pick a scenario, tweak the template if you like, and send."}{" "}
            Producing to <span className="font-mono text-foreground">{topic}</span>. It keeps running if you close this
            window.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
          {/* Only the body scrolls, so the header and the Generate button stay in view. */}
          {/* min-w-0 overrides the fieldset's default min-content width, which let a long chip row widen the dialog. */}
          <fieldset
            disabled={run != null}
            className="-mx-4 flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-4"
          >
            {/* One row: the topic's own shapes first, since most runs reuse them, then the scenarios. */}
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 py-1">
              {structures.length > 0 && (
                <>
                  <StructurePicker
                    structures={structures}
                    sampled={sampled}
                    active={activeStructure}
                    onPick={(s) => apply(s.template)}
                  />
                  <Separator orientation="vertical" className="mx-1 h-5 data-vertical:self-center" />
                </>
              )}
              <PresetPicker presets={PRESETS} active={activePreset} onPick={(p) => apply(p.template)} />
            </div>

            <div className="grid min-h-0 gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <TemplateTabs
                draft={current}
                onEdit={(patch) => setDraft({ ...current, ...patch })}
                disabled={run != null}
                locale={activePreset ? { value: locale, onChange: setLocale } : null}
              />
              <RecordPreview
                records={preview.data}
                error={preview.error}
                loading={preview.isFetching}
                stale={preview.isPlaceholderData}
                onShuffle={() => void preview.refetch()}
              />
            </div>
          </fieldset>

          <DialogFooter className="items-center gap-4 sm:justify-between">
            {run ? (
              <>
                <GenerationProgress run={run} />
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                    Run in background
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="border-amber-500/50 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-400"
                    onClick={run.cancel}
                  >
                    <icons.abort /> Stop
                  </Button>
                </div>
              </>
            ) : (
              <>
                <GenerationOptions
                  partitions={partitions}
                  count={count}
                  onCountChange={setCount}
                  partition={partition}
                  onPartitionChange={setPartition}
                  rate={rate}
                  onRateChange={setRate}
                />
                <Button type="submit" disabled={preview.error != null || rateTooHigh}>
                  <icons.generate /> Generate {formatNumber(Number(count) || 0)}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
