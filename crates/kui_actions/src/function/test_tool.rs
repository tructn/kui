//! Starts the Lambda Test Tool for a .NET function whose Action's endpoint has
//! nothing answering yet, as `dotnet lambda-test-tool start --lambda-emulator-port <port>`
//! would. It runs the global tool's own launcher rather than `dotnet`, since an
//! app opened from the Dock or Start menu doesn't get the shell's `PATH`.
//!
//! The Test Tool is left running when KUI closes: the IDE debugging the
//! function still talks to it. Its output is discarded rather than piped for
//! the same reason: a pipe would break, and stop it, when KUI quits. KUI
//! records the process id of the one it starts, so it can stop it later, even
//! after a restart; one started elsewhere isn't KUI's to stop.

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
/// How long a stopped Test Tool gets to let go of its port.
const STOP_TIMEOUT: Duration = Duration::from_secs(5);

/// Serializes starts, so two folders linked at once don't both see a free port and start two.
static STARTING: Mutex<()> = Mutex::const_new(());

/// Starts it, recording its process id under `state_dir` for `stop_test_tool`.
pub async fn start_test_tool(endpoint: &str, host: &Host, state_dir: &Path) -> Result<TestToolStart> {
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
    write_pid(state_dir, port, child.id());
    let ready = wait_until_ready(&client, &url, &mut child).await;
    // Reaps it whenever it ends, so it doesn't linger as a zombie while KUI runs.
    std::thread::spawn(move || child.wait());
    ready.map(|()| TestToolStart::Started)
}

fn launcher(host: &Host) -> Option<PathBuf> {
    let name = if host.windows { "dotnet-lambda-test-tool.exe" } else { "dotnet-lambda-test-tool" };
    host.home.as_deref().map(|home| home.join(".dotnet/tools").join(name)).filter(|path| path.is_file())
}

/// Stops the Test Tool answering at `endpoint`, whether KUI started it or not: it is what the user asked to stop,
/// and only a local port that answers as a Test Tool is touched.
pub async fn stop_test_tool(endpoint: &str, state_dir: &Path) -> Result<()> {
    let (_, port) = local_address(endpoint)?;
    let url = crate::lambda::validate::endpoint(endpoint)?;
    let client = client()?;
    let pid_file = pid_path(state_dir, port);
    if check_endpoint(&client, &url).await != EndpointCheck::Ready {
        let _ = std::fs::remove_file(&pid_file);
        return Ok(());
    }
    // The recorded id outlives a reboot, so it only counts while the port still answers.
    let started_by_kui = read_pid(&pid_file);
    let listeners = listening_pids(port);
    if started_by_kui.is_none() && listeners.is_empty() {
        return Err(Error::msg(format!(
            "Couldn't find the process on port {port}. Stop the Lambda Test Tool where it runs"
        )));
    }
    let mut failure = None;
    for pid in started_by_kui.into_iter().chain(listeners) {
        if let Err(e) = kill_tree(pid) {
            failure = Some(e);
        }
    }
    let _ = std::fs::remove_file(&pid_file);
    let deadline = tokio::time::Instant::now() + STOP_TIMEOUT;
    while check_endpoint(&client, &url).await == EndpointCheck::Ready {
        if tokio::time::Instant::now() >= deadline {
            return Err(
                failure.unwrap_or_else(|| Error::msg("The Lambda Test Tool didn't stop. Stop it where it runs"))
            );
        }
        tokio::time::sleep(POLL).await;
    }
    Ok(())
}

fn read_pid(path: &Path) -> Option<u32> {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|text| text.trim().parse::<u32>().ok())
        // 0 and 1 would address every process or init, never a Test Tool.
        .filter(|pid| *pid > 1)
}

/// The processes listening on `port`, as the system's own tools report them.
fn listening_pids(port: u16) -> Vec<u32> {
    #[cfg(unix)]
    let output = Command::new("lsof").args(["-nP", &format!("-iTCP:{port}"), "-sTCP:LISTEN", "-t"]).output();
    #[cfg(windows)]
    let output = {
        use std::os::windows::process::CommandExt;
        Command::new("netstat").args(["-ano", "-p", "TCP"]).creation_flags(0x0800_0000).output()
    };
    let Ok(output) = output else { return Vec::new() };
    let text = String::from_utf8_lossy(&output.stdout);
    #[cfg(unix)]
    return parse_lsof(&text);
    #[cfg(windows)]
    return parse_netstat(&text, port);
}

#[cfg_attr(windows, allow(dead_code))]
fn parse_lsof(text: &str) -> Vec<u32> {
    let mut pids: Vec<u32> = text.lines().filter_map(|line| line.trim().parse().ok()).filter(|pid| *pid > 1).collect();
    pids.dedup();
    pids
}

#[cfg_attr(unix, allow(dead_code))]
fn parse_netstat(text: &str, port: u16) -> Vec<u32> {
    let suffix = format!(":{port}");
    let mut pids: Vec<u32> = text
        .lines()
        .filter_map(|line| {
            let columns: Vec<&str> = line.split_whitespace().collect();
            let [_, local, _, state, pid] = columns[..] else { return None };
            (state == "LISTENING" && local.ends_with(&suffix)).then(|| pid.parse().ok()).flatten()
        })
        .filter(|pid| *pid > 1)
        .collect();
    pids.dedup();
    pids
}

