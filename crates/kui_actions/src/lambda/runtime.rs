//! The .NET Lambda Test Tool, which serves the Lambda Invoke API for a function
//! the user runs themselves, e.g. under the Visual Studio debugger.

pub const LABEL: &str = "Lambda Test Tool";
pub const START_COMMAND: &str = "dotnet lambda-test-tool start --lambda-emulator-port 5050";

/// The Test Tool holds an invocation until a process asks for events under
/// that function's name, so no answer usually means no such process.
pub(super) fn no_answer_hint(function: &str) -> String {
    format!(
        "The event waits in the Test Tool until a function asks for it: check the function is running \
         and its AWS_LAMBDA_RUNTIME_API ends in /{function}."
    )
}
