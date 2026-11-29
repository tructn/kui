//! What a .NET Lambda needs to run under the Test Tool. An executable project
//! (`OutputType` Exe, using `LambdaBootstrapBuilder`) reads
//! `AWS_LAMBDA_RUNTIME_API` itself. A class library, like AWS's templates and
//! `examples/order-lambda`, has no `Main`: it runs under the runtime shim that
//! ships inside the Test Tool, which loads the handler by name.

use std::path::{Path, PathBuf};

use super::read_small;
use crate::{Error, Result};

#[derive(Debug, Clone, PartialEq)]
pub struct DotnetProject {
    pub file: PathBuf,
    /// Names the `.deps.json` and `.runtimeconfig.json` the build writes.
    pub assembly: String,
    pub framework: String,
    pub executable: bool,
}

pub fn find_project(dir: &Path) -> Option<PathBuf> {
    let mut found: Vec<PathBuf> = std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|e| e.path())
        .filter(|p| matches!(p.extension().and_then(|e| e.to_str()), Some("csproj" | "fsproj")))
        .collect();
    found.sort();
    found.into_iter().next()
}

pub fn read(dir: &Path) -> Result<DotnetProject> {
    let file = find_project(dir).ok_or_else(|| Error::msg("The folder has no .csproj or .fsproj file anymore"))?;
    let stem = file.file_stem().and_then(|s| s.to_str()).unwrap_or("Function").to_string();
    let text = read_small(&file)?;
    parse(file, &stem, &text)
}

fn parse(file: PathBuf, stem: &str, csproj: &str) -> Result<DotnetProject> {
    let framework = tag(csproj, "TargetFramework")
        .or_else(|| tag(csproj, "TargetFrameworks").and_then(|all| all.split(';').next()))
        .map(str::trim)
        .filter(|f| !f.is_empty())
        .ok_or_else(|| Error::msg("The project file sets no TargetFramework"))?
        .to_string();
    Ok(DotnetProject {
        file,
        assembly: tag(csproj, "AssemblyName").map_or_else(|| stem.to_string(), |a| a.trim().to_string()),
        framework,
        executable: tag(csproj, "OutputType").is_some_and(|t| t.trim().eq_ignore_ascii_case("exe")),
    })
}

/// The text of the first `<name>…</name>`. Enough for the properties a Lambda
/// project sets directly; MSBuild conditions and imports aren't evaluated.
fn tag<'a>(xml: &'a str, name: &str) -> Option<&'a str> {
    let open = format!("<{name}>");
    let start = xml.find(&open)? + open.len();
    let end = xml[start..].find(&format!("</{name}>"))?;
    Some(&xml[start..start + end])
}

/// The installed Test Tool's version, or how to install it.
pub fn installed_test_tool(home: Option<&Path>) -> Result<String> {
    home.and_then(test_tool_version).ok_or_else(|| Error::msg(INSTALL_TEST_TOOL))
}

/// The newest installed `Amazon.Lambda.TestTool`, from the global tools store.
fn test_tool_version(home: &Path) -> Option<String> {
    let store = home.join(".dotnet/tools/.store/amazon.lambda.testtool");
    std::fs::read_dir(store)
        .ok()?
        .flatten()
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|v| v.starts_with(|c: char| c.is_ascii_digit()))
        .max_by_key(|v| version_key(v))
}

fn version_key(version: &str) -> Vec<u64> {
    version.split(['.', '-']).map(|part| part.parse().unwrap_or(0)).collect()
}

/// The runtime shim inside the Test Tool, under `home` (a real folder, or
/// `%HOME%` for a launch profile).
pub fn shim(home: &str, version: &str, framework: &str) -> String {
    format!(
        "{home}/.dotnet/tools/.store/amazon.lambda.testtool/{version}/amazon.lambda.testtool/{version}/content/Amazon.Lambda.RuntimeSupport/{framework}/Amazon.Lambda.RuntimeSupport.TestTool.dll"
    )
}

/// `dotnet` arguments that run a class library's `handler` under the shim,
/// from the build output folder.
pub fn exec_args(project: &DotnetProject, shim: String, handler: &str) -> Vec<String> {
    vec![
        "exec".to_string(),
        "--depsfile".to_string(),
        format!("./{}.deps.json", project.assembly),
        "--runtimeconfig".to_string(),
        format!("./{}.runtimeconfig.json", project.assembly),
        shim,
        handler.to_string(),
    ]
}

const INSTALL_TEST_TOOL: &str = "Install the Lambda Test Tool first: dotnet tool install -g Amazon.Lambda.TestTool";

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_dir::TestDir;

    #[test]
    fn reads_a_class_library_like_the_example() {
        let csproj = "<Project><PropertyGroup><TargetFramework>net8.0</TargetFramework></PropertyGroup></Project>";
        let project = parse("a/OrderLambda.csproj".into(), "OrderLambda", csproj).unwrap();
        assert_eq!(
            (project.assembly.as_str(), project.framework.as_str(), project.executable),
            ("OrderLambda", "net8.0", false)
        );
    }

    #[test]
    fn reads_an_executable_with_its_own_assembly_name() {
        let csproj = "<OutputType>Exe</OutputType><TargetFrameworks>net9.0;net8.0</TargetFrameworks><AssemblyName>Fn</AssemblyName>";
        let project = parse("Other.csproj".into(), "Other", csproj).unwrap();
        assert_eq!((project.assembly.as_str(), project.framework.as_str(), project.executable), ("Fn", "net9.0", true));
    }

    #[test]
    fn needs_a_target_framework() {
        assert!(parse("x.csproj".into(), "x", "<Project/>").is_err());
    }

    #[test]
    fn picks_the_newest_installed_test_tool() {
        let home = TestDir::new();
        for v in ["0.9.1", "0.16.1", "0.10.0", "not-a-version"] {
            home.mkdir(&format!(".dotnet/tools/.store/amazon.lambda.testtool/{v}"));
        }
        assert_eq!(test_tool_version(home.path()).as_deref(), Some("0.16.1"));
        assert_eq!(test_tool_version(Path::new("/nowhere")), None);
    }
}
