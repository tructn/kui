//! Function processes still running that this KUI didn't start, such as ones an
//! earlier KUI left behind. They keep polling the Test Tool and holding memory.

use serde::Serialize;

use super::{journal, process};
use crate::{Error, Result};

/// How long a stopped process may take to shut down before it is killed.
const GRACE_MS: u64 = 3000;
const MAX_COMMAND: usize = 400;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StrayFunction {
    pub pid: u32,
    pub runtime: &'static str,
    /// The assembly or handler it runs.
    pub name: String,
    /// How long it has been running, as `ps` prints it (`22:43:20`).
    pub running_for: String,
}

/// The function processes this KUI doesn't own, oldest first.
pub fn list() -> Vec<StrayFunction> {
    let mut found: Vec<StrayFunction> = process::process_table()
        .iter()
        .filter(|p| p.pid != std::process::id() && !journal::owns(p.pid))
        .filter_map(|p| classify(p.pid, &p.elapsed, &p.command))
        .collect();
    found.sort_by_key(|f| f.pid);
    found
}

/// Ends `pid`, only if it is one of `list()`: the UI can't name another process.
pub fn stop(pid: u32) -> Result<()> {
    if !list().iter().any(|f| f.pid == pid) {
        return Err(Error::msg("That function is no longer running"));
    }
    process::end_process(pid, std::time::Duration::from_millis(GRACE_MS));
    Ok(())
}

fn classify(pid: u32, elapsed: &str, command: &str) -> Option<StrayFunction> {
    let (runtime, name) = if command.contains("Amazon.Lambda.RuntimeSupport.TestTool.dll") {
        (".NET", dotnet_assembly(command)?)
    } else if command.contains("KUI's runtime client for Python functions") {
        ("Python", last_word(command))
    } else if command.contains("KUI's runtime client for Node.js functions") {
        ("Node.js", last_word(command))
    } else {
        return None;
    };
    Some(StrayFunction { pid, runtime, name: name.chars().take(MAX_COMMAND).collect(), running_for: elapsed.into() })
}

fn dotnet_assembly(command: &str) -> Option<String> {
    let deps = command.split_whitespace().skip_while(|w| *w != "--depsfile").nth(1)?;
    deps.strip_prefix("./")?.strip_suffix(".deps.json").map(str::to_string)
}

fn last_word(command: &str) -> String {
    command.split_whitespace().last().unwrap_or_default().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    const DOTNET: &str = "dotnet exec --depsfile ./OrderLambda.deps.json --runtimeconfig ./OrderLambda.runtimeconfig.json /x/Amazon.Lambda.RuntimeSupport.TestTool.dll OrderLambda::OrderLambda.OrderProcessor::FunctionHandler";

    #[test]
    fn names_a_test_tool_function_by_its_assembly() {
        let found = classify(7, "22:43:20", DOTNET).unwrap();
        assert_eq!(
            (found.runtime, found.name.as_str(), found.running_for.as_str()),
            (".NET", "OrderLambda", "22:43:20")
        );
    }

    #[test]
    fn names_python_and_node_functions_by_their_handler() {
        let python = "python3 -u -c # KUI's runtime client for Python functions, run as import http app.lambda_handler";
        assert_eq!(
            classify(1, "1:00", python).map(|f| (f.runtime, f.name)),
            Some(("Python", "app.lambda_handler".into()))
        );
        let node = "node --eval // KUI's runtime client for Node.js functions index.handler";
        assert_eq!(classify(1, "1:00", node).map(|f| f.runtime), Some("Node.js"));
    }

    #[test]
    fn ignores_other_processes() {
        assert_eq!(classify(1, "0:01", "dotnet-lambda-test-tool start --lambda-emulator-port 5050"), None);
        assert_eq!(classify(1, "0:01", "/usr/bin/python3 manage.py runserver"), None);
    }

    #[test]
    fn refuses_to_stop_a_process_that_is_not_a_listed_function() {
        let message = stop(std::process::id()).unwrap_err().to_string();
        assert!(message.contains("no longer running"), "{message}");
    }
}
