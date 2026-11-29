//! What Start runs for each language. Every AWS runtime client reads
//! `AWS_LAMBDA_RUNTIME_API` and asks `http://$AWS_LAMBDA_RUNTIME_API/2018-06-01/runtime/invocation/next`
//! for events, so pointing it at `localhost:5050/<function>` makes the Test
//! Tool hand it the events KUI sends that function. Only the launch differs.

use std::path::PathBuf;

use reqwest::Url;

use super::dotnet::{self, INSTALL_TEST_TOOL};
use super::host::Host;
use crate::model::{FunctionProject, LambdaTarget, Language};
use crate::{Error, Result};

/// Passed to `node --eval` and `python3 -c`, so nothing is installed or written into the project.
pub const NODE_RUNTIME: &str = include_str!("runtime/node.mjs");
pub const PYTHON_RUNTIME: &str = include_str!("runtime/python.py");
pub const NODE_ARGS: [&str; 2] = ["--input-type=module", "--eval"];
pub const PYTHON_ARGS: [&str; 2] = ["-u", "-c"];

#[derive(Debug, Clone, PartialEq)]
pub struct Step {
    pub program: String,
    pub args: Vec<String>,
    pub cwd: PathBuf,
}

impl Step {
    fn new(program: &str, args: &[&str], cwd: PathBuf) -> Self {
        Self { program: program.into(), args: args.iter().map(|a| a.to_string()).collect(), cwd }
    }

