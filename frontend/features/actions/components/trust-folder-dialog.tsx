import { HugeiconsIcon } from "@hugeicons/react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { icons } from "@/lib/icons";

interface TrustFolderDialogProps {
  /** The folder just picked; null keeps the dialog closed. */
  dir: string | null;
  onTrust: () => void;
  onCancel: () => void;
}

/** Start builds and runs the folder's code and Set up writes into it, so a cloned repo is only linked once trusted. */
export function TrustFolderDialog({ dir, onTrust, onCancel }: TrustFolderDialogProps) {
  return (
    <AlertDialog open={dir != null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="text-amber-600 dark:text-amber-400">
            <HugeiconsIcon icon={icons.warning} />
          </AlertDialogMedia>
          <AlertDialogTitle>Do you trust the authors of this folder?</AlertDialogTitle>
          <AlertDialogDescription>
            KUI builds and runs the code in this folder when you press Start, and writes its IDE launch settings when
            you press Set up. Only link folders whose authors you trust.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p className="rounded-md bg-muted px-2 py-1.5 font-mono text-xs break-all">{dir}</p>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onTrust}>Trust and link</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
