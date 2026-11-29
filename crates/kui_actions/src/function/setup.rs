//! Set up: writes `AWS_LAMBDA_RUNTIME_API` into the IDE's launch config, so
//! debugging the function from the IDE connects it to this Action. .NET IDEs
//! read `Properties/launchSettings.json`; for the other languages it's VS
//! Code's `.vscode/launch.json`.
//!
//! Profiles that already set the variable are updated in place, keeping the
//! rest of each profile; only when none does is a `KUI <function>` one added.

use std::io::Write;
use std::path::Path;

use serde_json::{Map, Value, json};

use super::dotnet::{self, INSTALL_TEST_TOOL};
use super::host::Host;
use super::launch::{self, handler_hint};
use super::{jsonc, read_small};
use crate::model::{FunctionProject, LambdaTarget, Language, SetupResult};
use crate::{Error, Result};

const API: &str = "AWS_LAMBDA_RUNTIME_API";

pub fn config_file(language: Language) -> &'static str {
    match language {
        Language::Dotnet => "Properties/launchSettings.json",
        Language::Node | Language::Python | Language::Go | Language::Rust => ".vscode/launch.json",
    }
}

pub fn set_up(project: &FunctionProject, target: &LambdaTarget, host: &Host) -> Result<SetupResult> {
    let env = launch::env(project.language, target)?;
    let name = format!("KUI {}", target.function_name);
    let file = config_file(project.language);
    let path = project.dir.join(file);
    inside_project(&project.dir, &path, file)?;
    let existing = read_config(&path, file)?;
    let handler = || {
        let handler = project.handler.trim();
        if handler.is_empty() { Err(Error::msg(handler_hint(project.language))) } else { Ok(handler) }
    };
    let (doc, profiles) = match project.language {
        Language::Dotnet => merge_profiles(existing, &name, &env, || dotnet_profile(project, &env, host))?,
        Language::Node => merge_configurations(existing, &name, &env, || {
            let [input_type, eval] = launch::NODE_ARGS;
            Ok(json!({
                "type": "node",
                "runtimeExecutable": "node",
                "runtimeArgs": [input_type, eval, launch::NODE_RUNTIME, handler()?],
            }))
        })?,
        Language::Python => merge_configurations(existing, &name, &env, || {
            Ok(json!({ "type": "debugpy", "code": launch::PYTHON_RUNTIME, "args": [handler()?] }))
        })?,
        Language::Go => merge_configurations(existing, &name, &env, || {
            Ok(json!({ "type": "go", "mode": "debug", "program": "${workspaceFolder}" }))
        })?,
        Language::Rust => merge_configurations(existing, &name, &env, || {
            Ok(json!({ "type": "lldb", "cargo": { "args": ["build"] } }))
        })?,
    };
    write(&path, &doc)?;
    Ok(SetupResult { path: path.display().to_string(), profiles })
}

fn read_config(path: &Path, file: &str) -> Result<Option<Value>> {
    if !path.exists() {
        return Ok(None);
    }
    let text = read_small(path)?;
    // Position only: the file may hold values the user wouldn't want shown.
    jsonc::parse(&text).map(Some).map_err(|e| {
        Error::msg(format!(
            "{file} isn't valid JSON (line {}, column {}). Fix it, or delete it to start over",
            e.line(),
            e.column()
        ))
    })
}

/// A cloned repo can ship the config file or its folder as a symlink; following
/// it would let "Set up" read or overwrite a file anywhere the user can write.
fn inside_project(dir: &Path, path: &Path, file: &str) -> Result<()> {
    let outside = || Error::msg(format!("{file} links outside the function's folder, so KUI won't write it"));
    if path.symlink_metadata().is_ok_and(|m| !m.is_file()) {
        return Err(outside());
    }
    let root = dir.canonicalize()?;
    let mut ancestor = path.parent();
    while let Some(folder) = ancestor {
        if folder.exists() {
            return if folder.canonicalize()?.starts_with(&root) { Ok(()) } else { Err(outside()) };
        }
        ancestor = folder.parent();
    }
    Err(outside())
}

fn write(path: &Path, doc: &Value) -> Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let text = serde_json::to_string_pretty(doc).map_err(|_| Error::msg("Couldn't write the launch settings"))?;
    let temp = path.with_extension("json.kui-tmp");
    // `create_new` won't open through a planted symlink; removing one deletes the link, not its target.
    let open = || std::fs::OpenOptions::new().write(true).create_new(true).open(&temp);
    let mut out = match open() {
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
            std::fs::remove_file(&temp)?;
            open()?
        }
        other => other?,
    };
    out.write_all(format!("{text}\n").as_bytes())?;
    drop(out);
    std::fs::rename(&temp, path)?;
    Ok(())
}

