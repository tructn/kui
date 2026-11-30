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

/// How far below the project to look for C# files, and how many at most.
const SOURCE_DEPTH: usize = 3;
const SOURCE_LIMIT: usize = 200;

/// `Assembly::Namespace.Class::Method`, the class-library handler format of
/// every managed .NET runtime through `dotnet10`, for the first handler found in
/// the project's C# files.
pub fn find_handler(dir: &Path, assembly: &str) -> Option<String> {
    source_files(dir)
        .iter()
        .filter_map(|file| read_small(file).ok())
        .find_map(|source| handler_in(&source))
        .map(|(type_name, method)| format!("{assembly}::{type_name}::{method}"))
}

fn source_files(dir: &Path) -> Vec<PathBuf> {
    let mut files = Vec::new();
    let mut level = vec![dir.to_path_buf()];
    for _ in 0..SOURCE_DEPTH {
        let mut next = Vec::new();
        for folder in &level {
            let Ok(entries) = std::fs::read_dir(folder) else { continue };
            let mut paths: Vec<(PathBuf, bool)> = entries
                .flatten()
                .filter(|e| e.file_name().to_str().is_some_and(|n| !n.starts_with('.') && n != "bin" && n != "obj"))
                .filter_map(|e| Some((e.path(), e.file_type().ok()?.is_dir())))
                .collect();
            paths.sort();
            for (path, is_dir) in paths {
                if is_dir {
                    next.push(path);
                } else if path.extension().is_some_and(|e| e == "cs") {
                    files.push(path);
                    if files.len() >= SOURCE_LIMIT {
                        return files;
                    }
                }
            }
        }
        level = next;
    }
    files
}

/// `(Namespace.Class, Method)` of the first method that takes an
/// `ILambdaContext` or carries `[LambdaFunction]`. A text scan rather than a
/// C# parser: handler declarations are plain enough, and the user can correct
/// the guess. Lambda Annotations points Lambda at the class it generates,
/// `Class_Method_Generated`, not at the method the user wrote.
fn handler_in(source: &str) -> Option<(String, String)> {
    let code: String =
        source.lines().map(|line| line.split("//").next().unwrap_or_default()).collect::<Vec<_>>().join("\n");
    let by_context = code.match_indices("ILambdaContext").filter_map(|(at, _)| method_taking(&code, at));
    let by_attribute = code.match_indices("[LambdaFunction").filter_map(|(at, _)| method_after(&code, at));
    let (name_at, method) = by_context.chain(by_attribute).min_by_key(|(at, _)| *at)?;
    let before = &code[..name_at];
    let class = last_declared(before, "class")?;
    let member_start = before.rfind(['{', '}', ';']).map_or(0, |i| i + 1);
    let annotated = before[member_start..].contains("[LambdaFunction");
    let class = if annotated { format!("{class}_{method}_Generated") } else { class.to_string() };
    let type_name = match last_declared(before, "namespace") {
        Some(namespace) => format!("{namespace}.{class}"),
        None => class,
    };
    Some((type_name, method.to_string()))
}

/// The method whose open parameter list holds `at`, with where its name starts.
fn method_taking(code: &str, at: usize) -> Option<(usize, &str)> {
    let before = &code[..at];
    let open = before.rfind('(')?;
    if before[open..].contains(')') {
        return None;
    }
    name_before(code, open)
}

/// The method an attribute at `at` is placed on.
fn method_after(code: &str, at: usize) -> Option<(usize, &str)> {
    let mut rest = at;
    // Skips it and any attributes stacked after it, like `[HttpApi(...)]`.
    while let Some(start) = code[rest..].find(|c: char| !c.is_whitespace()).map(|i| rest + i)
        && code[start..].starts_with('[')
    {
        rest = start + closing_bracket(&code[start..])? + 1;
    }
    let open = rest + code[rest..].find('(')?;
    name_before(code, open)
}

