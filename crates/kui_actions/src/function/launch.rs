//! What a function needs to take this Action's events. Every AWS runtime client reads
//! `AWS_LAMBDA_RUNTIME_API` and asks `http://$AWS_LAMBDA_RUNTIME_API/2018-06-01/runtime/invocation/next`
//! for events, so pointing it at `localhost:5050/<function>` makes the Test
//! Tool hand it the events KUI sends that function. The user runs the function
//! themselves, usually from the IDE profile Set up writes; KUI never starts it.

use super::dotnet;
use crate::lambda::validate;
use crate::model::{FunctionProject, LambdaTarget, Language};
use crate::{Error, Result};

/// Passed to `node --eval` and `python -c` by the IDE configuration, so nothing is installed or written into the project.
pub const NODE_RUNTIME: &str = include_str!("runtime/node.mjs");
pub const PYTHON_RUNTIME: &str = include_str!("runtime/python.py");
pub const NODE_ARGS: [&str; 2] = ["--input-type=module", "--eval"];

/// `host:port/function`: no scheme, which the runtime clients add themselves.
/// The runtime clients only speak plain HTTP and the function hands every
/// event's result to this address, so it must be the Test Tool on this machine.
pub fn runtime_api(target: &LambdaTarget) -> Result<String> {
    let (host, port) = local_address(&target.endpoint)?;
    Ok(format!("{host}:{port}/{}", target.function_name))
}

/// The host and port of an `http` endpoint on this machine.
pub fn local_address(endpoint: &str) -> Result<(String, u16)> {
    let url = validate::endpoint(endpoint)?;
    let host = url.host_str().ok_or_else(|| Error::msg("The action's endpoint has no host"))?;
    let loopback = host.eq_ignore_ascii_case("localhost")
        || host.trim_matches(['[', ']']).parse::<std::net::IpAddr>().is_ok_and(|ip| ip.is_loopback());
    if url.scheme() != "http" || !loopback {
        return Err(Error::msg(
            "A linked function runs against the Lambda Test Tool on this machine. Use an http://localhost endpoint",
        ));
    }
    Ok((host.to_string(), url.port_or_known_default().unwrap_or(80)))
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

/// The trimmed handler, or what to enter when the project has none.
pub fn require_handler(project: &FunctionProject) -> Result<&str> {
    let handler = project.handler.trim();
    if handler.is_empty() { Err(Error::msg(handler_hint(project.language))) } else { Ok(handler) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_dir::{TestDir, target};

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

    #[test]
    fn a_class_library_needs_a_handler_and_an_executable_does_not() {
        let dir = TestDir::new();
        dir.write("Fn.csproj", "<TargetFramework>net8.0</TargetFramework>");
        let project =
            FunctionProject { dir: dir.path().to_path_buf(), language: Language::Dotnet, handler: " ".into() };
        assert!(needs_handler(&project));
        assert!(require_handler(&project).unwrap_err().to_string().contains("handler"));
        dir.write("Fn.csproj", "<OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework>");
        assert!(!needs_handler(&project));
    }
}