fn env_object(env: &[(String, String)]) -> Map<String, Value> {
    env.iter().map(|(k, v)| (k.clone(), Value::String(v.clone()))).collect()
}

/// Updates every profile whose `vars_key` object already sets the variable.
fn update_existing<'a>(
    entries: impl Iterator<Item = (String, &'a mut Value)>,
    vars_key: &str,
    env: &[(String, String)],
) -> Vec<String> {
    let mut updated = Vec::new();
    for (name, entry) in entries {
        let Some(vars) = entry.get_mut(vars_key).and_then(Value::as_object_mut) else { continue };
        if vars.contains_key(API) {
            vars.extend(env_object(env));
            updated.push(name);
        }
    }
    updated
}

fn not_an_object(file: &str, key: &str) -> Error {
    Error::msg(format!("{file} has a \"{key}\" KUI doesn't understand. Fix it, or delete the file to start over"))
}

fn merge_profiles(
    existing: Option<Value>,
    name: &str,
    env: &[(String, String)],
    profile: impl FnOnce() -> Result<Value>,
) -> Result<(Value, Vec<String>)> {
    let file = config_file(Language::Dotnet);
    let mut doc = existing.unwrap_or_else(|| json!({}));
    let root = doc.as_object_mut().ok_or_else(|| not_an_object(file, "root"))?;
    let profiles = root
        .entry("profiles")
        .or_insert_with(|| json!({}))
        .as_object_mut()
        .ok_or_else(|| not_an_object(file, "profiles"))?;
    let mut updated = update_existing(profiles.iter_mut().map(|(k, v)| (k.clone(), v)), "environmentVariables", env);
    if updated.is_empty() {
        profiles.insert(name.to_string(), profile()?);
        updated.push(name.to_string());
    }
    Ok((doc, updated))
}

fn merge_configurations(
    existing: Option<Value>,
    name: &str,
    env: &[(String, String)],
    fields: impl FnOnce() -> Result<Value>,
) -> Result<(Value, Vec<String>)> {
    let file = config_file(Language::Go);
    let mut doc = existing.unwrap_or_else(|| json!({ "version": "0.2.0" }));
    let root = doc.as_object_mut().ok_or_else(|| not_an_object(file, "root"))?;
    let configurations = root
        .entry("configurations")
        .or_insert_with(|| json!([]))
        .as_array_mut()
        .ok_or_else(|| not_an_object(file, "configurations"))?;
    let named = configurations.iter_mut().enumerate().map(|(i, c)| {
        let name =
            c.get("name").and_then(Value::as_str).map_or_else(|| format!("configuration {}", i + 1), str::to_string);
        (name, c)
    });
    let mut updated = update_existing(named, "env", env);
    if updated.is_empty() {
        let mut config = json!({ "name": name, "request": "launch", "cwd": "${workspaceFolder}" });
        if let (Some(config), Value::Object(fields)) = (config.as_object_mut(), fields()?) {
            config.extend(fields);
            config.insert("env".into(), Value::Object(env_object(env)));
        }
        configurations.push(config);
        updated.push(name.to_string());
    }
    Ok((doc, updated))
}