    /// For the console and the UI only; the process gets `args` as they are, without a shell.
    pub fn display(&self) -> String {
        std::iter::once(&self.program)
            .chain(&self.args)
            .map(|a| match a.as_str() {
                NODE_RUNTIME | PYTHON_RUNTIME => "<KUI's runtime client>".to_string(),
                _ if a.contains(' ') => format!("\"{a}\""),
                _ => a.clone(),
            })
            .collect::<Vec<_>>()
            .join(" ")
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct LaunchPlan {
    /// Run in order; a step that fails ends the run.
    pub steps: Vec<Step>,
    pub env: Vec<(String, String)>,
}

impl LaunchPlan {
    pub fn display(&self) -> String {
        self.steps.iter().map(Step::display).collect::<Vec<_>>().join(" && ")
    }
}

/// `host:port/function`: no scheme, which the runtime clients add themselves.
/// The runtime clients only speak plain HTTP and the function hands every
/// event's result to this address, so it must be the Test Tool on this machine.
pub fn runtime_api(target: &LambdaTarget) -> Result<String> {
    let url = Url::parse(target.endpoint.trim()).map_err(|_| Error::msg("The action's endpoint isn't a URL"))?;
    let host = url.host_str().ok_or_else(|| Error::msg("The action's endpoint has no host"))?;
    let loopback = host.eq_ignore_ascii_case("localhost")
        || host.trim_matches(['[', ']']).parse::<std::net::IpAddr>().is_ok_and(|ip| ip.is_loopback());
    if url.scheme() != "http" || !loopback {
        return Err(Error::msg(
            "A linked function runs against the Lambda Test Tool on this machine. Use an http://localhost endpoint",
        ));
    }
    let port = url.port_or_known_default().unwrap_or(80);
    Ok(format!("{host}:{port}/{}", target.function_name))
}

pub fn env(language: Language, target: &LambdaTarget) -> Result<Vec<(String, String)>> {
    let mut api = runtime_api(target)?;
    // `lambda_runtime` parses the variable as a URL, which has no path without a scheme.
    if language == Language::Rust {
        api = format!("http://{api}");
    }
    let mut env = vec![("AWS_LAMBDA_RUNTIME_API".to_string(), api)];
    // `lambda_runtime` refuses to start without these, which Lambda itself always sets.
    if language == Language::Rust {
        env.extend([
            ("AWS_LAMBDA_FUNCTION_NAME".to_string(), target.function_name.clone()),
            ("AWS_LAMBDA_FUNCTION_MEMORY_SIZE".to_string(), "512".to_string()),
            ("AWS_LAMBDA_FUNCTION_VERSION".to_string(), "$LATEST".to_string()),
        ]);
    }
    Ok(env)
}

pub fn needs_handler(project: &FunctionProject) -> bool {
    match project.language {
        Language::Dotnet => dotnet::read(&project.dir).map_or(true, |p| !p.executable),
        Language::Node | Language::Python => true,
        Language::Go | Language::Rust => false,
    }
}

pub fn handler_hint(language: Language) -> &'static str {
    match language {
        Language::Dotnet => "Enter the handler, like Assembly::Namespace.Class::Method",
        Language::Node => "Enter the handler, like index.handler",
        Language::Python => "Enter the handler, like lambda_function.lambda_handler",
        Language::Go | Language::Rust => "",
    }
}

pub fn plan(project: &FunctionProject, target: &LambdaTarget, host: &Host) -> Result<LaunchPlan> {
    let dir = project.dir.clone();
    let handler = project.handler.trim();
    let needs = |ok: bool| if ok { Ok(()) } else { Err(Error::msg(handler_hint(project.language))) };
    let steps = match project.language {
        Language::Dotnet => {
            let dotnet = dotnet::read(&dir)?;
            let file = dotnet.file.display().to_string();
            if dotnet.executable {
                vec![Step::new("dotnet", &["run", "--project", &file, "--no-launch-profile"], dir)]
            } else {
                needs(!handler.is_empty())?;
                let home = host.home.as_deref().ok_or_else(|| Error::msg("KUI can't find your home folder"))?;
                let version = dotnet::test_tool_version(home).ok_or_else(|| Error::msg(INSTALL_TEST_TOOL))?;
                let shim = dotnet::shim(&home.display().to_string(), &version, &dotnet.framework);
                if !std::path::Path::new(&shim).is_file() {
                    return Err(Error::msg(format!(
                        "The Lambda Test Tool {version} can't run {} functions. Update it with dotnet tool update -g Amazon.Lambda.TestTool",
                        dotnet.framework
                    )));
                }
                let output = dir.join("bin").join("Debug").join(&dotnet.framework);
                let deps = format!("./{}.deps.json", dotnet.assembly);
                let config = format!("./{}.runtimeconfig.json", dotnet.assembly);
                vec![
                    Step::new("dotnet", &["build", &file, "--configuration", "Debug"], dir),
                    Step::new(
                        "dotnet",
                        &["exec", "--depsfile", &deps, "--runtimeconfig", &config, &shim, handler],
                        output,
                    ),
                ]
            }
        }
        Language::Node => {
            needs(!handler.is_empty())?;
            vec![Step::new("node", &[NODE_ARGS[0], NODE_ARGS[1], NODE_RUNTIME, handler], dir)]
        }
        Language::Python => {
            needs(!handler.is_empty())?;
            let python = if host.windows { "python" } else { "python3" };
            vec![Step::new(python, &[PYTHON_ARGS[0], PYTHON_ARGS[1], PYTHON_RUNTIME, handler], dir)]
        }
        Language::Go => vec![Step::new("go", &["run", "."], dir)],
        Language::Rust => vec![Step::new("cargo", &["run"], dir)],
    };
    let mut env = env(project.language, target)?;
    if project.language == Language::Dotnet {
        // MSBuild's reusable nodes and the compiler server outlive the build and
        // inherit its output pipes, which would keep the console's readers open.
        // MSBuild reads environment variables as properties.
        env.extend([
            ("MSBUILDDISABLENODEREUSE".to_string(), "1".to_string()),
            ("UseSharedCompilation".to_string(), "false".to_string()),
        ]);
    }
    Ok(LaunchPlan { steps, env })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::function::test_dir::{TestDir, target};

    fn unix(home: Option<PathBuf>) -> Host {
        Host { windows: false, home }
    }

    fn project(dir: &TestDir, language: Language, handler: &str) -> FunctionProject {
        FunctionProject { dir: dir.path().to_path_buf(), language, handler: handler.into() }
    }

    #[test]
    fn points_the_runtime_api_at_the_function_without_a_scheme() {
        assert_eq!(runtime_api(&target()).unwrap(), "localhost:5050/OrderProcessor");
        let default_port = LambdaTarget { endpoint: "http://127.0.0.1".into(), ..target() };
        assert_eq!(runtime_api(&default_port).unwrap(), "127.0.0.1:80/OrderProcessor");
        let ipv6 = LambdaTarget { endpoint: "http://[::1]:5050".into(), ..target() };
        assert_eq!(runtime_api(&ipv6).unwrap(), "[::1]:5050/OrderProcessor");
    }

    #[test]
    fn only_points_the_runtime_api_at_this_machine_over_http() {
        for endpoint in ["http://10.0.0.5:5050", "http://attacker.example", "https://localhost:5050", "http://0.0.0.0"]
        {
            let remote = LambdaTarget { endpoint: endpoint.into(), ..target() };
            assert!(runtime_api(&remote).is_err(), "{endpoint}");
        }
    }

    #[test]
    fn rust_also_gets_the_variables_lambda_runtime_requires() {
        let names: Vec<String> = env(Language::Rust, &target()).unwrap().into_iter().map(|(k, _)| k).collect();
        assert!(names.contains(&"AWS_LAMBDA_FUNCTION_NAME".to_string()));
        assert_eq!(env(Language::Rust, &target()).unwrap()[0].1, "http://localhost:5050/OrderProcessor");
        assert_eq!(env(Language::Go, &target()).unwrap().len(), 1);
    }

    // The shim is found by joining Unix-style paths, which Windows' `Path` doesn't split the same way.
    #[cfg(unix)]
    #[test]
    fn runs_a_class_library_under_the_test_tools_shim() {
        let dir = TestDir::new();
        dir.write("OrderLambda.csproj", "<TargetFramework>net8.0</TargetFramework>");
        let home = TestDir::new();
        home.write(&dotnet::shim("", "0.16.1", "net8.0")[1..], "");
        let fn_ = project(&dir, Language::Dotnet, "OrderLambda::OrderLambda.OrderProcessor::FunctionHandler");

        let plan = plan(&fn_, &target(), &unix(Some(home.path().into()))).unwrap();
        assert_eq!(plan.steps.len(), 2);
        assert_eq!(plan.steps[0].args[0], "build");
        let exec = &plan.steps[1];
        assert!(exec.cwd.ends_with("bin/Debug/net8.0"));
        assert_eq!(&exec.args[..3], ["exec", "--depsfile", "./OrderLambda.deps.json"]);
        assert!(exec.args[5].ends_with("net8.0/Amazon.Lambda.RuntimeSupport.TestTool.dll"));
        assert_eq!(exec.args[6], "OrderLambda::OrderLambda.OrderProcessor::FunctionHandler");
    }

    #[test]
    fn a_class_library_needs_its_handler_and_the_test_tool() {
        let dir = TestDir::new();
        dir.write("Fn.csproj", "<TargetFramework>net8.0</TargetFramework>");
        let empty_home = TestDir::new();
        let host = unix(Some(empty_home.path().into()));
        let error = plan(&project(&dir, Language::Dotnet, " "), &target(), &host).unwrap_err().to_string();
        assert!(error.contains("handler"), "{error}");
        let error = plan(&project(&dir, Language::Dotnet, "Fn::Fn.F::H"), &target(), &host).unwrap_err().to_string();
        assert!(error.contains("dotnet tool install"), "{error}");
    }

    #[test]
    fn an_executable_runs_with_dotnet_run_and_needs_no_handler() {
        let dir = TestDir::new();
        dir.write("Fn.csproj", "<OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework>");
        let fn_ = project(&dir, Language::Dotnet, "");
        assert!(!needs_handler(&fn_));
        let plan = plan(&fn_, &target(), &unix(None)).unwrap();
        assert_eq!(plan.steps[0].args.last().map(String::as_str), Some("--no-launch-profile"));
    }

    #[test]
    fn other_languages_run_their_runtime_client() {
        let dir = TestDir::new();
        let windows = Host { windows: true, home: None };
        let cases = [
            (
                Language::Node,
                "index.handler",
                &windows,
                "node --input-type=module --eval <KUI's runtime client> index.handler",
            ),
            (Language::Python, "app.handler", &unix(None), "python3 -u -c <KUI's runtime client> app.handler"),
            (Language::Python, "app.handler", &windows, "python -u -c <KUI's runtime client> app.handler"),
            (Language::Go, "", &unix(None), "go run ."),
            (Language::Rust, "", &unix(None), "cargo run"),
        ];
        for (language, handler, host, command) in cases {
            assert_eq!(plan(&project(&dir, language, handler), &target(), host).unwrap().display(), command);
        }
        assert!(plan(&project(&dir, Language::Python, ""), &target(), &unix(None)).is_err());
    }
}
