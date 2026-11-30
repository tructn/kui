use serde::Serialize;

/// What answered at a local Lambda endpoint.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum EndpointCheck {
    Ready,
    NotRunning { message: String },
    Unexpected { message: String },
}

/// What `start_test_tool` found or did.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum TestToolStart {
    AlreadyRunning,
    Started,
}
