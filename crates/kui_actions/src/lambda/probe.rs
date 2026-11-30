use std::time::Duration;

use reqwest::{Client, Url};

use super::client::{client, endpoint_url, not_running};
use super::runtime::START_COMMAND;
use super::validate;
use crate::Result;
use crate::model::EndpointCheck;

const PROBE_TIMEOUT: Duration = Duration::from_secs(5);

/// Checks an endpoint as the user typed it.
pub async fn probe(endpoint: &str) -> Result<EndpointCheck> {
    let endpoint = validate::endpoint(endpoint)?;
    Ok(check_endpoint(&client()?, &endpoint).await)
}

/// The Test Tool accepts an invocation for any name and holds it until a
/// function asks for it, so probing with one would leave an event queued and
/// hang. It has a health check instead.
pub async fn check_endpoint(client: &Client, endpoint: &Url) -> EndpointCheck {
    let url = match endpoint_url(endpoint, &["lambda-runtime-api", "healthcheck"]) {
        Ok(url) => url,
        Err(e) => return EndpointCheck::Unexpected { message: e.to_string() },
    };
    let response = match client.get(url.clone()).timeout(PROBE_TIMEOUT).send().await {
        Ok(response) => response,
        Err(e) => return failed_probe(e, &url),
    };
    let status = response.status().as_u16();
    match response.bytes().await {
        Ok(body) if status == 200 && body.as_ref() == b"health" => EndpointCheck::Ready,
        _ => EndpointCheck::Unexpected {
            message: format!("Something answers there (HTTP {status}), but not like `{START_COMMAND}`"),
        },
    }
}

fn failed_probe(e: reqwest::Error, url: &Url) -> EndpointCheck {
    if e.is_connect() {
        EndpointCheck::NotRunning { message: not_running(url) }
    } else if e.is_timeout() {
        EndpointCheck::Unexpected { message: format!("The endpoint didn't answer within {}s", PROBE_TIMEOUT.as_secs()) }
    } else {
        EndpointCheck::Unexpected { message: e.without_url().to_string() }
    }
}

#[cfg(test)]
mod tests {
    use super::super::client::client;
    use super::super::test_server::{closed_endpoint, http, serve_once};
    use super::*;

    #[tokio::test]
    async fn reports_a_stopped_endpoint() {
        let endpoint = closed_endpoint().await;
        let check = check_endpoint(&client().unwrap(), &endpoint).await;
        assert!(matches!(check, EndpointCheck::NotRunning { ref message } if message.contains("lambda-test-tool")));
    }

    #[tokio::test]
    async fn recognises_the_test_tool_by_its_health_check() {
        let (endpoint, server) = serve_once(http("200 OK", "", "health")).await;
        assert_eq!(check_endpoint(&client().unwrap(), &endpoint).await, EndpointCheck::Ready);
        let request = server.await.unwrap();
        assert!(request.starts_with("GET /lambda-runtime-api/healthcheck "), "never queues an invocation: {request}");

        let (endpoint, _server) = serve_once(http("200 OK", "", "<html>")).await;
        let check = check_endpoint(&client().unwrap(), &endpoint).await;
        assert!(matches!(check, EndpointCheck::Unexpected { ref message } if message.contains("lambda-test-tool")));
    }
}
