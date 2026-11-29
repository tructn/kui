//! What the Actions commands do, without Tauri types: saving and sharing Actions here,
//! running them in `run`, and their linked local functions in `function`.

pub mod function;
pub mod run;

use kui_actions::model::{Action, RunStatus};
use kui_actions::share;
use kui_kafka::lock;

use super::ActionsState;
use crate::error::{Error, Result};
use crate::file_name::safe_stem;

/// Creates (empty id) or updates an Action. A running one must be stopped first,
/// so a run never uses settings the user no longer sees.
pub fn save(actions: &ActionsState, action: Action) -> Result<Action> {
    if !action.id.is_empty() && actions.is_active(&action.id) {
        return Err(Error::msg("Stop the action before changing it"));
    }
    lock(&actions.store).save(action)
}

pub fn delete(actions: &ActionsState, action_id: &str) -> Result<()> {
    if actions.is_active(action_id) {
        return Err(Error::msg("Stop the action before deleting it"));
    }
    lock(&actions.store).delete(action_id)?;
    lock(&actions.projects).remove(action_id)?;
    actions.forget(action_id);
    Ok(())
}

/// An actions file teammates can import.
pub struct SharedFile {
    pub file_name: String,
    pub json: String,
}

/// The Actions in `action_ids` as a file named after the Action when there is only one.
pub fn shared_file(actions: &ActionsState, cluster_id: &str, action_ids: &[String]) -> Result<SharedFile> {
    let chosen: Vec<Action> =
        lock(&actions.store).list(cluster_id).into_iter().filter(|a| action_ids.contains(&a.id)).collect();
    let file_name = match chosen.as_slice() {
        [] => return Err(Error::msg("Choose at least one action to export")),
        [one] => format!("{}.kui-actions.json", safe_stem(&one.name, "action").to_lowercase()),
        _ => "kui-actions.json".to_string(),
    };
    Ok(SharedFile { file_name, json: share::export(&chosen)? })
}

pub fn statuses(actions: &ActionsState, cluster_id: &str) -> Vec<RunStatus> {
    let ids: Vec<String> = lock(&actions.store).list(cluster_id).into_iter().map(|a| a.id).collect();
    ids.iter().map(|id| actions.log(id).status()).collect()
}
