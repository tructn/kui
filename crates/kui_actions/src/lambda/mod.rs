//! Invokes functions through the Lambda Invoke API that the .NET Lambda Test
//! Tool serves. It's one HTTP call and the Test Tool doesn't check request
//! signatures, so a plain client does the job without the AWS
//! SDK or any AWS credentials.

mod client;
mod invoke;
mod plan;
mod probe;
mod response;
mod runtime;
#[cfg(test)]
pub(crate) mod test_server;
pub mod validate;

pub use client::{client, invocation_url};
pub use invoke::{Call, invoke};
pub(crate) use plan::{check_target, plan};
pub use probe::{check_endpoint, probe};
