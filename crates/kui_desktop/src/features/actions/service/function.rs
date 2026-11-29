use kui_actions::function::{self, Host};
use kui_actions::model::{
    FunctionOutput, FunctionProject, FunctionState, LambdaTarget, PickedFolder, ProjectView, SetupResult,
};
use kui_kafka::lock;

use super::super::ActionsState;
use crate::blocking::run_blocking;
use crate::error::{Error, Result};

/// The saved Action's Test Tool target and its linked function, if any.
fn linked(actions: &ActionsState, action_id: &str) -> Result<(LambdaTarget, Option<FunctionProject>)> {
    let action = lock(&actions.store).get(action_id)?;
    let target = function::test_tool_target(&action)?.clone();
    Ok((target, lock(&actions.projects).get(action_id)))
}

fn require_project(project: Option<FunctionProject>) -> Result<FunctionProject> {
    project.ok_or_else(|| Error::msg("Choose the function's folder first"))
}

/// The function linked to an Action, read from its files each time so the UI
/// sees a handler or Test Tool installed since. `None` when none is linked.
pub async fn view(actions: &ActionsState, action_id: &str) -> Result<Option<ProjectView>> {
    let (target, project) = linked(actions, action_id)?;
    let Some(project) = project else { return Ok(None) };
    run_blocking(move || Ok(Some(function::view(&project, &target, &Host::current())))).await
}

/// What the UI is shown about a folder the user picked, before they trust it.
pub fn picked_folder(project: &FunctionProject) -> PickedFolder {
    PickedFolder {
        dir: project.dir.display().to_string(),
        language: project.language,
        handler: project.handler.clone(),
        needs_handler: function::needs_handler(project),
        function_name: function::suggest_name(&project.dir),
    }
}

/// Links a folder the user picked, named by the `dir` it was shown as, to a saved
/// Test Tool Action. Only folders picked in the native window are known here, so
/// `dir` can't name any other.
pub fn link_picked(actions: &ActionsState, action_id: &str, dir: &str) -> Result<()> {
    if actions.function_is_active(action_id) {
        return Err(Error::msg("Stop the function before choosing another folder"));
    }
    let action = lock(&actions.store).get(action_id)?;
    function::test_tool_target(&action)?;
    let project = actions.take_picked_project(dir).ok_or_else(|| Error::msg("Choose the function's folder again"))?;
    lock(&actions.projects).set(action_id, project)
}

pub async fn set_handler(actions: &ActionsState, action_id: &str, handler: &str) -> Result<ProjectView> {
    let handler = function::handler(handler)?;
    let (target, project) = linked(actions, action_id)?;
    let project = FunctionProject { handler, ..require_project(project)? };
    lock(&actions.projects).set(action_id, project.clone())?;
    run_blocking(move || Ok(function::view(&project, &target, &Host::current()))).await
}

pub fn forget_project(actions: &ActionsState, action_id: &str) -> Result<()> {
    if actions.function_is_active(action_id) {
        return Err(Error::msg("Stop the function first"));
    }
    lock(&actions.projects).remove(action_id)
}

/// Writes `AWS_LAMBDA_RUNTIME_API` for this Action into the project's IDE
/// launch settings, so debugging from the IDE connects to it too.
pub async fn set_up(actions: &ActionsState, action_id: &str) -> Result<SetupResult> {
    let (target, project) = linked(actions, action_id)?;
    let project = require_project(project)?;
    run_blocking(move || Ok(function::set_up(&project, &target, &Host::current())?)).await
}

/// Runs the linked function, pointed at this Action through `AWS_LAMBDA_RUNTIME_API`.
/// It runs apart from the Action: either can start and stop on its own.
pub async fn start(actions: &ActionsState, action_id: &str) -> Result<FunctionOutput> {
    if actions.function_is_active(action_id) {
        return Err(Error::msg("The function is already running"));
    }
    let (target, project) = linked(actions, action_id)?;
    let project = require_project(project)?;
    let started = run_blocking(move || Ok(function::start(&project, &target, &Host::current())?)).await?;
    let output = started.output();
    actions.set_function(action_id, started);
    Ok(output)
}

/// The console: the state and the newest `function::MAX_LINES` lines.
pub fn output(actions: &ActionsState, action_id: &str) -> FunctionOutput {
    actions.function(action_id).map_or(FunctionOutput { state: FunctionState::Idle, lines: Vec::new() }, |f| f.output())
}