fn kill_tree(pid: u32) -> Result<()> {
    #[cfg(unix)]
    let mut command = {
        // The one KUI started leads its own process group (see `spawn`), which also holds the `dotnet` it runs;
        // for any other process the group id matches nothing, so the plain id is signalled as well.
        let mut command = Command::new("kill");
        command.args(["-TERM", &pid.to_string(), &format!("-{pid}")]);
        command
    };
    #[cfg(windows)]
    let mut command = {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let mut command = Command::new("taskkill");
        command.args(["/PID", &pid.to_string(), "/T", "/F"]).creation_flags(CREATE_NO_WINDOW);
        command
    };
    let status = command
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|e| Error::msg(format!("Couldn't stop the Lambda Test Tool: {e}")))?;
    if status.success() { Ok(()) } else { Err(Error::msg("Couldn't stop the Lambda Test Tool. Stop it where it runs")) }
}

fn pid_path(state_dir: &Path, port: u16) -> PathBuf {
    state_dir.join(format!("lambda-test-tool-{port}.pid"))
}

/// Without it the Test Tool still runs, but Stop can't find it; so a failed write isn't worth failing the start.
fn write_pid(state_dir: &Path, port: u16, pid: u32) {
    if std::fs::create_dir_all(state_dir).is_ok() {
        let _ = std::fs::write(pid_path(state_dir, port), pid.to_string());
    }
}

fn spawn(launcher: &Path, port: u16) -> Result<Child> {
    let mut command = Command::new(launcher);
    command
        .args(["start", "--lambda-emulator-port", &port.to_string(), "--no-launch-window"])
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
        let state = TestDir::new();
        let started =
            start_test_tool(endpoint.as_str(), &Host { windows: false, home: None }, state.path()).await.unwrap();
        assert_eq!(started, TestToolStart::AlreadyRunning);
    }

    #[tokio::test]
    async fn wont_start_where_something_else_answers() {
        let (endpoint, _server) = serve_once(http("200 OK", "", "<html>")).await;
        let state = TestDir::new();
        assert!(start_test_tool(endpoint.as_str(), &Host { windows: false, home: None }, state.path()).await.is_err());
    }

    #[tokio::test]
    async fn says_how_to_install_it() {
        let endpoint = closed_endpoint().await;
        let home = TestDir::new();
        let error = start_test_tool(endpoint.as_str(), &host(home.path()), home.path()).await.unwrap_err();
        assert!(error.to_string().contains("dotnet tool install"), "{error}");
    }

    #[tokio::test]
    async fn only_starts_one_on_this_machine() {
        let state = TestDir::new();
        let error = start_test_tool("http://example.com:5050", &Host { windows: false, home: None }, state.path())
            .await
            .unwrap_err();
        assert!(error.to_string().contains("localhost"), "{error}");
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn reports_a_test_tool_that_exits_at_once() {
        use std::os::unix::fs::PermissionsExt;

        let endpoint = closed_endpoint().await;
        let home = TestDir::new();
        home.write(
            ".dotnet/tools/dotnet-lambda-test-tool",
            "#!/bin/sh\necho listening\necho port in use >&2\nexit 3\n",
        );
        let launcher = home.path().join(".dotnet/tools/dotnet-lambda-test-tool");
        std::fs::set_permissions(&launcher, std::fs::Permissions::from_mode(0o755)).unwrap();
        let error = start_test_tool(endpoint.as_str(), &host(home.path()), home.path()).await.unwrap_err();
        assert!(error.to_string().contains("stopped as it started"), "{error}");
    }

    #[test]
    fn reads_listener_ids_and_skips_the_ones_no_test_tool_has() {
        assert_eq!(parse_lsof("123\n123\n0\n1\nnope\n456\n"), vec![123, 456]);
        let netstat = "  TCP    0.0.0.0:5050    0.0.0.0:0    LISTENING    777\n  TCP    10.0.0.1:50500    1.1.1.1:443    ESTABLISHED    888\n  TCP    [::]:5050    [::]:0    LISTENING    777\n  TCP    0.0.0.0:15050    0.0.0.0:0    LISTENING    999\n";
        assert_eq!(parse_netstat(netstat, 5050), vec![777]);
    }

    #[test]
    fn ignores_a_recorded_process_id_that_cannot_be_a_test_tool() {
        let state = TestDir::new();
        for pid in ["0", "1", "-5", "not a number"] {
            state.write("lambda-test-tool-5050.pid", pid);
            assert_eq!(read_pid(&state.path().join("lambda-test-tool-5050.pid")), None, "{pid}");
        }
    }

    #[tokio::test]
    async fn forgets_the_process_id_of_a_test_tool_that_is_already_gone() {
        let endpoint = closed_endpoint().await;
        let (_, port) = local_address(endpoint.as_str()).unwrap();
        let state = TestDir::new();
        write_pid(state.path(), port, 4_000_000);
        stop_test_tool(endpoint.as_str(), state.path()).await.unwrap();
        assert!(!pid_path(state.path(), port).exists());
    }

    #[tokio::test]
    async fn stops_only_on_this_machine() {
        let state = TestDir::new();
        assert!(stop_test_tool("http://example.com:5050", state.path()).await.is_err());
    }
}
