use serde_json::Value;

use super::runtime::LABEL;
use crate::model::ExecutionStatus;
use crate::run::Outcome;

/// What the Invoke API answered.
pub struct Response {
    pub status: u16,
    /// `X-Amz-Function-Error` was set: the handler ran and threw.
    pub function_error: bool,
    pub body: Vec<u8>,
}

/// Maps the Invoke API's answer to an outcome.
pub fn read_response(response: Response) -> Outcome {
    let Response { status, function_error, body } = response;
    if (200..300).contains(&status) {
        return if function_error {
            Outcome {
                status: ExecutionStatus::FunctionError,
                error: Some(function_error_text(&body)),
                response: Some(body),
                retryable: false,
            }
        } else {
            Outcome { status: ExecutionStatus::Succeeded, response: Some(body), error: None, retryable: false }
        };
    }
    let detail = service_message(&body).map(|m| format!(": {m}")).unwrap_or_default();
    let error = match status {
        400 | 413 => format!("The {LABEL} rejected the payload{detail}"),
        _ => format!("The {LABEL} answered HTTP {status}{detail}"),
    };
    Outcome {
        status: ExecutionStatus::Failed,
        response: (!body.is_empty()).then_some(body),
        error: Some(error),
        retryable: false,
    }
}

/// `errorType: errorMessage` from a Lambda error body, which every runtime sends.
fn function_error_text(body: &[u8]) -> String {
    let parsed: Option<Value> = serde_json::from_slice(body).ok();
    let field = |name: &str| parsed.as_ref().and_then(|v| v.get(name)).and_then(Value::as_str).map(str::to_string);
    match (field("errorType"), field("errorMessage")) {
        (Some(kind), Some(message)) => format!("{kind}: {message}"),
        (None, Some(message)) => message,
        (Some(kind), None) => kind,
        (None, None) => "The function threw an error".to_string(),
    }
}

fn service_message(body: &[u8]) -> Option<String> {
    let parsed: Value = serde_json::from_slice(body).ok()?;
    ["message", "Message"].iter().find_map(|k| parsed.get(*k)?.as_str().map(str::to_string))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answer(status: u16, function_error: bool, body: &[u8]) -> Outcome {
        read_response(Response { status, function_error, body: body.to_vec() })
    }

    #[test]
    fn success_keeps_the_response() {
        let out = answer(200, false, b"{\"ok\":true}");
        assert_eq!(out.status, ExecutionStatus::Succeeded);
        assert_eq!(out.response.as_deref(), Some(&b"{\"ok\":true}"[..]));
        assert_eq!(out.error, None);
    }

    #[test]
    fn function_errors_show_type_and_message() {
        let body =
            br#"{"errorType":"System.InvalidOperationException","errorMessage":"no total","stackTrace":["at X"]}"#;
        let out = answer(200, true, body);
        assert_eq!(out.status, ExecutionStatus::FunctionError);
        assert_eq!(out.error.as_deref(), Some("System.InvalidOperationException: no total"));
        assert!(out.response.is_some());
        let out = answer(200, true, b"not json");
        assert_eq!(out.error.as_deref(), Some("The function threw an error"));
    }

    #[test]
    fn other_errors_carry_the_test_tools_message() {
        let out = answer(400, false, br#"{"message":"Could not parse request body into json"}"#);
        assert_eq!(
            out.error.as_deref(),
            Some("The Lambda Test Tool rejected the payload: Could not parse request body into json")
        );
        assert!(!out.retryable, "the same payload would be rejected again");
        let out = answer(502, false, b"");
        assert_eq!(out.error.as_deref(), Some("The Lambda Test Tool answered HTTP 502"));
        assert_eq!(out.response, None);
        let out = answer(413, false, b"too big");
        assert_eq!(out.error.as_deref(), Some("The Lambda Test Tool rejected the payload"));
    }
}
