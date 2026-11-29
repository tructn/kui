use reqwest::Url;

use crate::model::LambdaTarget;
use crate::{Error, Result};

/// Lambda's own maximum run time. A message sent on its own gets all of it, so
/// someone stepping through the handler isn't cut off.
pub const MAX_TIMEOUT_SECS: u32 = 15 * 60;
pub const MAX_CONCURRENCY: u8 = 8;
/// Lambda's limit for a function name.
pub const MAX_FUNCTION_NAME: usize = 140;

pub fn target(target: &LambdaTarget) -> Result<()> {
    endpoint(&target.endpoint)?;
    function_name(&target.function_name)?;
    if !(1..=MAX_TIMEOUT_SECS).contains(&target.timeout_secs) {
        return Err(Error::msg(format!("The timeout must be 1 to {MAX_TIMEOUT_SECS} seconds")));
    }
    if !(1..=MAX_CONCURRENCY).contains(&target.concurrency) {
        return Err(Error::msg(format!("Concurrency must be 1 to {MAX_CONCURRENCY}")));
    }
    Ok(())
}

/// An `http(s)` URL with a host and nothing after it but an optional `/`.
pub fn endpoint(endpoint: &str) -> Result<Url> {
    let invalid = || Error::msg("The endpoint must look like http://127.0.0.1:3001");
    let url = Url::parse(endpoint.trim()).map_err(|_| invalid())?;
    let bare = url.path() == "/" && url.query().is_none() && url.fragment().is_none();
    let credentials = !url.username().is_empty() || url.password().is_some();
    if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none() || !bare || credentials {
        return Err(invalid());
    }
    Ok(url)
}

/// What SAM accepts in a function identifier (a logical ID or a Lambda name),
/// which is also safe in the Test Tool's URL path.
pub fn is_function_name_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ':')
}

pub fn function_name(name: &str) -> Result<()> {
    if name.is_empty() || name.len() > MAX_FUNCTION_NAME || !name.chars().all(is_function_name_char) {
        return Err(Error::msg("Choose a function (letters, digits, '-', '_', '.' or ':')"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::LambdaRuntime;

    fn sample() -> LambdaTarget {
        LambdaTarget {
            runtime: LambdaRuntime::Sam,
            endpoint: "http://127.0.0.1:3001".into(),
            function_name: "OrderProcessor".into(),
            timeout_secs: 30,
            concurrency: 1,
        }
    }

    #[test]
    fn endpoints_are_bare_http_urls() {
        for ok in ["http://127.0.0.1:3001", "http://localhost:3001/", "https://sam.local"] {
            assert!(endpoint(ok).is_ok(), "{ok}");
        }
        for bad in ["127.0.0.1:3001", "file:///etc/passwd", "http://127.0.0.1:3001/x", "http://u:p@host", "ftp://h"] {
            assert!(endpoint(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn function_names_cannot_escape_the_url_path() {
        assert!(function_name("Order-Processor_1").is_ok());
        assert!(function_name("arn:aws:lambda:local:fn").is_ok());
        for bad in ["", "../admin", "a/b", "a?b=1", "a b", &"x".repeat(MAX_FUNCTION_NAME + 1)] {
            assert!(function_name(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn limits_timeout_and_concurrency() {
        assert!(target(&sample()).is_ok());
        for change in [
            (|t: &mut LambdaTarget| t.timeout_secs = 0) as fn(&mut LambdaTarget),
            |t| t.timeout_secs = MAX_TIMEOUT_SECS + 1,
            |t| t.concurrency = 0,
            |t| t.concurrency = MAX_CONCURRENCY + 1,
        ] {
            let mut t = sample();
            change(&mut t);
            assert!(target(&t).is_err());
        }
    }

    #[test]
    fn older_saved_targets_still_load() {
        // Saved before runtimes existed, with the payload, project and debug settings since removed.
        let saved = r#"{"endpoint":"http://127.0.0.1:3001","functionName":"Fn","projectDir":"/p","payload":"raw","timeoutSecs":30,"concurrency":1,"debug":true}"#;
        let target: LambdaTarget = serde_json::from_str(saved).unwrap();
        assert_eq!((target.runtime, target.timeout_secs), (LambdaRuntime::Sam, 30));
    }
}
