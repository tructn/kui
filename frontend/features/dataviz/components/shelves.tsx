import { useDroppable } from "@dnd-kit/core";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import {
  aggregateLabel,
  aggregatesFor,
  COUNT_FIELD,
  measureLabel,
  shortPath,
  type ChartSpec,
  type DimensionSlot,
  type FieldKind,
  type MeasureSlot,
  type Shelf,
  withXFields,
  xFields,
} from "../spec";
import type { Aggregate, TimeBucket } from "../types";
import { FieldGlyph, SHELF_LABEL } from "./field-list";

const BUCKETS: { value: TimeBucket; label: string }[] = [
  { value: "minute", label: "Minute" },
  { value: "hour", label: "Hour" },
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];

const HINT: Record<Shelf, string> = {
  x: "Drop fields to group by: a category or a time. Add more to combine them",
  y: "Drop numbers to add up, or Count of messages",
  series: "Optional: split each group by another field, one color per value",
};

interface ShelvesProps {
  spec: ChartSpec;
  onChange: (change: (spec: ChartSpec) => ChartSpec) => void;
  kindOf: (path: string) => FieldKind | undefined;
}

export function Shelves({ spec, onChange, kindOf }: ShelvesProps) {
  const xs = xFields(spec);
  const setX = (index: number, slot: DimensionSlot | null) =>
    onChange((s) => withXFields(s, xFields(s).flatMap((d, i) => (i !== index ? [d] : slot ? [slot] : []))));
  const setSeries = (slot: DimensionSlot | null) => onChange((s) => ({ ...s, series: slot }));
  const setMeasures = (measures: MeasureSlot[]) => onChange((s) => ({ ...s, measures }));

  return (
    <div className="grid gap-2">
      <ShelfZone shelf="x" empty={xs.length === 0}>
        {xs.map((slot, i) => (
          <DimensionPill key={slot.path} slot={slot} onChange={(next) => setX(i, next)} />
        ))}
      </ShelfZone>
      <ShelfZone shelf="y" empty={spec.measures.length === 0}>
        {spec.measures.map((m, i) => (
          <MeasurePill
            key={`${m.path}/${i}`}
            measure={m}
            kind={m.path === null ? undefined : kindOf(m.path)}
            onChange={(next) => setMeasures(next ? spec.measures.map((x, j) => (j === i ? next : x)) : spec.measures.filter((_, j) => j !== i))}
          />
        ))}
      </ShelfZone>
      <ShelfZone shelf="series" empty={!spec.series}>
        {spec.series && <DimensionPill slot={spec.series} onChange={setSeries} />}
      </ShelfZone>
    </div>
  );
}

function ShelfZone({ shelf, empty, children }: { shelf: Shelf; empty: boolean; children: ReactNode }) {
  const { setNodeRef, isOver, active } = useDroppable({ id: shelf, data: { shelf } });
  return (
    <div className="flex items-center gap-3">
      <span className="w-14 shrink-0 text-xs font-medium text-muted-foreground">{SHELF_LABEL[shelf]}</span>
      <div
        ref={setNodeRef}
        aria-label={`${SHELF_LABEL[shelf]} shelf`}
        className={cn(
          "flex min-h-9 min-w-0 flex-1 flex-wrap items-center gap-1.5 rounded-lg border border-dashed px-1.5 py-1 transition-colors",
          active && "border-primary/40",
          isOver && "border-solid border-primary bg-primary/10",
        )}
      >
        {empty ? <span className="px-1 text-xs text-muted-foreground">{HINT[shelf]}</span> : children}
      </div>
    </div>
  );
}

function Pill({ children, onRemove, label }: { children: ReactNode; onRemove: () => void; label: string }) {
  return (
    <span className="inline-flex h-7 max-w-full items-center rounded-md border bg-card text-xs shadow-xs">
      {children}
      <Button variant="ghost" size="icon-xs" aria-label={`Remove ${label}`} onClick={onRemove} className="mr-0.5">
        <icons.clear />
      </Button>
    </span>
  );
}

function DimensionPill({ slot, onChange }: { slot: DimensionSlot; onChange: (slot: DimensionSlot | null) => void }) {
  const name = shortPath(slot.path);
  const content = (
    <>
      <FieldGlyph field={slot} />
      <span className="truncate font-mono">{name}</span>
      {slot.bucket && <span className="text-muted-foreground">· {slot.bucket}</span>}
    </>
  );
  return (
    <Pill label={name} onRemove={() => onChange(null)}>
      {slot.kind === "time" ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`${name}, grouped by ${slot.bucket ?? "value"}. Change period`}
              className="flex h-full min-w-0 items-center gap-1.5 rounded-l-md pr-1 pl-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {content}
              <icons.chevronDown aria-hidden className="size-3 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel className="text-xs">Group by</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={slot.bucket ?? ""}
              onValueChange={(bucket) => onChange({ ...slot, bucket: bucket as TimeBucket })}
            >
              {BUCKETS.map((b) => (
                <DropdownMenuRadioItem key={b.value} value={b.value}>
                  {b.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className="flex min-w-0 items-center gap-1.5 pr-1 pl-2">{content}</span>
      )}
    </Pill>
  );
}

interface MeasurePillProps {
  measure: MeasureSlot;
  kind: FieldKind | undefined;
  onChange: (measure: MeasureSlot | null) => void;
}

function MeasurePill({ measure, kind, onChange }: MeasurePillProps) {
  const label = measureLabel(measure);
  const choices = aggregatesFor(measure, kind);
  const glyph = <FieldGlyph field={measure.path === null ? COUNT_FIELD : { path: measure.path, kind: kind ?? "number" }} />;
  const body =
    measure.path === null ? (
      <span className="truncate">Messages</span>
    ) : (
      <>
        <span className="font-medium">{aggregateLabel(measure.aggregate)}</span>
        <span className="truncate font-mono">{shortPath(measure.path)}</span>
      </>
    );

  return (
    <Pill label={label} onRemove={() => onChange(null)}>
      {choices.length > 1 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`${label}. Change how it is combined`}
              className="flex h-full min-w-0 items-center gap-1.5 rounded-l-md pr-1 pl-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {glyph}
              {body}
              <icons.chevronDown aria-hidden className="size-3 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel className="text-xs">Combine values by</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={measure.aggregate}
              onValueChange={(aggregate) => onChange({ ...measure, aggregate: aggregate as Aggregate })}
            >
              {choices.map((a) => (
                <DropdownMenuRadioItem key={a} value={a}>
                  {aggregateLabel(a)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className="flex min-w-0 items-center gap-1.5 pr-1 pl-2">
          {glyph}
          {body}
        </span>
      )}
    </Pill>
  );
}
