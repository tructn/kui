import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { MOD_KEY } from "@/components/shortcut-hint";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useShortcut } from "@/hooks/use-shortcut";
import { icons } from "@/lib/icons";

import { cleanName, isEdited, MAX_NAME_LENGTH, suggestName, uniqueName, type SavedInsight } from "../saved";
import { useSavedInsights } from "../saved-store";
import { missingPart, type ChartSpec } from "../spec";

interface InsightMenuProps {
  clusterId: string;
  spec: ChartSpec;
  savedId: string | null;
  onOpen: (insight: SavedInsight) => void;
  onNew: () => void;
  /** The chart is now (or, with null, no longer) this saved insight. */
  onSaved: (id: string | null) => void;
}

type Naming = { mode: "create" | "rename"; initial: string };

/** Opens, creates, saves, renames and deletes the cluster's saved insights. */
export function InsightMenu({ clusterId, spec, savedId, onOpen, onNew, onSaved }: InsightMenuProps) {
  const all = useSavedInsights((s) => s.insights);
  const put = useSavedInsights((s) => s.put);
  const remove = useSavedInsights((s) => s.remove);
  const saved = useMemo(
    () => all.filter((i) => i.clusterId === clusterId).sort((a, b) => a.name.localeCompare(b.name)),
    [all, clusterId],
  );
  const current = saved.find((i) => i.id === savedId);
  const edited = isEdited(spec, current);
  const hasContent = spec.measures.length > 0 || spec.x !== null || spec.series !== null;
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
      const insight = { id: crypto.randomUUID(), name: uniqueName(name, namesExcept(null)), clusterId, spec, updatedAt: Date.now() };
      put(insight);
      onSaved(insight.id);
      toast.success(`Saved “${insight.name}”`);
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
          <Button variant="outline" size="sm" className="max-w-72" aria-label={`Insight: ${current?.name ?? "new, not saved"}${edited ? ", edited" : ""}`}>
            <icons.insights />
            <span className="truncate">{current?.name ?? "New insight"}</span>
            {edited && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" title="Edited" />}
            <icons.dropdown className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuItem onSelect={() => leave(onNew)}>
            <icons.add /> New insight
          </DropdownMenuItem>
          {saved.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-muted-foreground">Saved insights</DropdownMenuLabel>
              {saved.map((insight) => (
                <DropdownMenuItem
                  key={insight.id}
                  onSelect={() => insight.id !== savedId && leave(() => onOpen(insight))}
                  aria-current={insight.id === savedId ? "true" : undefined}
                >
                  {insight.id === savedId ? <icons.selected /> : <span aria-hidden className="size-4" />}
                  <span className="truncate">{insight.name}</span>
                  {insight.spec.topic && (
                    <span className="ml-auto max-w-28 shrink-0 truncate font-mono text-xs text-muted-foreground">
                      {insight.spec.topic}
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
                onSelect={() => setNaming({ mode: "create", initial: uniqueName(`${current.name} copy`, namesExcept(null)) })}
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
      <Button size="sm" disabled={!canSave} onClick={save} title={`Save (${MOD_KEY}S)`}>
        {current ? "Save" : "Save…"}
      </Button>

      <NameDialog naming={naming} onCancel={() => setNaming(null)} onSubmit={commitName} />

      <AlertDialog open={discarding !== null} onOpenChange={(open) => !open && setDiscarding(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard changes?</AlertDialogTitle>
            <AlertDialogDescription>
              {current ? `Your changes to “${current.name}” aren't saved.` : "This chart isn't saved."} They will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                discarding?.();
                setDiscarding(null);
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

interface NameDialogProps {
  naming: Naming | null;
  onCancel: () => void;
  onSubmit: (name: string) => void;
}

function NameDialog({ naming, onCancel, onSubmit }: NameDialogProps) {
  return (
    <Dialog open={naming !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-md">
        {/* Keyed so each opening starts from its own suggested name. */}
        {naming && <NameForm key={`${naming.mode}/${naming.initial}`} naming={naming} onSubmit={onSubmit} />}
      </DialogContent>
    </Dialog>
  );
}

function NameForm({ naming, onSubmit }: { naming: Naming; onSubmit: (name: string) => void }) {
  const [name, setName] = useState(naming.initial);
  const clean = cleanName(name);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (clean) onSubmit(clean);
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{naming.mode === "rename" ? "Rename insight" : "Save insight"}</DialogTitle>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="insight-name">Name</Label>
        <Input
          id="insight-name"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
        />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={!clean}>
          {naming.mode === "rename" ? "Rename" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}
