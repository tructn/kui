import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { SearchableSelect } from "@/components/searchable-select";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useTopics } from "@/features/topics";
import { cn } from "@/lib/utils";

import { defaultGroupId, draftProblems, MAX_TIMEOUT_SECS, newDraft } from "../draft";
import { type ExecutorKind } from "../destinations";
import { folderName, LANGUAGES } from "../functions";
import { randomActionName } from "../names";
import {
  useFunctionProject,
  useLinkPickedFolder,
  usePickFolder,
  useSaveAction,
  useSetHandler,
  useSetUpFunction,
} from "../queries";
import type { Action, LambdaTarget, Language, PickedFolder } from "../types";
import { FolderField } from "./folder-field";
import { TrustFolderDialog } from "./trust-folder-dialog";

interface ActionEditorFormProps {
  clusterId: string;
  /** The Action to edit; null creates one. */
  action: Action | null;
  /** Where a new Action sends messages; ignored when editing. */
  kind: ExecutorKind;
  /** Rendered above the fields; the sheet brings its own. */
  header: ReactNode;
  /** Locks every field and button, e.g. while the function runs. */
  locked?: boolean;
  autoFocus?: boolean;
  /** Shows a Cancel button when given; a form that stays on the page has nothing to cancel. */
  onCancel?: () => void;
  onSaved?: (saved: Action) => void;
  className?: string;
}

/** What the form needs to know about the folder, whether just opened for a new Action or linked to a saved one. */
interface Folder {
  dir: string;
  language: Language;
  handler: string;
  needsHandler: boolean;
}

