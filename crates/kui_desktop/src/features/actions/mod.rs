//! Actions: run a local Lambda function (through AWS SAM or the Lambda Test
//! Tool) for each message of a topic. The logic lives in the `kui_actions`
//! crate; this feature saves Actions, keeps their run logs, runs their linked
//! functions and adapts them to commands.

pub mod commands;
pub mod projects;
pub mod store;

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use kui_actions::function::FunctionRun;
use kui_actions::model::FunctionProject;
use kui_actions::run::RunLog;

use crate::lock::lock;
use projects::ProjectStore;
use store::ActionStore;

/// Managed by Tauri next to `AppState`.
pub struct ActionsState {
    pub store: Mutex<ActionStore>,
    pub projects: Mutex<ProjectStore>,
    /// The folder picked for an Action that isn't saved yet; linked once it is.
    pending_project: Mutex<Option<FunctionProject>>,
    /// Kept after a run ends, so its history stays readable.
    runs: Mutex<HashMap<String, Arc<RunLog>>>,
    /// Each Action's function process, kept after it exits so its console stays readable.
    functions: Mutex<HashMap<String, Arc<FunctionRun>>>,
}

impl ActionsState {
    pub fn new(store: ActionStore, projects: ProjectStore) -> Self {
        Self {
            store: Mutex::new(store),
            projects: Mutex::new(projects),
            pending_project: Mutex::default(),
            runs: Mutex::default(),
            functions: Mutex::default(),
        }
    }

    pub fn set_pending_project(&self, project: FunctionProject) {
        *lock(&self.pending_project) = Some(project);
    }

    pub fn take_pending_project(&self) -> Option<FunctionProject> {
        lock(&self.pending_project).take()
    }

    pub fn log(&self, action_id: &str) -> Arc<RunLog> {
        lock(&self.runs).entry(action_id.to_string()).or_insert_with(|| Arc::new(RunLog::new(action_id))).clone()
    }

    fn is_active(&self, action_id: &str) -> bool {
        lock(&self.runs).get(action_id).is_some_and(|log| log.status().state.is_active())
    }

    fn forget(&self, action_id: &str) {
        lock(&self.runs).remove(action_id);
        if let Some(function) = lock(&self.functions).remove(action_id) {
            function.stop();
        }
    }

    fn function(&self, action_id: &str) -> Option<Arc<FunctionRun>> {
        lock(&self.functions).get(action_id).cloned()
    }

    fn function_is_active(&self, action_id: &str) -> bool {
        self.function(action_id).is_some_and(|f| f.is_active())
    }

    fn set_function(&self, action_id: &str, run: FunctionRun) {
        lock(&self.functions).insert(action_id.to_string(), Arc::new(run));
    }

    /// When KUI quits: the functions' processes would otherwise outlive it.
    pub fn stop_functions(&self) {
        for function in lock(&self.functions).values() {
            function.stop();
        }
    }
}

/// The `Tasks` id of an Action's run, so Stop goes through the shared cancel registry.
fn task_id(action_id: &str) -> String {
    format!("action:{action_id}")
}
