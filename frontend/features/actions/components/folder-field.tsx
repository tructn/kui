import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import { folderName, LANGUAGES } from "../functions";
import type { Language } from "../types";

interface FolderFieldProps {
  folder: { dir: string; language: Language } | null;
  pending: boolean;
  error: string | undefined;
  onOpen: () => void;
}

export function FolderField({ folder, pending, error, onOpen }: FolderFieldProps) {
  return (
    <Field data-invalid={error != null || undefined}>
      <FieldLabel>Lambda artifact</FieldLabel>
      <div
        className={cn(
          "flex items-center gap-3 rounded-md border bg-muted/30 p-2 pl-3",
          error && "border-destructive",
        )}
      >
        {folder ? (
          <span className="flex min-w-0 flex-1 flex-col" title={folder.dir}>
            <span className="truncate text-sm font-medium">{folderName(folder.dir)}</span>
            <span className="text-xs text-muted-foreground">{LANGUAGES[folder.language].title}</span>
          </span>
        ) : (
          <span className="flex-1 text-sm text-muted-foreground">No artifact chosen</span>
        )}
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onOpen}>
          {pending ? <Spinner aria-hidden /> : <HugeiconsIcon icon={icons.openFolder} />}
          {folder ? "Change" : "Choose artifact"}
        </Button>
      </div>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
