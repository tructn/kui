//! An Action's own function, on this machine: KUI links the project folder,
//! points it at the Action through `AWS_LAMBDA_RUNTIME_API` (Set up) and runs
//! it with its output in a console (Start). Only for the Lambda Test Tool,
//! where the function is an ordinary process that asks for events; SAM runs
//! the function itself in Docker.

mod console;
mod detect;
mod dotnet;
mod host;
mod journal;
mod jsonc;
mod launch;
mod lines;
mod process;
mod setup;
pub mod stray;

use std::path::Path;

pub use console::MAX_LINES;
pub use detect::{detect, suggest_name};
pub use host::Host;
pub use journal::install as install_journal;
pub use launch::{LaunchPlan, Step, needs_handler, plan, runtime_api};
pub use process::FunctionRun;
pub use setup::set_up;

use crate::model::{Action, Executor, FunctionProject, LambdaRuntime, LambdaTarget, Language, Launch, ProjectView};
use crate::{Error, Result};

pub const MAX_HANDLER: usize = 256;
/// Project and config files KUI reads are small; anything bigger was picked by mistake.
const MAX_FILE_BYTES: u64 = 1024 * 1024;

/// The Action's target, when it runs under the Test Tool.
pub fn test_tool_target(action: &Action) -> Result<&LambdaTarget> {
    match &action.executor {
        Executor::LocalLambda(target) if target.runtime == LambdaRuntime::TestTool => Ok(target),
        Executor::LocalLambda(_) => {
            Err(Error::msg("Only an action that runs in the Lambda Test Tool runs its own function"))
        }
    }
}

/// The handler as the user typed it. It reaches the process as one argument,
/// never through a shell, but must not read as an option either.
pub fn handler(text: &str) -> Result<String> {
    let handler = text.trim();
    if handler.len() > MAX_HANDLER {
        return Err(Error::msg(format!("A handler is at most {MAX_HANDLER} characters")));
    }
    if handler.starts_with('-') {
        return Err(Error::msg("A handler can't start with -"));
    }
    if !handler.chars().all(|c| c.is_ascii_alphanumeric() || "_.:/-+".contains(c)) {
        return Err(Error::msg("A handler has only letters, digits and _ . : / - +"));
    }
    Ok(handler.to_string())
}

pub fn view(project: &FunctionProject, target: &LambdaTarget, host: &Host) -> ProjectView {
    let launch = match plan(project, target, host) {
        Ok(plan) => Launch::Ready { command: plan.display() },
        Err(e) => Launch::Blocked { message: e.to_string() },
    };
    ProjectView {
        dir: project.dir.display().to_string(),
        language: project.language,
        handler: project.handler.clone(),
        needs_handler: launch::needs_handler(project),
        config_file: setup::config_file(project.language).to_string(),
        runtime_api: runtime_api(target).unwrap_or_default(),
        launch,
    }
}

pub fn start(project: &FunctionProject, target: &LambdaTarget, host: &Host) -> Result<FunctionRun> {
    if !project.dir.is_dir() {
        return Err(Error::msg("The function's folder is gone. Choose it again"));
    }
    if let Some(pid) = stray_dotnet_function(project) {
        return Err(Error::msg(format!(
            "A .NET function from this project is already running outside KUI (process {pid}), probably left by an earlier session. \
             It would take the events meant for this one. End it with `kill {pid}`, then start again"
        )));
    }
    FunctionRun::start(plan(project, target, host)?, host.search_path(std::env::var_os("PATH")))
}

/// A Test Tool function of this project that KUI didn't start and still polls for events.
fn stray_dotnet_function(project: &FunctionProject) -> Option<u32> {
    if project.language != Language::Dotnet {
        return None;
    }
    let dotnet = dotnet::read(&project.dir).ok().filter(|d| !d.executable)?;
    let marker = process::regex_literal(&format!("exec --depsfile ./{}.deps.json", dotnet.assembly));
    process::unmanaged_matching(&marker).into_iter().next()
}

fn read_small(path: &Path) -> Result<String> {
    crate::fs::read_bounded(path, MAX_FILE_BYTES)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Language, Source, StartFrom};
    use crate::test_dir::{TestDir, target};

    #[test]
    fn accepts_handlers_of_every_language() {
        for ok in
            ["OrderLambda::OrderLambda.OrderProcessor::FunctionHandler", "src/index.handler", "app.lambda_handler", ""]
        {
            assert_eq!(handler(&format!(" {ok} ")).unwrap(), ok);
        }
    }

    #[test]
    fn refuses_handlers_that_read_as_options_or_hold_other_characters() {
        for bad in ["--help", "-x", "a b", "a;rm", "a\nb", &"x".repeat(MAX_HANDLER + 1)] {
            assert!(handler(bad).is_err(), "accepted a bad handler");
        }
    }

    #[test]
    fn only_test_tool_actions_have_a_function() {
        let mut action = Action {
            id: "a".into(),
            name: "Orders".into(),
            cluster_id: "local".into(),
            source: Source { topic: "t".into(), group_id: "g".into(), start_from: StartFrom::Latest },
            executor: Executor::LocalLambda(target()),
        };
        assert!(test_tool_target(&action).is_ok());
        let Executor::LocalLambda(t) = &mut action.executor;
        t.runtime = LambdaRuntime::Sam;
        assert!(test_tool_target(&action).is_err());
    }

    #[test]
    fn shows_why_a_project_cant_start_yet() {
        let dir = TestDir::new();
        dir.write("package.json", "{}");
        let project = FunctionProject { dir: dir.path().into(), language: Language::Node, handler: String::new() };
        let view = view(&project, &target(), &Host { windows: false, home: None });
        assert!(view.needs_handler);
        assert_eq!(view.config_file, ".vscode/launch.json");
        assert_eq!(view.runtime_api, "localhost:5050/OrderProcessor");
        assert!(matches!(view.launch, Launch::Blocked { .. }));
    }
}
