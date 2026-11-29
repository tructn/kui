use std::path::PathBuf;

use serde::{Deserialize, Serialize};

/// Where an Action's function lives on this machine. Saved apart from the
/// Action, so it never travels in a shared actions file.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FunctionProject {
    /// Only ever set from a folder the user picked in a native window.
    pub dir: PathBuf,
    pub language: Language,
    /// Empty when the language finds its entry point itself (Go, Rust, a .NET executable).
    #[serde(default)]
    pub handler: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Language {
    Dotnet,
    Node,
    Python,
    Go,
    Rust,
}

/// What the new-action form learns from a folder before the Action exists. The
/// folder itself stays in Rust until the Action is saved and linked.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PickedFolder {
    pub dir: String,
    pub language: Language,
    pub handler: String,
    pub needs_handler: bool,
    /// Empty when no valid name could be made from the template or the folder.
    pub function_name: String,
}

/// A linked project as the UI shows it, worked out from its files on each read.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectView {
    pub dir: String,
    pub language: Language,
    pub handler: String,
    pub needs_handler: bool,
    /// The file Set up writes, relative to `dir`.
    pub config_file: String,
    /// `AWS_LAMBDA_RUNTIME_API` as Set up and Start pass it.
    pub runtime_api: String,
    pub launch: Launch,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Launch {
    Ready { command: String },
    Blocked { message: String },
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SetupResult {
    pub path: String,
    /// The launch profiles or configurations that now carry the variable.
    pub profiles: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FunctionOutput {
    pub state: FunctionState,
    pub lines: Vec<OutputLine>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum FunctionState {
    Idle,
    Running,
    Stopping,
    Stopped,
    Exited { code: Option<i32> },
    Failed { message: String },
}

impl FunctionState {
    pub fn is_active(&self) -> bool {
        matches!(self, FunctionState::Running | FunctionState::Stopping)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OutputLine {
    pub seq: u64,
    pub stream: Stream,
    pub text: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Stream {
    Stdout,
    Stderr,
    /// What KUI itself reports: the command it runs and how it ended.
    Kui,
}