export function ActionEditorForm({
  clusterId,
  action,
  kind,
  header,
  locked = false,
  autoFocus = false,
  onCancel,
  onSaved,
  className,
}: ActionEditorFormProps) {
  const [draft, setDraft] = useState<Action>(() => action ?? newDraft(clusterId, kind));
  // A new Action takes its name from the folder until the user types one.
  const [nameTouched, setNameTouched] = useState(action != null);
  // Shown as the placeholder and used when a new Action is saved without a name, like Docker's container names.
  const [fallbackName] = useState(randomActionName);
  const [showErrors, setShowErrors] = useState(false);
  const topics = useTopics(clusterId);
  const save = useSaveAction(clusterId);
  const pick = usePickFolder();
  const link = useLinkPickedFolder();
  const setHandler = useSetHandler();
  const setUp = useSetUpFunction();
  const project = useFunctionProject(action?.id ?? null);
  // Only a new Action keeps its folder here; a saved one links it as soon as it is trusted.
  const [picked, setPicked] = useState<PickedFolder | null>(null);
  // Picked but not yet trusted; nothing is linked or shown until the user says they trust it.
  const [untrusted, setUntrusted] = useState<PickedFolder | null>(null);
  const [handlerEdit, setHandlerEdit] = useState<string | null>(null);

  const target = draft.executor;
  const runsFunction = target.runtime === "testTool";
  const folder: Folder | null = (action ? project.data : picked) ?? null;
  const handler = handlerEdit ?? folder?.handler ?? "";
  const named = action || draft.name.trim() ? draft : withName(draft, fallbackName);
  const problems = draftProblems(named);
  const errors = showErrors ? problems : {};
  const folderError = showErrors && runsFunction && folder == null ? "Open the function's folder" : undefined;
  const handlerError = showErrors && folder?.needsHandler && !handler.trim() ? "Enter the handler" : undefined;
  const topicNames = (topics.data ?? []).filter((t) => !t.internal).map((t) => t.name).sort();
  const busy = save.isPending || link.isPending || setHandler.isPending || locked;

  function setTarget(patch: Partial<LambdaTarget>) {
    setDraft((d) => ({ ...d, executor: { ...d.executor, ...patch } }));
  }
  function setName(name: string) {
    setDraft((d) => withName(d, name));
  }

  /** The launch settings are only for debugging from an IDE, so a failure doesn't undo the save. */
  async function writeLaunchSettings(actionId: string) {
    try {
      await setUp.mutateAsync(actionId);
    } catch (error) {
      toast.warning("Couldn't write the launch settings", {
        description: error instanceof Error ? error.message : String(error),
      });
    }
  }

  function openFolder() {
    pick.mutate(undefined, { onSuccess: (found) => found && setUntrusted(found) });
  }

  /** A saved Action links the folder right away; a new one keeps it until it is saved. */
  function trustFolder(found: PickedFolder) {
    setUntrusted(null);
    setHandlerEdit(null);
    if (action) {
      link.mutate({ actionId: action.id, dir: found.dir }, { onSuccess: () => void writeLaunchSettings(action.id) });
      return;
    }
    setPicked(found);
    if (found.functionName) setTarget({ functionName: found.functionName });
    if (!nameTouched) setName(folderName(found.dir));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setShowErrors(true);
    if (Object.keys(problems).length > 0 || folderError || handlerError) return;
    try {
      const saved = await save.mutateAsync(named);
      // A retry after a failed link must update this Action, not create a second one.
      setDraft({ ...named, id: saved.id });
      if (picked) await link.mutateAsync({ actionId: saved.id, dir: picked.dir });
      if (folder && handler.trim() !== folder.handler) {
        await setHandler.mutateAsync({ actionId: saved.id, handler });
      }
      if (picked || (folder && handler.trim() !== folder.handler)) await writeLaunchSettings(saved.id);
      setPicked(null);
      onSaved?.(saved);
    } catch {
      // Shown below from the mutation's error; the form stays open to fix it.
    }
  }

  const failure = (save.error ?? link.error ?? setHandler.error ?? pick.error)?.message;

  return (
    <form onSubmit={submit} className={cn("flex min-h-0 flex-1 flex-col", className)} noValidate>
      {header}
      <TrustFolderDialog
        dir={untrusted?.dir ?? null}
        onTrust={() => untrusted && trustFolder(untrusted)}
        onCancel={() => setUntrusted(null)}
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5">
        <fieldset disabled={busy} className="min-w-0">
          <Section title="General">
            <Field data-invalid={errors.name != null || undefined}>
              <FieldLabel htmlFor="action-name">Action name</FieldLabel>
              <Input
                id="action-name"
                value={draft.name}
                placeholder={action ? undefined : fallbackName}
                aria-invalid={errors.name != null}
                autoFocus={autoFocus}
                onChange={(e) => {
                  setNameTouched(true);
                  setName(e.target.value);
                }}
              />
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
            <Field data-invalid={errors.topic != null || undefined}>
              <FieldLabel htmlFor="action-topic">Source topic</FieldLabel>
              <SearchableSelect
                id="action-topic"
                className="font-mono"
                value={draft.source.topic}
                options={topicNames}
                onChange={(topic) => setDraft((d) => ({ ...d, source: { ...d.source, topic } }))}
                placeholder={topics.isPending ? "Loading topics…" : "Choose a topic"}
                searchLabel="Search topics"
                emptyText={topics.isPending ? "Loading topics…" : "No matching topics."}
                invalid={errors.topic != null}
              />
              {errors.topic && <FieldError>{errors.topic}</FieldError>}
            </Field>
          </Section>

          {runsFunction && (
            <Section title="Function">
              <FolderField
                folder={folder}
                pending={pick.isPending || link.isPending}
                error={folderError}
                onOpen={openFolder}
              />
              {folder?.needsHandler && (
                <Field data-invalid={handlerError != null || undefined}>
                  <FieldLabel htmlFor="action-handler">Handler</FieldLabel>
                  <Input
                    id="action-handler"
                    className="font-mono"
                    placeholder={LANGUAGES[folder.language].handlerPlaceholder}
                    value={handler}
                    aria-invalid={handlerError != null}
                    spellCheck={false}
                    autoComplete="off"
                    onChange={(e) => setHandlerEdit(e.target.value)}
                  />
                  {handlerError && <FieldError>{handlerError}</FieldError>}
                </Field>
              )}
            </Section>
          )}

          <Section title="Runtime">
            <Field data-invalid={errors.functionName != null || undefined}>
              <FieldLabel htmlFor="action-function">Function name</FieldLabel>
              <Input
                id="action-function"
                className="font-mono"
                value={target.functionName}
                aria-invalid={errors.functionName != null}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => setTarget({ functionName: e.target.value.trim() })}
              />
              {errors.functionName && <FieldError>{errors.functionName}</FieldError>}
            </Field>
            <Field data-invalid={errors.endpoint != null || undefined}>
              <FieldLabel htmlFor="action-endpoint">Endpoint</FieldLabel>
              <Input
                id="action-endpoint"
                className="font-mono"
                value={target.endpoint}
                aria-invalid={errors.endpoint != null}
                onChange={(e) => setTarget({ endpoint: e.target.value })}
              />
              {errors.endpoint && <FieldError>{errors.endpoint}</FieldError>}
            </Field>
            <Field data-invalid={errors.timeoutSecs != null || undefined}>
              <FieldLabel htmlFor="action-timeout">Timeout (seconds)</FieldLabel>
              <Input
                id="action-timeout"
                type="number"
                min={1}
                max={MAX_TIMEOUT_SECS}
                className="font-mono"
                value={Number.isNaN(target.timeoutSecs) ? "" : target.timeoutSecs}
                aria-invalid={errors.timeoutSecs != null}
                onChange={(e) => setTarget({ timeoutSecs: e.target.valueAsNumber })}
              />
              {errors.timeoutSecs && <FieldError>{errors.timeoutSecs}</FieldError>}
            </Field>
          </Section>

          {failure && <FieldError className="pb-4">{failure}</FieldError>}
        </fieldset>
      </div>

      <div className="flex shrink-0 flex-row items-center justify-end gap-2 border-t bg-muted/30 p-4 px-5">
        {locked && <span className="mr-auto text-xs text-muted-foreground">Stop the function to edit.</span>}
        {onCancel && (
          <Button type="button" variant="ghost" disabled={locked} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {action || save.data ? "Save" : "Create"}
        </Button>
      </div>
    </form>
  );
}

function withName(draft: Action, name: string): Action {
  return { ...draft, name, source: { ...draft.source, groupId: defaultGroupId(name) } };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-b py-5 first:pt-6 last:border-b-0">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}
