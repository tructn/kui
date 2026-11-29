//! Links each function in the `examples/` folder beside the repo the way the "Local function" panel does.
//! The ignored tests also start them with KUI's launcher and invoke them end to
//! end; they need each language's toolchain and the Test Tool running:
//!
//!   dotnet lambda-test-tool start --lambda-emulator-port 5050 --no-launch-window
//!   cargo test -p kui_actions --test function_example -- --ignored

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use reqwest::Url;

use kui_actions::function::{self, Host};
use kui_actions::lambda::{self, Call};
use kui_actions::model::{ExecutionStatus, FunctionState, LambdaRuntime, LambdaTarget, Language, Launch};

const EVENT: &[u8] = include_bytes!("fixtures/msk-event.json");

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

/// Each example under its own name, so the ignored tests can share one Test Tool in parallel.
fn target(function_name: &str) -> LambdaTarget {
    LambdaTarget {
        runtime: LambdaRuntime::TestTool,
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
        let view = function::view(&project, &target("Orders"), &Host::current());
        if example.language != Language::Dotnet {
            assert!(matches!(view.launch, Launch::Ready { .. }), "{}: {:?}", example.folder, view.launch);
        }
    }
}

/// The sample event with its one order changed to total `total`.
fn order(total: u32) -> Vec<u8> {
    let mut event: serde_json::Value = serde_json::from_slice(EVENT).unwrap();
    let value = format!(r#"{{"orderId":"order-3","customer":"cust-3","total":{total},"status":"NEW"}}"#);
    event["records"]["demo.orders-0"][0]["value"] = STANDARD.encode(value).into();
    serde_json::to_vec(&event).unwrap()
}

/// Starts the example with KUI's launcher, then sends it an order it charges and one it refuses.
async fn invokes_through_the_test_tool(example: Example, function_name: &str) {
    let project = function::detect(&example.path()).unwrap();
    let host = Host::current();
    let target = target(function_name);
    let view = function::view(&project, &target, &host);
    assert!(matches!(view.launch, Launch::Ready { .. }), "{:?}", view.launch);

    let run = function::start(&project, &target, &host).unwrap();
    let client = lambda::client().unwrap();
    let call = Call {
        runtime: LambdaRuntime::TestTool,
        url: lambda::invocation_url(&Url::parse("http://localhost:5050").unwrap(), function_name).unwrap(),
        function: function_name.into(),
        // Covers the build on the first event.
        timeout: Duration::from_secs(300),
    };
    let console = || run.output().lines.into_iter().map(|l| l.text).collect::<Vec<_>>().join("\n");

    let charged = lambda::invoke(&client, &call, EVENT.to_vec()).await;
    assert_eq!(charged.status, ExecutionStatus::Succeeded, "{:?}\n{}", charged.error, console());
    let response = String::from_utf8(charged.response.unwrap_or_default()).unwrap();
    assert!(response.contains(r#""charge""#), "{response}");
    assert!(console().contains("demo.orders[0]@3"), "the handler's log isn't in the console:\n{}", console());

    let refused = lambda::invoke(&client, &call, order(999)).await;
    let message = if example.language == Language::Go {
        // The Test Tool can't carry Go's error report, so the sample refuses in its result.
        assert_eq!(refused.status, ExecutionStatus::Succeeded, "{:?}\n{}", refused.error, console());
        String::from_utf8(refused.response.unwrap_or_default()).unwrap()
    } else {
        assert_eq!(refused.status, ExecutionStatus::FunctionError, "{:?}\n{}", refused.error, console());
        refused.error.unwrap_or_default()
    };
    assert!(message.contains("over the 450 review limit"), "{message}");

    assert!(run.stop());
    let stopped = Instant::now();
    while run.is_active() {
        assert!(stopped.elapsed() < Duration::from_secs(10), "the function didn't stop");
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    assert_eq!(run.output().state, FunctionState::Stopped);
}

#[tokio::test]
#[ignore = "needs the .NET SDK and the Lambda Test Tool running on port 5050"]
async fn runs_the_dotnet_example() {
    invokes_through_the_test_tool(DOTNET, "DotnetOrders").await;
}

#[tokio::test]
#[ignore = "needs Node.js and the Lambda Test Tool running on port 5050"]
async fn runs_the_node_example() {
    invokes_through_the_test_tool(NODE, "NodeOrders").await;
}

#[tokio::test]
#[ignore = "needs Python 3 and the Lambda Test Tool running on port 5050"]
async fn runs_the_python_example() {
    invokes_through_the_test_tool(PYTHON, "PythonOrders").await;
}

#[tokio::test]
#[ignore = "needs Go and the Lambda Test Tool running on port 5050"]
async fn runs_the_go_example() {
    invokes_through_the_test_tool(GO, "GoOrders").await;
}

#[tokio::test]
#[ignore = "needs Rust and the Lambda Test Tool running on port 5050"]
async fn runs_the_rust_example() {
    invokes_through_the_test_tool(RUST, "RustOrders").await;
}
