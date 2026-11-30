import { useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { cn } from "@/lib/utils";

import { type ExecutorKind } from "../destinations";
import { draftProblems, newDraft, withName } from "../draft";
import { folderName } from "../functions";
import { randomActionName } from "../names";
import { useSaveAction } from "../queries";
import type { Action, LambdaTarget } from "../types";
import { FunctionFields } from "./function-fields";
import { GeneralFields } from "./general-fields";
import { RuntimeFields } from "./runtime-fields";
import { TrustFolderDialog } from "./trust-folder-dialog";
import { useFunctionFolder } from "./use-function-folder";

interface ActionEditorFormProps {
  clusterId: string;
  /** The Action to edit; null creates one. */
  action: Action | null;
  /** Where a new Action sends messages; ignored when editing. */
  kind: ExecutorKind;
  /** Rendered above the fields; the sheet brings its own. */
  header: ReactNode;
  /** Sections for the end of the form that only apply to a saved Action. */
  extraSections?: ReactNode;
  /** Locks every field and button, e.g. while the function runs. */
  locked?: boolean;
  autoFocus?: boolean;
  /** Shows a Cancel button when given; a form that stays on the page has nothing to cancel. */
  onCancel?: () => void;
  onSaved?: (saved: Action) => void;
  className?: string;
}

export function ActionEditorForm({
  clusterId,
  action,
  kind,
  header,
  extraSections,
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
  const save = useSaveAction(clusterId);

  const setTarget = (patch: Partial<LambdaTarget>) =>
    setDraft((d) => ({ ...d, executor: { ...d.executor, ...patch } }));
  const setName = (name: string) => setDraft((d) => withName(d, name));
  const folder = useFunctionFolder(action, draft.executor.endpoint, (found) => {
    if (found.functionName) setTarget({ functionName: found.functionName });
    if (!nameTouched) setName(folderName(found.dir));
  });

  const target = draft.executor;
  const named = action || draft.name.trim() ? draft : withName(draft, fallbackName);
  const problems = draftProblems(named);
  const errors = showErrors ? problems : {};
  const folderError = showErrors && folder.folder == null ? "Open the function's folder" : undefined;
  const handlerError =
    showErrors && folder.folder?.needsHandler && !folder.handler.trim() ? "Enter the handler" : undefined;
  const busy = save.isPending || folder.busy || locked;
  const failure = save.error?.message ?? folder.error;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setShowErrors(true);
    if (Object.keys(problems).length > 0 || folderError || handlerError) return;
    try {
      const saved = await save.mutateAsync(named);
      // A retry after a failed link must update this Action, not create a second one.
      setDraft({ ...named, id: saved.id });
      await folder.applyAfterSave(saved.id);
      onSaved?.(saved);
    } catch {
      // Shown below from the mutation's error; the form stays open to fix it.
    }
  }

  return (
    <form onSubmit={submit} className={cn("flex min-h-0 flex-1 flex-col", className)} noValidate>
      {header}
      <TrustFolderDialog
        dir={folder.untrusted?.dir ?? null}
        onTrust={() => folder.untrusted && folder.trust(folder.untrusted)}
        onCancel={folder.cancelTrust}
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5">
        <fieldset disabled={busy} className="min-w-0">
          <FunctionFields folder={folder} folderError={folderError} handlerError={handlerError} />
          <GeneralFields
            clusterId={clusterId}
            draft={draft}
            fallbackName={action ? undefined : fallbackName}
            errors={errors}
            autoFocus={autoFocus}
            onNameChange={(name) => {
              setNameTouched(true);
              setName(name);
            }}
            onTopicChange={(topic) => setDraft((d) => ({ ...d, source: { ...d.source, topic } }))}
          />
          <RuntimeFields target={target} errors={errors} onChange={setTarget} />
          {extraSections}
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
