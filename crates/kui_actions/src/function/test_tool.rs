//! Starts the Lambda Test Tool for a .NET function whose Action's endpoint has
//! nothing answering yet, as `dotnet lambda-test-tool start --lambda-emulator-port <port>`
//! would. It runs the global tool's own launcher rather than `dotnet`, since an
//! app opened from the Dock or Start menu doesn't get the shell's `PATH`.
//!
//! The Test Tool is left running when KUI closes: the IDE debugging the
//! function still talks to it, and it's the user's to stop.

use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::Duration;

use tokio::sync::Mutex;

use super::dotnet::INSTALL_TEST_TOOL;
use super::host::Host;
use super::launch::local_address;
use crate::lambda::{check_endpoint, client};
use crate::model::{EndpointCheck, TestToolStart};
use crate::{Error, Result};

/// Its first start after an install or a .NET update can take a while.
const READY_TIMEOUT: Duration = Duration::from_secs(30);
const POLL: Duration = Duration::from_millis(300);

/// Serializes starts, so two folders linked at once don't both see a free port and start two.
static STARTING: Mutex<()> = Mutex::const_new(());

pub async fn start_test_tool(endpoint: &str, host: &Host) -> Result<TestToolStart> {
    let (_, port) = local_address(endpoint)?;
    let url = crate::lambda::validate::endpoint(endpoint)?;
    let client = client()?;
    let _starting = STARTING.lock().await;
    match check_endpoint(&client, &url).await {
        EndpointCheck::Ready => return Ok(TestToolStart::AlreadyRunning),
        EndpointCheck::Unexpected { message } => return Err(Error::msg(message)),
        EndpointCheck::NotRunning { .. } => {}
    }
    let launcher = launcher(host).ok_or_else(|| Error::msg(INSTALL_TEST_TOOL))?;
    let mut child = spawn(&launcher, port)?;
    let ready = wait_until_ready(&client, &url, &mut child).await;
    // Reaps it whenever it ends, so it doesn't linger as a zombie while KUI runs.
    std::thread::spawn(move || child.wait());
    ready.map(|()| TestToolStart::Started)
}

fn launcher(host: &Host) -> Option<PathBuf> {
    let name = if host.windows { "dotnet-lambda-test-tool.exe" } else { "dotnet-lambda-test-tool" };
    host.home.as_deref().map(|home| home.join(".dotnet/tools").join(name)).filter(|path| path.is_file())
}

fn spawn(launcher: &Path, port: u16) -> Result<Child> {
    let mut command = Command::new(launcher);
    command
        .args(["start", "--lambda-emulator-port", &port.to_string()])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        // Its own process group, so stopping `tauri dev` with Ctrl+C doesn't stop it too.
        command.process_group(0);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command.spawn().map_err(|e| Error::msg(format!("Couldn't start the Lambda Test Tool: {e}")))
}

async fn wait_until_ready(client: &reqwest::Client, url: &reqwest::Url, child: &mut Child) -> Result<()> {
    let deadline = tokio::time::Instant::now() + READY_TIMEOUT;
    loop {
        if let Ok(Some(status)) = child.try_wait() {
            return Err(Error::msg(format!(
                "The Lambda Test Tool stopped as it started ({status}). Run `dotnet lambda-test-tool start` in a terminal to see why"
            )));
        }
        if check_endpoint(client, url).await == EndpointCheck::Ready {
            return Ok(());
        }
        if tokio::time::Instant::now() >= deadline {
            return Err(Error::msg(format!(
                "The Lambda Test Tool started but didn't answer within {}s",
                READY_TIMEOUT.as_secs()
            )));
        }
        tokio::time::sleep(POLL).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lambda::test_server::{closed_endpoint, http, serve_once};
    use crate::test_dir::TestDir;

    fn host(home: &Path) -> Host {
        Host { windows: cfg!(windows), home: Some(home.into()) }
    }

    #[tokio::test]
    async fn leaves_a_running_test_tool_alone() {
        let (endpoint, _server) = serve_once(http("200 OK", "", "health")).await;
        let started = start_test_tool(endpoint.as_str(), &Host { windows: false, home: None }).await.unwrap();
        assert_eq!(started, TestToolStart::AlreadyRunning);
    }

    #[tokio::test]
    async fn wont_start_where_something_else_answers() {
        let (endpoint, _server) = serve_once(http("200 OK", "", "<html>")).await;
        assert!(start_test_tool(endpoint.as_str(), &Host { windows: false, home: None }).await.is_err());
    }

    #[tokio::test]
    async fn says_how_to_install_it() {
        let endpoint = closed_endpoint().await;
        let home = TestDir::new();
        let error = start_test_tool(endpoint.as_str(), &host(home.path())).await.unwrap_err();
        assert!(error.to_string().contains("dotnet tool install"), "{error}");
    }

    #[tokio::test]
    async fn only_starts_one_on_this_machine() {
        let error = start_test_tool("http://example.com:5050", &Host { windows: false, home: None }).await.unwrap_err();
        assert!(error.to_string().contains("localhost"), "{error}");
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn reports_a_test_tool_that_exits_at_once() {
        use std::os::unix::fs::PermissionsExt;

        let endpoint = closed_endpoint().await;
        let home = TestDir::new();
        home.write(".dotnet/tools/dotnet-lambda-test-tool", "#!/bin/sh\nexit 3\n");
        let launcher = home.path().join(".dotnet/tools/dotnet-lambda-test-tool");
        std::fs::set_permissions(&launcher, std::fs::Permissions::from_mode(0o755)).unwrap();
        let error = start_test_tool(endpoint.as_str(), &host(home.path())).await.unwrap_err();
        assert!(error.to_string().contains("stopped as it started"), "{error}");
    }
}