fn closing_bracket(text: &str) -> Option<usize> {
    let mut depth = 0usize;
    for (i, c) in text.char_indices() {
        match c {
            '[' => depth += 1,
            ']' => {
                depth = depth.checked_sub(1)?;
                if depth == 0 {
                    return Some(i);
                }
            }
            _ => {}
        }
    }
    None
}

fn name_before(code: &str, open: usize) -> Option<(usize, &str)> {
    let trimmed = code[..open].trim_end();
    let start = trimmed.rfind(|c: char| !is_ident(c)).map_or(0, |i| i + 1);
    let name = &trimmed[start..];
    name.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_').then_some((start, name))
}

/// The name after the last `keyword` in `code`, e.g. `Orders.Api` for `namespace Orders.Api;`.
fn last_declared<'a>(code: &'a str, keyword: &str) -> Option<&'a str> {
    code.match_indices(keyword)
        .filter(|(at, _)| !code[..*at].ends_with(is_ident))
        .filter_map(|(at, _)| {
            let rest = &code[at + keyword.len()..];
            let name = rest.strip_prefix(char::is_whitespace)?.trim_start();
            let name = &name[..name.find(|c: char| !is_ident(c) && c != '.').unwrap_or(name.len())];
            (!name.is_empty()).then_some(name)
        })
        .last()
}

fn is_ident(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_'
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

pub(super) const INSTALL_TEST_TOOL: &str =
    "Install the Lambda Test Tool first: dotnet tool install -g Amazon.Lambda.TestTool";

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

    fn pair(type_name: &str, method: &str) -> Option<(String, String)> {
        Some((type_name.to_string(), method.to_string()))
    }

    #[test]
    fn finds_the_handler_of_an_aws_template() {
        let source = r#"
using Amazon.Lambda.Core;

[assembly: LambdaSerializer(typeof(Amazon.Lambda.Serialization.SystemTextJson.DefaultLambdaJsonSerializer))]

namespace OrderLambda;

public class OrderProcessor
{
    /// <param name="context">The ILambdaContext that provides methods for logging.</param>
    public async Task<string> FunctionHandler(
        SQSEvent evnt,
        ILambdaContext context)
    {
        return await Task.FromResult(Helper(evnt));
    }
}
"#;
        assert_eq!(handler_in(source), pair("OrderLambda.OrderProcessor", "FunctionHandler"));
    }

    #[test]
    fn reads_block_namespaces_and_the_global_one() {
        let block = "namespace Orders.Api\n{\n    public class Function\n    {\n        public string Handle(string input, ILambdaContext ctx) => input;\n    }\n}";
        assert_eq!(handler_in(block), pair("Orders.Api.Function", "Handle"));
        let global = "public class Function { public void Run(Stream s, ILambdaContext c) {} }";
        assert_eq!(handler_in(global), pair("Function", "Run"));
    }

    #[test]
    fn points_lambda_annotations_at_the_generated_class() {
        let source = "namespace Greeter;\npublic class Functions\n{\n    [LambdaFunction(MemorySize = 512)]\n    [HttpApi(LambdaHttpMethod.Get, \"/\")]\n    public string Hello(string name) => name;\n}";
        assert_eq!(handler_in(source), pair("Greeter.Functions_Hello_Generated", "Hello"));
    }

    #[test]
    fn ignores_code_without_a_handler() {
        assert_eq!(
            handler_in("namespace A;\n// public void Fake(ILambdaContext c)\npublic class B { void C() { D(1); } }"),
            None
        );
    }

    #[test]
    fn handler_names_the_assembly_and_skips_build_output() {
        let dir = TestDir::new();
        dir.write("bin/Debug/net10.0/Generated.cs", "namespace X; class Y { void Z(ILambdaContext c) {} }");
        assert_eq!(find_handler(dir.path(), "OrderLambda"), None);
        dir.write("src/Function.cs", "namespace OrderLambda;\npublic class OrderProcessor\n{\n    public void FunctionHandler(SQSEvent e, ILambdaContext c) {}\n}");
        assert_eq!(
            find_handler(dir.path(), "OrderLambda").as_deref(),
            Some("OrderLambda::OrderLambda.OrderProcessor::FunctionHandler")
        );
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
