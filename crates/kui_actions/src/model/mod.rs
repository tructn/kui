//! Data that crosses IPC (camelCase) and is saved to `actions.json`.
//! Mirrored by hand in `frontend/features/actions/types.ts`.

mod action;
mod endpoint;
mod execution;
mod function;

pub use action::{Action, Executor, LambdaTarget, Source, StartFrom};
pub use endpoint::{EndpointCheck, TestToolStart};
pub use execution::{Body, ExecutionDetail, ExecutionStatus, ExecutionSummary, RunState, RunStatus};
pub use function::{FunctionProject, Language, PickedFolder, ProjectView, SetupResult};