/// Mirrors the launch profile the editor shows (`frontend/features/actions/runtimes.ts`),
/// with the installed Test Tool's version filled in.
fn dotnet_profile(project: &FunctionProject, env: &[(String, String)], host: &Host) -> Result<Value> {
    let dotnet = dotnet::read(&project.dir)?;
    let vars = Value::Object(env_object(env));
    if dotnet.executable {
        return Ok(json!({ "commandName": "Project", "environmentVariables": vars }));
    }
    let handler = project.handler.trim();
    if handler.is_empty() {
        return Err(Error::msg(handler_hint(Language::Dotnet)));
    }
    let version =
        host.home.as_deref().and_then(dotnet::test_tool_version).ok_or_else(|| Error::msg(INSTALL_TEST_TOOL))?;
    let framework = &dotnet.framework;
    let working_directory = if host.windows {
        format!(".\\bin\\$(Configuration)\\{framework}")
    } else {
        format!("bin/$(Configuration)/{framework}")
    };
    let args = [
        "exec".to_string(),
        format!("--depsfile ./{}.deps.json", dotnet.assembly),
        format!("--runtimeconfig ./{}.runtimeconfig.json", dotnet.assembly),
        dotnet::shim(host.home_variable(), &version, framework),
        handler.to_string(),
    ];
    Ok(json!({
        "commandName": "Executable",
        "executablePath": "dotnet",
        "workingDirectory": working_directory,
        "commandLineArgs": args.join(" "),
        "environmentVariables": vars,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::function::test_dir::{TestDir, target};
    use crate::model::LambdaTarget;

    fn renamed() -> LambdaTarget {
        LambdaTarget { function_name: "Billing".into(), ..target() }
    }

    fn read(dir: &TestDir, file: &str) -> Value {
        serde_json::from_str(&std::fs::read_to_string(dir.path().join(file)).unwrap()).unwrap()
    }

    fn class_library(dir: &TestDir) -> FunctionProject {
        dir.write("OrderLambda.csproj", "<TargetFramework>net8.0</TargetFramework>");
        FunctionProject {
            dir: dir.path().into(),
            language: Language::Dotnet,
            handler: "OrderLambda::OrderLambda.OrderProcessor::FunctionHandler".into(),
        }
    }

    fn home_with_test_tool() -> TestDir {
        let home = TestDir::new();
        home.mkdir(".dotnet/tools/.store/amazon.lambda.testtool/0.16.1");
        home
    }

    #[test]
    fn updates_every_profile_that_already_points_at_the_test_tool() {
        let dir = TestDir::new();
        let project = class_library(&dir);
        dir.write(
            "Properties/launchSettings.json",
            r#"{ "profiles": {
                "Windows": { "commandName": "Executable", "environmentVariables": { "AWS_LAMBDA_RUNTIME_API": "localhost:5050/OrderProcessor", "KEEP": "1" } },
                "macOS": { "environmentVariables": { "AWS_LAMBDA_RUNTIME_API": "localhost:5050/OrderProcessor" } },
                "Other": { "commandName": "Project" }
            } }"#,
        );
        let result = set_up(&project, &renamed(), &Host { windows: false, home: None }).unwrap();
        assert_eq!(result.profiles, ["Windows", "macOS"]);

        let doc = read(&dir, "Properties/launchSettings.json");
        let profiles = doc["profiles"].as_object().unwrap();
        assert_eq!(profiles.keys().collect::<Vec<_>>(), ["Windows", "macOS", "Other"], "keeps the order");
        assert_eq!(profiles["Windows"]["environmentVariables"]["AWS_LAMBDA_RUNTIME_API"], "localhost:5050/Billing");
        assert_eq!(profiles["Windows"]["environmentVariables"]["KEEP"], "1");
        assert_eq!(profiles["macOS"]["environmentVariables"]["AWS_LAMBDA_RUNTIME_API"], "localhost:5050/Billing");
    }

    #[cfg(unix)]
    #[test]
    fn wont_write_through_symlinks_a_cloned_repo_ships() {
        use std::os::unix::fs::symlink;

        let outside = TestDir::new();
        outside.write("victim.json", "{}");
        let home = home_with_test_tool();
        let host = Host { windows: false, home: Some(home.path().into()) };

        let linked_folder = TestDir::new();
        let project = class_library(&linked_folder);
        symlink(outside.path(), linked_folder.path().join("Properties")).unwrap();
        assert!(set_up(&project, &target(), &host).unwrap_err().to_string().contains("links outside"));
        assert!(!outside.path().join("launchSettings.json").exists());

        let linked_file = TestDir::new();
        let project = class_library(&linked_file);
        linked_file.mkdir("Properties");
        symlink(outside.path().join("victim.json"), linked_file.path().join("Properties/launchSettings.json")).unwrap();
        assert!(set_up(&project, &target(), &host).unwrap_err().to_string().contains("links outside"));

        let linked_temp = TestDir::new();
        let project = class_library(&linked_temp);
        linked_temp.mkdir("Properties");
        symlink(outside.path().join("victim.json"), linked_temp.path().join("Properties/launchSettings.json.kui-tmp"))
            .unwrap();
        set_up(&project, &target(), &host).unwrap();
        assert_eq!(std::fs::read_to_string(outside.path().join("victim.json")).unwrap(), "{}");
    }

    #[test]
    fn adds_a_class_library_profile_with_the_installed_test_tool() {
        let dir = TestDir::new();
        let project = class_library(&dir);
        let home = home_with_test_tool();
        let result = set_up(&project, &target(), &Host { windows: false, home: Some(home.path().into()) }).unwrap();
        assert_eq!(result.profiles, ["KUI OrderProcessor"]);

        let profile = &read(&dir, "Properties/launchSettings.json")["profiles"]["KUI OrderProcessor"];
        assert_eq!(profile["workingDirectory"], "bin/$(Configuration)/net8.0");
        let args = profile["commandLineArgs"].as_str().unwrap();
        assert!(args.starts_with("exec --depsfile ./OrderLambda.deps.json --runtimeconfig ./OrderLambda.runtimeconfig.json %HOME%/.dotnet/tools/.store/amazon.lambda.testtool/0.16.1/"), "{args}");
        assert!(args.ends_with(" OrderLambda::OrderLambda.OrderProcessor::FunctionHandler"), "{args}");
        assert_eq!(profile["environmentVariables"]["AWS_LAMBDA_RUNTIME_API"], "localhost:5050/OrderProcessor");
    }

    #[test]
    fn a_class_library_profile_needs_the_test_tool() {
        let dir = TestDir::new();
        let error = set_up(&class_library(&dir), &target(), &Host { windows: true, home: None }).unwrap_err();
        assert!(error.to_string().contains("dotnet tool install"));
        assert!(!dir.path().join("Properties/launchSettings.json").exists());
    }

    #[test]
    fn adds_a_vs_code_configuration_next_to_commented_ones() {
        let dir = TestDir::new();
        dir.write(
            ".vscode/launch.json",
            "{\n  // Use IntelliSense to learn about possible attributes.\n  \"version\": \"0.2.0\",\n  \"configurations\": [\n    { \"name\": \"Tests\", \"type\": \"go\", },\n  ]\n}\n",
        );
        let project = FunctionProject { dir: dir.path().into(), language: Language::Go, handler: String::new() };
        set_up(&project, &target(), &Host { windows: false, home: None }).unwrap();

        let configurations = read(&dir, ".vscode/launch.json")["configurations"].as_array().unwrap().clone();
        assert_eq!(configurations.len(), 2);
        assert_eq!(configurations[1]["name"], "KUI OrderProcessor");
        assert_eq!(configurations[1]["type"], "go");
        assert_eq!(configurations[1]["env"]["AWS_LAMBDA_RUNTIME_API"], "localhost:5050/OrderProcessor");

        // Setting up again updates that configuration rather than adding another.
        let result = set_up(&project, &renamed(), &Host { windows: false, home: None }).unwrap();
        assert_eq!(result.profiles, ["KUI OrderProcessor"]);
        let doc = read(&dir, ".vscode/launch.json");
        assert_eq!(doc["configurations"].as_array().unwrap().len(), 2);
        assert_eq!(doc["configurations"][1]["env"]["AWS_LAMBDA_RUNTIME_API"], "localhost:5050/Billing");
    }

    #[test]
    fn node_and_python_configurations_need_a_handler() {
        let dir = TestDir::new();
        let mut project = FunctionProject { dir: dir.path().into(), language: Language::Node, handler: String::new() };
        let host = Host { windows: false, home: None };
        assert!(set_up(&project, &target(), &host).is_err());
        project.handler = "index.handler".into();
        set_up(&project, &target(), &host).unwrap();
        let config = &read(&dir, ".vscode/launch.json")["configurations"][0];
        assert_eq!(
            config["runtimeArgs"],
            json!(["--input-type=module", "--eval", launch::NODE_RUNTIME, "index.handler"])
        );

        project.language = Language::Python;
        project.handler = "lambda_function.lambda_handler".into();
        std::fs::remove_file(dir.path().join(".vscode/launch.json")).unwrap();
        set_up(&project, &target(), &host).unwrap();
        let config = &read(&dir, ".vscode/launch.json")["configurations"][0];
        assert_eq!(
            (config["code"].as_str(), &config["args"]),
            (Some(launch::PYTHON_RUNTIME), &json!(["lambda_function.lambda_handler"]))
        );
    }

    #[test]
    fn leaves_a_broken_file_alone() {
        let dir = TestDir::new();
        dir.write(".vscode/launch.json", "{ \"configurations\": [ oops ] }");
        let project = FunctionProject { dir: dir.path().into(), language: Language::Rust, handler: String::new() };
        let error = set_up(&project, &target(), &Host { windows: false, home: None }).unwrap_err().to_string();
        assert!(error.contains("line 1"), "{error}");
        assert!(!error.contains("oops"), "the error message quotes the file");
        assert_eq!(
            std::fs::read_to_string(dir.path().join(".vscode/launch.json")).unwrap(),
            "{ \"configurations\": [ oops ] }"
        );
    }
}
