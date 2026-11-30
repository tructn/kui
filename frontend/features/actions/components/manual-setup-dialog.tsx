import { CopyButton, CopyIndicator, useCopy } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { useManualSetup } from "../manual-setup-store";

/** Shown when KUI couldn't write the launch settings itself: the user replaces the file's content by hand. */
export function ManualSetupDialog() {
  const manual = useManualSetup((s) => s.manual);
  const { copied, copy } = useCopy();
  const close = () => useManualSetup.setState({ manual: null });

  return (
    <Dialog open={manual != null} onOpenChange={(open) => !open && close()}>
      {manual && (
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Paste the launch settings</DialogTitle>
            <DialogDescription>
              KUI couldn&apos;t write the file, so copy the content below and replace everything in it. It adds{" "}
              {manual.profiles.join(", ")}. On Windows, Controlled folder access (Windows Security › Ransomware
              protection) can block KUI; allow KUI there to have it write the file next time.
            </DialogDescription>
          </DialogHeader>
          <p className="text-xs text-muted-foreground wrap-anywhere">{manual.reason}</p>
          <div className="flex items-center gap-1 rounded-md bg-muted px-2 py-1">
            <span className="min-w-0 flex-1 font-mono text-xs break-all">{manual.path}</span>
            <CopyButton value={manual.path} label="Copy path" />
          </div>
          <pre
            aria-label="Launch settings"
            tabIndex={0}
            className="max-h-80 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs"
          >
            {manual.text}
          </pre>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Close
            </Button>
            <Button onClick={() => copy(manual.text)}>
              <CopyIndicator copied={copied} />
              {copied ? "Copied" : "Copy content"}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
