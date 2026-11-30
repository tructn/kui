//! An Action's own function, on this machine: KUI links the project folder and
//! points it at the Action through `AWS_LAMBDA_RUNTIME_API` (Set up). The user
//! runs the function themselves, from their IDE or a terminal; KUI never starts
//! or ends it. The one process KUI starts is the Lambda Test Tool, for a .NET
//! function when none answers yet (`test_tool`). Only for the Lambda Test
//! Tool, where the function is an ordinary process that asks for events.

mod detect;
mod dotnet;
mod host;
mod jsonc;
mod launch;
mod setup;
mod test_tool;

use std::path::Path;

pub use detect::{detect, suggest_name};
pub use host::Host;
pub use launch::{needs_handler, runtime_api};
pub use setup::set_up;
pub use test_tool::{start_test_tool, stop_test_tool};

use crate::model::{Action, Executor, FunctionProject, LambdaTarget, ProjectView};
use crate::{Error, Result};

pub const MAX_HANDLER: usize = 256;
/// Project and config files KUI reads are small; anything bigger was picked by mistake.
const MAX_FILE_BYTES: u64 = 1024 * 1024;

/// The Test Tool target whose events the Action's function takes.
pub fn lambda_target(action: &Action) -> &LambdaTarget {
    match &action.executor {
        Executor::LocalLambda(target) => target,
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

pub fn view(project: &FunctionProject, target: &LambdaTarget) -> ProjectView {
    ProjectView {
        dir: project.dir.display().to_string(),
        language: project.language,
        handler: project.handler.clone(),
        needs_handler: launch::needs_handler(project),
        config_file: setup::config_file(project.language).to_string(),
        runtime_api: runtime_api(target).unwrap_or_default(),
    }
}

fn read_small(path: &Path) -> Result<String> {
    crate::fs::read_bounded(path, MAX_FILE_BYTES)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::Language;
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
    fn shows_what_a_project_needs_to_take_the_actions_events() {
        let dir = TestDir::new();
        dir.write("package.json", "{}");
        let project = FunctionProject { dir: dir.path().into(), language: Language::Node, handler: String::new() };
        let view = view(&project, &target());
        assert!(view.needs_handler);
        assert_eq!(view.config_file, ".vscode/launch.json");
        assert_eq!(view.runtime_api, "localhost:5050/OrderProcessor");
    }
}
