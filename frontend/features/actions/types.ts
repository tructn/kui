// Mirrors `crates/kui_actions/src/model.rs`.

export type StartFrom = "latest" | "earliest";

export interface Source {
  topic: string;
  groupId: string;
  startFrom: StartFrom;
}

export interface LambdaTarget {
  endpoint: string;
  functionName: string;
  timeoutSecs: number;
  concurrency: number;
}

export type Executor = { kind: "localLambda" } & LambdaTarget;

export interface Action {
  /** Empty for an Action that hasn't been saved yet. */
  id: string;
  name: string;
  clusterId: string;
  source: Source;
  executor: Executor;
}

export type RunState =
  | { kind: "stopped" }
  | { kind: "starting" }
  | { kind: "running" }
  | { kind: "processing" }
  | { kind: "stopping" }
  | { kind: "failed"; message: string };

export interface RunStatus {
  actionId: string;
  state: RunState;
  processed: number;
  failed: number;
  inFlight: number;
  startedAt: number | null;
}

export type ExecutionStatus = "succeeded" | "functionError" | "failed" | "timedOut";

export interface ExecutionSummary {
  id: number;
  partition: number;
  offset: number;
  timestamp: number | null;
  key: string | null;
  status: ExecutionStatus;
  startedAt: number;
  durationMs: number;
  error: string | null;
}

export interface Body {
  text: string;
  truncated: boolean;
}

export interface ExecutionDetail extends ExecutionSummary {
  function: string;
  request: Body | null;
  response: Body | null;
}

// Mirrors `crates/kui_actions/src/model/function.rs`.

export type Language = "dotnet" | "node" | "python" | "go" | "rust";

/** What a folder holds, read before the Action it belongs to is saved. */
export interface PickedFolder {
  dir: string;
  language: Language;
  handler: string;
  needsHandler: boolean;
  /** Empty when no valid name could be made from the template or the folder. */
  functionName: string;
}

/** The function linked to an Action on this machine. */
export interface ProjectView {
  dir: string;
  language: Language;
  handler: string;
  needsHandler: boolean;
  /** Relative to `dir`. */
  configFile: string;
  runtimeApi: string;
}

/** `profiles` names the launch profiles or configurations that carry the variable. */
export type SetupResult =
  | { kind: "written"; path: string; profiles: string[] }
  /** The file couldn't be written; `text` is its whole new content for the user to paste. */
  | { kind: "manual"; path: string; profiles: string[]; text: string; reason: string };

export type ManualSetup = Extract<SetupResult, { kind: "manual" }>;

export type EndpointCheck =
  | { kind: "ready" }
  | { kind: "notRunning"; message: string }
  | { kind: "unexpected"; message: string };

/** What `start_test_tool` found or did. */
export type TestToolStart = { kind: "alreadyRunning" } | { kind: "started" };
