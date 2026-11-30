//! Works out what kind of function a picked folder holds. The user may pick
//! the function's own folder, a SAM project root (whose `template.yaml` points
//! at it with `CodeUri`) or a folder a little above it.

use std::path::{Path, PathBuf};

use super::{dotnet, read_small};
use crate::lambda::validate::{MAX_FUNCTION_NAME, is_function_name_char};
use crate::model::{FunctionProject, Language};
use crate::{Error, Result};

/// How far below the picked folder to look, and how many folders at most.
const SEARCH_DEPTH: usize = 3;
const SEARCH_LIMIT: usize = 2000;
const SKIPPED: &[&str] = &["node_modules", "target", "bin", "obj", "venv", "__pycache__", "dist", "build"];

pub fn detect(picked: &Path) -> Result<FunctionProject> {
    let dir = locate(picked)?;
    let language = language_of(&dir).ok_or_else(|| Error::msg("That folder holds no Lambda function"))?;
    let handler = match language {
        Language::Dotnet => dotnet_handler(&dir),
        Language::Node | Language::Python => {
            template_handler(&dir).or_else(|| default_handler(&dir, language)).unwrap_or_default()
        }
        Language::Go | Language::Rust => String::new(),
    };
    Ok(FunctionProject { dir, language, handler })
}

pub fn language_of(dir: &Path) -> Option<Language> {
    let has = |name: &str| dir.join(name).is_file();
    if dotnet::find_project(dir).is_some() {
        Some(Language::Dotnet)
    } else if has("go.mod") {
        Some(Language::Go)
    } else if has("Cargo.toml") {
        Some(Language::Rust)
    } else if has("package.json") {
        Some(Language::Node)
    } else if ["requirements.txt", "pyproject.toml", "lambda_function.py", "app.py"].iter().any(|f| has(f)) {
        Some(Language::Python)
    } else {
        None
    }
}

fn locate(picked: &Path) -> Result<PathBuf> {
    if language_of(picked).is_some() {
        return Ok(picked.to_path_buf());
    }
    if let Some(dir) = template(picked).and_then(|t| t.code_uri).and_then(|uri| inside(picked, &picked.join(uri)))
        && language_of(&dir).is_some()
    {
        return Ok(dir);
    }
    let found = search(picked);
    match found.as_slice() {
        [] => Err(Error::msg(
            "No Lambda function in that folder: KUI looks for a .csproj, package.json, requirements.txt, go.mod or Cargo.toml",
        )),
        [one] => Ok(one.clone()),
        several => {
            let names: Vec<String> =
                several.iter().take(3).map(|d| d.strip_prefix(picked).unwrap_or(d).display().to_string()).collect();
            Err(Error::msg(format!("That folder holds several functions ({}…). Choose one of them", names.join(", "))))
        }
    }
}

/// `candidate` if it resolves to a folder under `root`; a `CodeUri` of `../..` must not lead elsewhere.
fn inside(root: &Path, candidate: &Path) -> Option<PathBuf> {
    let root = root.canonicalize().ok()?;
    let dir = candidate.canonicalize().ok()?;
    (dir.starts_with(&root) && dir.is_dir()).then_some(dir)
}

fn search(root: &Path) -> Vec<PathBuf> {
    let mut found = Vec::new();
    let mut level = vec![root.to_path_buf()];
    let mut visited = 0;
    for _ in 0..SEARCH_DEPTH {
        let mut next = Vec::new();
        for dir in &level {
            let Ok(entries) = std::fs::read_dir(dir) else { continue };
            let mut children: Vec<PathBuf> = entries
                .flatten()
                .filter(|e| e.file_type().is_ok_and(|t| t.is_dir()))
                .filter(|e| e.file_name().to_str().is_some_and(|n| !n.starts_with('.') && !SKIPPED.contains(&n)))
                .map(|e| e.path())
                .collect();
            children.sort();
            for child in children {
                visited += 1;
                if visited > SEARCH_LIMIT {
                    return found;
                }
                if language_of(&child).is_some() {
                    found.push(child);
                } else {
                    next.push(child);
                }
            }
        }
        level = next;
    }
    found
}

