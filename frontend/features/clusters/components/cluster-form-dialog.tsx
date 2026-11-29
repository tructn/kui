import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import { emptyCluster, type ClusterConfig } from "../types";
import { ClusterForm } from "./cluster-form/cluster-form";

interface ClusterFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Cluster to edit; omit to create a new one. */
  cluster?: ClusterConfig;
  onSaved?: (cluster: ClusterConfig) => void;
}

export function ClusterFormDialog({ open, onOpenChange, cluster, onSaved }: ClusterFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{cluster ? "Edit cluster" : "Add cluster"}</DialogTitle>
          <DialogDescription>Connection settings are stored locally on this machine.</DialogDescription>
        </DialogHeader>
        {/* Mounting the form only while open resets its state each time. */}
        {open && (
          <ClusterForm
            initial={cluster ?? emptyCluster()}
            onSaved={(saved) => {
              onOpenChange(false);
              onSaved?.(saved);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
