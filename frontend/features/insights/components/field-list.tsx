import { useDraggable } from "@dnd-kit/core";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { icons, type IconComponent } from "@/lib/icons";
import { cn } from "@/lib/utils";

import type { ListedField } from "../fields";
import { COUNT_FIELD, shortPath, type ChartField, type FieldKind, type Shelf } from "../spec";

export const SHELF_LABEL: Record<Shelf, string> = { x: "X axis", y: "Y axis", series: "Color" };

const KIND_ICON: Record<FieldKind, IconComponent> = {
  number: icons.numberField,
  text: icons.textField,
  time: icons.timeField,
};

const KIND_NAME: Record<FieldKind, string> = { number: "number", text: "text", time: "time" };

/** Rendering thousands of rows of a wide schema makes dragging stutter; searching narrows it. */
const MAX_SHOWN = 300;

interface FieldListProps {
  fields: ListedField[];
  onAdd: (shelf: Shelf, field: ChartField) => void;
}

/** The sampled fields, grouped by what they do on a chart. Drag one to a shelf, or use its + menu. */
export function FieldList({ fields, onAdd }: FieldListProps) {
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const shown = (needle ? fields.filter((f) => f.path.toLowerCase().includes(needle)) : fields).slice(0, MAX_SHOWN);
  const payload = shown.filter((f) => !f.builtin);
  const groups: { title: string; fields: ListedField[] }[] = [
    { title: "Measures", fields: payload.filter((f) => f.kind === "number") },
    { title: "Dimensions", fields: payload.filter((f) => f.kind === "text") },
    { title: "Times", fields: payload.filter((f) => f.kind === "time") },
    { title: "Kafka", fields: shown.filter((f) => f.builtin) },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="relative">
        <icons.search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search fields"
          aria-label="Search fields"
          className="h-8 pl-7 text-xs"
        />
      </div>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        <FieldGroup title="Count">
          <FieldRow field={COUNT_FIELD} label="Count of messages" onAdd={onAdd} />
        </FieldGroup>
        {groups.map(
          (g) =>
            g.fields.length > 0 && (
              <FieldGroup key={g.title} title={g.title}>
                {g.fields.map((f) => (
                  <FieldRow key={f.path} field={f} label={shortPath(f.path)} coverage={f.coverage} onAdd={onAdd} />
                ))}
              </FieldGroup>
            ),
        )}
        {fields.length > 0 && shown.length === 0 && (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">No field matches.</p>
        )}
      </div>
    </div>
  );
}

function FieldGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-3">
      <h3 className="px-1.5 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

interface FieldRowProps {
  field: ChartField;
  label: string;
  coverage?: number;
  onAdd: (shelf: Shelf, field: ChartField) => void;
}

function FieldRow({ field, label, coverage, onAdd }: FieldRowProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `field:${field.path}`,
    data: { field },
  });
  const description = `${label}, ${field === COUNT_FIELD ? "messages" : KIND_NAME[field.kind]}`;

  return (
    <li className="group/field flex items-center gap-0.5 rounded-md hover:bg-accent">
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        aria-label={`Drag ${description} to a shelf`}
        title={field.path || label}
        className={cn(
          "flex min-w-0 flex-1 cursor-grab touch-none items-center gap-1.5 rounded-md px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:cursor-grabbing",
          isDragging && "opacity-40",
        )}
      >
        <icons.dragHandle aria-hidden className="size-3 shrink-0 text-muted-foreground/60 group-hover/field:text-muted-foreground" />
        <FieldGlyph field={field} />
        <span className="truncate font-mono text-xs">{label}</span>
        {coverage !== undefined && coverage < 0.995 && (
          <span className="ml-auto shrink-0 pl-1 text-[10px] text-muted-foreground tabular-nums" title="Share of sampled messages with this field">
            {Math.round(coverage * 100)}%
          </span>
        )}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Add ${description} to the chart`}
            className="opacity-0 group-hover/field:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
          >
            <icons.add />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel className="text-xs">Add to</DropdownMenuLabel>
          {(["x", "y", "series"] as const).map((shelf) => (
            <DropdownMenuItem key={shelf} onSelect={() => onAdd(shelf, field)}>
              {SHELF_LABEL[shelf]}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

export function FieldGlyph({ field }: { field: ChartField }) {
  const Icon = field === COUNT_FIELD ? icons.counts : KIND_ICON[field.kind];
  const tone = field.kind === "number" ? "text-chart-1" : field.kind === "time" ? "text-chart-3" : "text-chart-2";
  return <Icon aria-hidden className={cn("size-3.5 shrink-0", tone)} />;
}

/** What follows the pointer while a field is dragged. */
export function DraggedField({ field }: { field: ChartField }) {
  return (
    <div className="flex cursor-grabbing items-center gap-1.5 rounded-md border bg-popover px-2 py-1 font-mono text-xs shadow-lg">
      <FieldGlyph field={field} />
      {field === COUNT_FIELD ? "Count of messages" : shortPath(field.path)}
    </div>
  );
}
