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
    /// `AWS_LAMBDA_RUNTIME_API` as Set up writes it.
    pub runtime_api: String,
}

/// `profiles` names the launch profiles or configurations that carry the variable.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum SetupResult {
    Written {
        path: String,
        profiles: Vec<String>,
    },
    /// The file couldn't be written; `text` is its whole new content for the user to paste.
    Manual {
        path: String,
        profiles: Vec<String>,
        text: String,
        reason: String,
    },
}
