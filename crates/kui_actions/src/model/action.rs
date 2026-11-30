use serde::{Deserialize, Serialize};

/// A saved Action: consume a topic and hand each message to an executor.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Action {
    /// Empty when the UI saves a new Action; the store assigns one.
    #[serde(default)]
    pub id: String,
    pub name: String,
    pub cluster_id: String,
    pub source: Source,
    pub executor: Executor,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    pub topic: String,
    /// KUI joins this group and commits offsets for it.
    pub group_id: String,
    pub start_from: StartFrom,
}

/// Where a group without committed offsets starts. A group with committed
/// offsets always resumes from them, which is what makes Stop/Start resume.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StartFrom {
    Latest,
    Earliest,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Executor {
    LocalLambda(LambdaTarget),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LambdaTarget {
    /// Where the .NET Lambda Test Tool listens, e.g. `http://localhost:5050`.
    pub endpoint: String,
    /// The name after the port in the function's `AWS_LAMBDA_RUNTIME_API`.
    pub function_name: String,
    pub timeout_secs: u32,
    /// Invocations running at once; never more than one per partition.
    pub concurrency: u8,
}
