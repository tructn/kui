import { useMemo, useState } from "react";
import { toast } from "sonner";

import { MOD_KEY } from "@/components/shortcut-hint";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useShortcut } from "@/hooks/use-shortcut";
import { icons } from "@/lib/icons";

import { isEdited, suggestName, uniqueName, type SavedChart } from "../saved";
import { useSavedCharts } from "../saved-store";
import { missingPart, type ChartSpec } from "../spec";
import { DiscardChangesDialog } from "./discard-changes-dialog";
import { NameDialog, type Naming } from "./name-dialog";

interface ChartMenuProps {
  clusterId: string;
  spec: ChartSpec;
  savedId: string | null;
  onOpen: (chart: SavedChart) => void;
  onNew: () => void;
  /** The chart is now (or, with null, no longer) this saved chart. */
  onSaved: (id: string | null) => void;
}

/** Opens, creates, saves, renames and deletes the cluster's saved charts. */
export function ChartMenu({ clusterId, spec, savedId, onOpen, onNew, onSaved }: ChartMenuProps) {
  const all = useSavedCharts((s) => s.charts);
  const put = useSavedCharts((s) => s.put);
  const remove = useSavedCharts((s) => s.remove);
  const saved = useMemo(
    () => all.filter((i) => i.clusterId === clusterId).sort((a, b) => a.name.localeCompare(b.name)),
    [all, clusterId]
  );
  const current = saved.find((i) => i.id === savedId);
  const edited = isEdited(spec, current);
  const hasContent = spec.measures.length > 0 || spec.x !== null;
  const canSave = missingPart(spec) === null && (!current || edited);
  const [naming, setNaming] = useState<Naming | null>(null);
  const [discarding, setDiscarding] = useState<(() => void) | null>(null);

  const namesExcept = (id: string | null) => saved.filter((i) => i.id !== id).map((i) => i.name);

  function save() {
    if (!canSave) return;
    if (current) {
      put({ ...current, spec, updatedAt: Date.now() });
      toast.success(`Saved “${current.name}”`);
    } else {
      setNaming({ mode: "create", initial: uniqueName(suggestName(spec), namesExcept(null)) });
    }
  }
  useShortcut("mod+s", save);

  function commitName(name: string) {
    if (naming?.mode === "rename" && current) {
      put({ ...current, name: uniqueName(name, namesExcept(current.id)) });
    } else {
      const chart = {
        id: crypto.randomUUID(),
        name: uniqueName(name, namesExcept(null)),
        clusterId,
        spec,
        updatedAt: Date.now(),
      };
      put(chart);
      onSaved(chart.id);
      toast.success(`Saved “${chart.name}”`);
    }
    setNaming(null);
  }

  function deleteCurrent() {
    if (!current) return;
    remove(current.id);
    onSaved(null);
    toast(`Deleted “${current.name}”`, {
      action: {
        label: "Undo",
        onClick: () => {
          put(current);
          onSaved(current.id);
        },
      },
    });
  }

  /** Runs `action`, first asking before it drops changes that aren't saved. */
  function leave(action: () => void) {
    if (edited || (!current && hasContent)) setDiscarding(() => action);
    else action();
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="max-w-72"
            aria-label={`Chart: ${current?.name ?? "new, not saved"}${edited ? ", edited" : ""}`}
          >
            <icons.dataViz />
            <span className="truncate">{current?.name ?? "New chart"}</span>
            {edited && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" title="Edited" />}
            <icons.dropdown className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuItem onSelect={() => leave(onNew)}>
            <icons.add /> New chart
          </DropdownMenuItem>
          {saved.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-muted-foreground">Saved charts</DropdownMenuLabel>
              {saved.map((chart) => (
                <DropdownMenuItem
                  key={chart.id}
                  onSelect={() => chart.id !== savedId && leave(() => onOpen(chart))}
                  aria-current={chart.id === savedId ? "true" : undefined}
                >
                  {chart.id === savedId ? <icons.selected /> : <span aria-hidden className="size-4" />}
                  <span className="truncate">{chart.name}</span>
                  {chart.spec.topic && (
                    <span className="ml-auto max-w-28 shrink-0 truncate font-mono text-xs text-muted-foreground">
                      {chart.spec.topic}
                    </span>
                  )}
                </DropdownMenuItem>
              ))}
            </>
          )}
          {current && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setNaming({ mode: "rename", initial: current.name })}>
                <icons.edit /> Rename…
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={missingPart(spec) !== null}
                onSelect={() =>
                  setNaming({ mode: "create", initial: uniqueName(`${current.name} copy`, namesExcept(null)) })
                }
              >
                <icons.copy /> Save as new…
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={deleteCurrent}>
                <icons.delete /> Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {missingPart(spec) === null && (
        <Button size="sm" disabled={!canSave} onClick={save} title={`Save (${MOD_KEY}S)`}>
          {current ? "Save" : "Save…"}
        </Button>
      )}

      <NameDialog naming={naming} onCancel={() => setNaming(null)} onSubmit={commitName} />

      <DiscardChangesDialog
        open={discarding !== null}
        chartName={current?.name ?? null}
        onCancel={() => setDiscarding(null)}
        onDiscard={() => {
          discarding?.();
          setDiscarding(null);
        }}
      />
    </>
  );
}
