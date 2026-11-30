use std::path::PathBuf;

use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use kui_actions::function::{self, Host};
use kui_actions::model::{
    Action, EndpointCheck, ExecutionDetail, ExecutionSummary, FunctionProject, PickedFolder, ProjectView, RunStatus,
    SetupResult, TestToolStart,
};
use kui_actions::{lambda, share};
use kui_kafka::lock;

use super::{ActionsState, service};
use crate::blocking::run_blocking;
use crate::error::{Error, Result};
use crate::state::AppState;

#[tauri::command]
pub fn list_actions(actions: State<'_, ActionsState>, cluster_id: String) -> Vec<Action> {
    lock(&actions.store).list(&cluster_id)
}

#[tauri::command]
pub fn save_action(actions: State<'_, ActionsState>, action: Action) -> Result<Action> {
    service::save(&actions, action)
}

#[tauri::command]
pub fn delete_action(actions: State<'_, ActionsState>, action_id: String) -> Result<()> {
    service::delete(&actions, &action_id)
}

/// Asks for an actions file a teammate shared and adds its Actions to
/// `cluster_id`. `None` when the user cancels. Rust opens the window and reads
/// the file, so the webview never gets file-system access.
#[tauri::command]
pub async fn import_actions(
    window: WebviewWindow,
    actions: State<'_, ActionsState>,
    cluster_id: String,
) -> Result<Option<Vec<Action>>> {
    let shared = run_blocking(move || {
        let chosen = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Import actions")
            .add_filter("JSON", &["json"])
            .blocking_pick_file();
        let Some(chosen) = chosen else { return Ok(None) };
        let path = chosen.as_path().ok_or_else(|| Error::msg("Can't open a file from that location"))?;
        Ok(Some(share::parse(&share::read_file(path)?)?))
    })
    .await?;
    let Some(shared) = shared else { return Ok(None) };
    Ok(Some(lock(&actions.store).import(&cluster_id, shared)?))
}

/// Asks where to save, then writes the Actions in `action_ids` to a file
/// teammates can import. Returns the path, or `None` when the user cancels.
#[tauri::command]
pub async fn export_actions(
    window: WebviewWindow,
    actions: State<'_, ActionsState>,
    cluster_id: String,
    action_ids: Vec<String>,
) -> Result<Option<String>> {
    let file = service::shared_file(&actions, &cluster_id, &action_ids)?;
    run_blocking(move || {
        let target = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Export actions")
            .set_file_name(file.file_name)
            .add_filter("JSON", &["json"])
            .blocking_save_file();
        let Some(target) = target else { return Ok(None) };
        let path = target.as_path().ok_or_else(|| Error::msg("Can't save to that location"))?;
        std::fs::write(path, file.json)?;
        Ok(Some(path.display().to_string()))
    })
    .await
}

#[tauri::command]
pub fn action_statuses(actions: State<'_, ActionsState>, cluster_id: String) -> Vec<RunStatus> {
    service::statuses(&actions, &cluster_id)
}

#[tauri::command]
pub async fn start_action(
    state: State<'_, AppState>,
    actions: State<'_, ActionsState>,
    action_id: String,
) -> Result<RunStatus> {
    service::run::start(&state, &actions, &action_id).await
}

#[tauri::command]
pub async fn send_to_action(
    state: State<'_, AppState>,
    actions: State<'_, ActionsState>,
    action_id: String,
    partition: i32,
    offset: i64,
) -> Result<ExecutionDetail> {
    service::run::send_one(&state, &actions, &action_id, partition, offset).await
}

#[tauri::command]
pub fn stop_action(state: State<'_, AppState>, actions: State<'_, ActionsState>, action_id: String) -> bool {
    service::run::stop(&state, &actions, &action_id)
}

/// Newest first, without request and response bodies.
#[tauri::command]
pub fn action_history(actions: State<'_, ActionsState>, action_id: String) -> Vec<ExecutionSummary> {
    actions.log(&action_id).summaries()
}

#[tauri::command]
pub fn action_execution(
    actions: State<'_, ActionsState>,
    action_id: String,
    execution_id: u64,
) -> Option<ExecutionDetail> {
    actions.log(&action_id).detail(execution_id)
}

#[tauri::command]
pub fn clear_action_history(actions: State<'_, ActionsState>, action_id: String) {
    actions.log(&action_id).clear();
}

#[tauri::command]
pub async fn check_lambda_endpoint(endpoint: String) -> Result<EndpointCheck> {
    Ok(lambda::probe(&endpoint).await?)
}

#[tauri::command]
pub async fn function_project(actions: State<'_, ActionsState>, action_id: String) -> Result<Option<ProjectView>> {
    service::function::view(&actions, &action_id).await
}

/// The path never comes from the webview, since Set up writes into it: only a
/// folder the user picked in this native window can be linked.
fn pick_project(window: &WebviewWindow) -> Result<Option<FunctionProject>> {
    let chosen =
        window.dialog().file().set_parent(window).set_title("Choose the function's folder").blocking_pick_folder();
    let Some(chosen) = chosen else { return Ok(None) };
    let dir = chosen.as_path().ok_or_else(|| Error::msg("Can't open a folder from that location"))?;
    Ok(Some(function::detect(dir)?))
}

/// Asks for the function's folder in a native window. `None` when the user
/// cancels. The folder waits in Rust until the user trusts it and
/// `link_picked_function` attaches it to a saved Action.
#[tauri::command]
pub async fn pick_function_folder(
    window: WebviewWindow,
    actions: State<'_, ActionsState>,
) -> Result<Option<PickedFolder>> {
    let picked = run_blocking(move || {
        let Some(project) = pick_project(&window)? else { return Ok(None) };
        let folder = service::function::picked_folder(&project);
        Ok(Some((project, folder)))
    })
    .await?;
    let Some((project, folder)) = picked else { return Ok(None) };
    actions.add_picked_project(project);
    Ok(Some(folder))
}

/// Links a folder from `pick_function_folder` once the user has said they trust it.
#[tauri::command]
pub fn link_picked_function(actions: State<'_, ActionsState>, action_id: String, dir: String) -> Result<()> {
    service::function::link_picked(&actions, &action_id, &dir)
}

#[tauri::command]
pub async fn set_function_handler(
    actions: State<'_, ActionsState>,
    action_id: String,
    handler: String,
) -> Result<ProjectView> {
    service::function::set_handler(&actions, &action_id, &handler).await
}

#[tauri::command]
pub fn forget_function_project(actions: State<'_, ActionsState>, action_id: String) -> Result<()> {
    service::function::forget_project(&actions, &action_id)
}

#[tauri::command]
pub async fn set_up_function(actions: State<'_, ActionsState>, action_id: String) -> Result<SetupResult> {
    service::function::set_up(&actions, &action_id).await
}

/// Starts the Lambda Test Tool for `endpoint` unless one already answers there.
#[tauri::command]
pub async fn start_test_tool(app: AppHandle, endpoint: String) -> Result<TestToolStart> {
    Ok(function::start_test_tool(&endpoint, &Host::current(), &log_dir(&app)?).await?)
}

/// Stops the Lambda Test Tool answering at `endpoint`.
#[tauri::command]
pub async fn stop_test_tool(app: AppHandle, endpoint: String) -> Result<()> {
    Ok(function::stop_test_tool(&endpoint, &log_dir(&app)?).await?)
}

fn log_dir(app: &AppHandle) -> Result<PathBuf> {
    app.path().app_log_dir().map_err(|e| Error::msg(format!("Couldn't find the app's log folder: {e}")))
}
