//! Links each function in the `examples/` folder beside the repo the way the "Local function" panel does.

use std::path::{Path, PathBuf};

use kui_actions::function;
use kui_actions::model::{LambdaTarget, Language};

struct Example {
    folder: &'static str,
    language: Language,
    /// Where the function is, under the folder a user picks.
    dir: &'static str,
    handler: &'static str,
}

const DOTNET: Example = Example {
    folder: "order-lambda",
    language: Language::Dotnet,
    dir: "src/OrderLambda",
    handler: "OrderLambda::OrderLambda.OrderProcessor::FunctionHandler",
};
const NODE: Example =
    Example { folder: "order-lambda-node", language: Language::Node, dir: "", handler: "index.handler" };
const PYTHON: Example = Example {
    folder: "order-lambda-python",
    language: Language::Python,
    dir: "",
    handler: "lambda_function.lambda_handler",
};
const GO: Example = Example { folder: "order-lambda-go", language: Language::Go, dir: "", handler: "" };
const RUST: Example = Example { folder: "order-lambda-rust", language: Language::Rust, dir: "", handler: "" };

impl Example {
    fn path(&self) -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../examples").join(self.folder).canonicalize().unwrap()
    }
}

fn target(function_name: &str) -> LambdaTarget {
    LambdaTarget {
        endpoint: "http://localhost:5050".into(),
        function_name: function_name.into(),
        timeout_secs: 900,
        concurrency: 1,
    }
}

#[test]
fn finds_every_example_function_from_the_folder_a_user_picks() {
    // The examples live beside the repo, so a bare checkout doesn't have them.
    if !Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../examples").is_dir() {
        return;
    }
    for example in [DOTNET, NODE, PYTHON, GO, RUST] {
        let project = function::detect(&example.path()).unwrap();
        assert_eq!(project.language, example.language, "{}", example.folder);
        assert_eq!(project.dir, example.path().join(example.dir).canonicalize().unwrap(), "{}", example.folder);
        assert_eq!(project.handler, example.handler, "{}", example.folder);
        let view = function::view(&project, &target("Orders"));
        assert_eq!(view.runtime_api, "localhost:5050/Orders", "{}", example.folder);
    }
}
