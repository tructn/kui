import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { create } from "zustand";

import { clusterKeys } from "@/features/clusters";
import { formatNumber } from "@/lib/format";

import { generatorApi } from "./api";
import type { GenerateProgress, GenerateRequest } from "./types";

export interface GenerationRun {
  clusterId: string;
  topic: string;
  progress: GenerateProgress | null;
  cancel: () => void;
}

interface GenerationState {
  /** The producer in flight. It lives here, not in the dialog, so closing the dialog or leaving the page keeps it going. */
  run: GenerationRun | null;
}

export const useGeneration = create<GenerationState>(() => ({ run: null }));

/** Starts producing; a second call while one is running does nothing. */
export function startGeneration(clusterId: string, request: GenerateRequest, queryClient: QueryClient): void {
  if (useGeneration.getState().run) return;
  const task = generatorApi.generate(clusterId, request, (progress) =>
    useGeneration.setState((s) => ({ run: s.run && { ...s.run, progress } })),
  );
  useGeneration.setState({
    run: { clusterId, topic: request.topic, progress: null, cancel: () => void task.cancel() },
  });
  void task.result
    .then((done) => {
      const took = done.elapsedMs < 1000 ? `${done.elapsedMs}ms` : `${(done.elapsedMs / 1000).toFixed(1)}s`;
      const stopped = done.sent + done.failed < done.total ? " (stopped)" : "";
      if (done.failed > 0) {
        toast.warning(`Produced ${formatNumber(done.sent)}, ${formatNumber(done.failed)} failed${stopped}`, {
          description: done.firstError ?? undefined,
        });
      } else {
        toast.success(`Produced ${formatNumber(done.sent)} messages to ${request.topic} in ${took}${stopped}`);
      }
    })
    .catch((e: unknown) => {
      toast.error("Couldn't generate messages", { description: e instanceof Error ? e.message : String(e) });
    })
    .finally(() => {
      useGeneration.setState({ run: null });
      // Message counts and the browser are now stale.
      void queryClient.invalidateQueries({ queryKey: clusterKeys.scope(clusterId) });
    });
}
