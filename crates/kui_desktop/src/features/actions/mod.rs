//! Actions: run a local Lambda function (through AWS SAM or the Lambda Test
//! Tool) for each message of a topic. The logic lives in the `kui_actions`
//! crate; this feature saves Actions, keeps their run logs, runs their linked
//! functions and adapts them to commands.

pub mod commands;
pub mod projects;
mod service;
pub mod store;

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use kui_actions::function::FunctionRun;
use kui_actions::model::FunctionProject;
use kui_actions::run::RunLog;
use kui_kafka::lock;

use projects::ProjectStore;
use store::ActionStore;

const MAX_PICKED: usize = 8;

/// Managed by Tauri next to `AppState`.
pub struct ActionsState {
    pub store: Mutex<ActionStore>,
    pub projects: Mutex<ProjectStore>,
    /// Folders picked in the native window but not linked yet, by the path the UI was shown.
    /// Linking names the path, so only the folder the user trusted is linked, even after
    /// they cancelled a later pick.
    picked_projects: Mutex<HashMap<String, FunctionProject>>,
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
            picked_projects: Mutex::default(),
            runs: Mutex::default(),
            functions: Mutex::default(),
        }
    }

    pub fn add_picked_project(&self, project: FunctionProject) {
        let dir = project.dir.display().to_string();
        let mut picked = lock(&self.picked_projects);
        // Each pick the user cancels leaves one behind; a few are enough for the open forms.
        if picked.len() >= MAX_PICKED {
            picked.clear();
        }
        picked.insert(dir, project);
    }

    pub fn take_picked_project(&self, dir: &str) -> Option<FunctionProject> {
        lock(&self.picked_projects).remove(dir)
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
            function.kill();
        }
    }
}

/// The `Tasks` id of an Action's run, so Stop goes through the shared cancel registry.
fn task_id(action_id: &str) -> String {
    format!("action:{action_id}")
}