#[derive(Debug, Default, PartialEq)]
struct Template {
    code_uri: Option<String>,
    handler: Option<String>,
    /// The logical ID of the first function resource.
    function_id: Option<String>,
}

fn template(dir: &Path) -> Option<Template> {
    ["template.yaml", "template.yml"]
        .iter()
        .find_map(|name| read_small(&dir.join(name)).ok())
        .map(|t| parse_template(&t))
}

/// The first `CodeUri` and `Handler`. A line scan rather than a YAML parser:
/// both are plain scalars in every SAM template, and it costs no dependency.
fn parse_template(text: &str) -> Template {
    let mut template = Template::default();
    let mut resource: Option<&str> = None;
    for raw in text.lines() {
        let line = raw.trim_start();
        let indent = raw.len() - line.len();
        if indent == 2
            && let Some(id) = line.strip_suffix(':')
            && id.chars().all(|c| c.is_ascii_alphanumeric())
        {
            resource = Some(id).filter(|id| !id.is_empty());
        }
        if template.function_id.is_none()
            && matches!(
                line.strip_prefix("Type:").map(str::trim),
                Some("AWS::Serverless::Function" | "AWS::Lambda::Function")
            )
        {
            template.function_id = resource.map(str::to_string);
        }
        let value = |key: &str| {
            line.strip_prefix(key).map(|v| v.trim().trim_matches(['"', '\'']).to_string()).filter(|v| !v.is_empty())
        };
        if template.code_uri.is_none() {
            template.code_uri = value("CodeUri:");
        }
        if template.handler.is_none() {
            template.handler = value("Handler:");
        }
    }
    template
}

/// The `Handler` of the nearest `template.yaml` at or above the function.
fn template_handler(dir: &Path) -> Option<String> {
    dir.ancestors().take(4).find_map(|d| template(d)?.handler)
}

/// A name to invoke the function by: its logical ID in the nearest `template.yaml`, else its folder's name.
/// Empty when neither is a valid function name.
pub fn suggest_name(dir: &Path) -> String {
    let name = dir
        .ancestors()
        .take(4)
        .find_map(|d| template(d)?.function_id)
        .or_else(|| dir.file_name().map(|n| n.to_string_lossy().into_owned()))
        .unwrap_or_default();
    name.chars().filter(|c| is_function_name_char(*c)).take(MAX_FUNCTION_NAME).collect()
}

/// An executable gets none: it runs its own `Main`. Otherwise the template's,
/// which is what Lambda itself runs, else one found in the C# source.
fn dotnet_handler(dir: &Path) -> String {
    let Ok(project) = dotnet::read(dir) else { return template_handler(dir).unwrap_or_default() };
    if project.executable {
        return String::new();
    }
    template_handler(dir).or_else(|| dotnet::find_handler(dir, &project.assembly)).unwrap_or_default()
}

