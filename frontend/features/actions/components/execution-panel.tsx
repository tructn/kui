import { LoadingText } from "@/components/query-states";

import { useExecution } from "../queries";
import { ExecutionView } from "./execution-view";

/** One execution's detail, loaded when its tab opens. */
export function ExecutionPanel({ actionId, executionId }: { actionId: string; executionId: number }) {
  const execution = useExecution(actionId, executionId);
  const detail = execution.data;
  if (execution.isPending) return <LoadingText />;
  if (!detail) return <p className="p-4 text-sm text-muted-foreground">This execution is no longer in the history.</p>;
  return <ExecutionView detail={detail} />;
}
