import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { create } from "zustand";

import { clusterKeys } from "@/features/clusters";
import { formatNumber } from "@/lib/format";

import { generatorApi } from "./api";
import type { GenerateProgress, GenerateRequest } from "./types";
import { pickRunVerb } from "./verbs";

export interface GenerationRun {
  clusterId: string;
  topic: string;
  /** Picked once per run so it doesn't change while the row is on screen. */
  verb: string;
  progress: GenerateProgress | null;
  cancel: () => void;
}

interface GenerationState {
  /**
   * Producers in flight, one per topic, keyed by `runKey`. They live here, not in the dialog, so closing the
   * dialog or leaving the page keeps them going.
   */
  runs: Record<string, GenerationRun>;
}

export const useGeneration = create<GenerationState>(() => ({ runs: {} }));

export function runKey(clusterId: string, topic: string): string {
  return `${clusterId}/${topic}`;
}

function updateRun(key: string, patch: (run: GenerationRun) => GenerationRun | null): void {
  useGeneration.setState((s) => {
    const run = s.runs[key];
    if (!run) return s;
    const next = patch(run);
    // Assigning in place keeps the key's insertion order, so sidebar rows don't reshuffle on progress.
    if (next) return { runs: { ...s.runs, [key]: next } };
    const { [key]: _, ...rest } = s.runs;
    return { runs: rest };
  });
}

/** Starts producing into a topic; a second call while that topic is already running does nothing. */
export function startGeneration(clusterId: string, request: GenerateRequest, queryClient: QueryClient): void {
  const key = runKey(clusterId, request.topic);
  if (useGeneration.getState().runs[key]) return;
  const task = generatorApi.generate(clusterId, request, (progress) =>
    updateRun(key, (run) => ({ ...run, progress })),
  );
  useGeneration.setState((s) => ({
    runs: {
      ...s.runs,
      [key]: {
        clusterId,
        topic: request.topic,
        verb: pickRunVerb(Object.values(s.runs).map((r) => r.verb)),
        progress: null,
        cancel: () => void task.cancel(),
      },
    },
  }));
  void task.result
    .then((done) => {
      const took = done.elapsedMs < 1000 ? `${done.elapsedMs}ms` : `${(done.elapsedMs / 1000).toFixed(1)}s`;
      const stopped = done.sent + done.failed < done.total ? " (stopped)" : "";
      if (done.failed > 0) {
        toast.warning(
          `Produced ${formatNumber(done.sent)} to ${request.topic}, ${formatNumber(done.failed)} failed${stopped}`,
          { description: done.firstError ?? undefined },
        );
      } else {
        toast.success(`Produced ${formatNumber(done.sent)} messages to ${request.topic} in ${took}${stopped}`);
      }
    })
    .catch((e: unknown) => {
      toast.error(`Couldn't generate messages for ${request.topic}`, {
        description: e instanceof Error ? e.message : String(e),
      });
    })
    .finally(() => {
      updateRun(key, () => null);
      // Message counts and the browser are now stale.
      void queryClient.invalidateQueries({ queryKey: clusterKeys.scope(clusterId) });
    });
}