fn default_handler(dir: &Path, language: Language) -> Option<String> {
    let files: &[(&str, &str)] = match language {
        Language::Node => &[
            ("index.mjs", "index.handler"),
            ("index.js", "index.handler"),
            ("app.mjs", "app.handler"),
            ("app.js", "app.handler"),
        ],
        Language::Python => {
            &[("lambda_function.py", "lambda_function.lambda_handler"), ("app.py", "app.lambda_handler")]
        }
        Language::Dotnet | Language::Go | Language::Rust => &[],
    };
    files.iter().find(|(file, _)| dir.join(file).is_file()).map(|(_, handler)| handler.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_dir::TestDir;

    #[test]
    fn finds_the_example_from_its_sam_root() {
        let root = TestDir::new();
        root.write("template.yaml", "Globals:\n  Function:\n    CodeUri: ./src/OrderLambda\nResources:\n  OrderProcessor:\n    Properties:\n      Handler: OrderLambda::OrderLambda.OrderProcessor::FunctionHandler\n");
        root.write("src/OrderLambda/OrderLambda.csproj", "<TargetFramework>net8.0</TargetFramework>");
        let project = detect(root.path()).unwrap();
        assert_eq!(project.language, Language::Dotnet);
        assert!(project.dir.ends_with("src/OrderLambda"));
        assert_eq!(project.handler, "OrderLambda::OrderLambda.OrderProcessor::FunctionHandler");

        // Picking the project folder itself finds the template above it.
        let direct = detect(&root.path().join("src/OrderLambda")).unwrap();
        assert_eq!(direct.handler, project.handler);
    }

    #[test]
    fn finds_a_dotnet_handler_without_a_template() {
        let dir = TestDir::new();
        dir.write("Billing.csproj", "<TargetFramework>net10.0</TargetFramework><AssemblyName>BillingFn</AssemblyName>");
        dir.write(
            "Function.cs",
            "namespace Billing.Handlers;\npublic class Invoice\n{\n    public void Handle(SQSEvent e, ILambdaContext c) {}\n}",
        );
        assert_eq!(detect(dir.path()).unwrap().handler, "BillingFn::Billing.Handlers.Invoice::Handle");

        dir.write("Billing.csproj", "<OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework>");
        assert_eq!(detect(dir.path()).unwrap().handler, "", "an executable runs its own Main");
    }

    #[test]
    fn suggests_the_template_function_or_the_folder_name() {
        let sam = TestDir::new();
        sam.write(
            "template.yaml",
            "Resources:\n  Bucket:\n    Type: AWS::S3::Bucket\n  OrderProcessor:\n    Type: AWS::Serverless::Function\n",
        );
        sam.write("go.mod", "");
        assert_eq!(suggest_name(sam.path()), "OrderProcessor");

        let bare = TestDir::new();
        bare.write("orders/go.mod", "");
        assert_eq!(suggest_name(&bare.path().join("orders")), "orders");
    }

    #[test]
    fn guesses_node_and_python_handlers() {
        let node = TestDir::new();
        node.write("package.json", "{}");
        node.write("index.mjs", "");
        assert_eq!(detect(node.path()).unwrap().handler, "index.handler");

        let python = TestDir::new();
        python.write("requirements.txt", "");
        python.write("lambda_function.py", "");
        let project = detect(python.path()).unwrap();
        assert_eq!((project.language, project.handler.as_str()), (Language::Python, "lambda_function.lambda_handler"));
    }

    #[test]
    fn go_and_rust_need_no_handler() {
        let go = TestDir::new();
        go.write("go.mod", "module fn");
        assert_eq!(
            detect(go.path()).unwrap(),
            FunctionProject { dir: go.path().to_path_buf(), language: Language::Go, handler: String::new() }
        );
        let rust = TestDir::new();
        rust.write("Cargo.toml", "");
        rust.write("template.yaml", "Handler: bootstrap\n");
        assert_eq!(detect(rust.path()).unwrap().handler, "");
    }

    #[test]
    fn looks_below_the_picked_folder_but_not_in_dependencies() {
        let root = TestDir::new();
        root.write("node_modules/some-dep/package.json", "{}");
        root.write("functions/orders/go.mod", "");
        assert!(detect(root.path()).unwrap().dir.ends_with("functions/orders"));

        root.write("functions/billing/Cargo.toml", "");
        let error = detect(root.path()).unwrap_err().to_string();
        assert!(error.contains("several functions"), "{error}");
    }

    #[test]
    fn a_code_uri_cannot_leave_the_picked_folder() {
        let outer = TestDir::new();
        outer.write("elsewhere/go.mod", "");
        outer.write("picked/template.yaml", "CodeUri: ../elsewhere\n");
        assert!(detect(&outer.path().join("picked")).is_err());
    }

    #[test]
    fn says_what_it_looked_for() {
        let empty = TestDir::new();
        assert!(detect(empty.path()).unwrap_err().to_string().contains(".csproj"));
    }
}
