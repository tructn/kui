//! Runs a function's launch plan and keeps its output for the console.

use std::ffi::OsString;
use std::io::Read;
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use kui_kafka::lock;

use super::console::Console;
use super::journal;
use super::launch::{LaunchPlan, Step};
use super::lines::LineSplitter;
use crate::model::{FunctionOutput, FunctionState, Stream};
use crate::{Error, Result};

const POLL: Duration = Duration::from_millis(100);
/// How long to wait for the last output after a process exits. A process it
/// started may hold the pipe open well after, so the wait is bounded.
const DRAIN: Duration = Duration::from_secs(2);
/// How long a stopped function may take to shut down before its whole group is killed.
const GRACE: Duration = Duration::from_secs(3);

pub struct FunctionRun {
    shared: Arc<Shared>,
}

struct Shared {
    output: Mutex<Output>,
    child: Mutex<Option<Child>>,
    stop: AtomicBool,
}

struct Output {
    console: Console,
    state: FunctionState,
}

impl Shared {
    fn push(&self, stream: Stream, text: String) {
        lock(&self.output).console.push(stream, text);
    }

    fn finish(&self, state: FunctionState, message: String) {
        self.push(Stream::Kui, message);
        lock(&self.output).state = state;
    }
}

impl FunctionRun {
    /// Starts the plan in the background. `path` replaces the inherited `PATH`.
    pub fn start(plan: LaunchPlan, path: Option<OsString>) -> Result<Self> {
        let shared = Arc::new(Shared {
            output: Mutex::new(Output { console: Console::default(), state: FunctionState::Running }),
            child: Mutex::new(None),
            stop: AtomicBool::new(false),
        });
        let background = shared.clone();
        thread::Builder::new()
            .name("kui-function".into())
            .spawn(move || supervise(&background, &plan, path.as_ref()))
            .map_err(Error::from)?;
        Ok(Self { shared })
    }

    /// Asks the running step and every process it started to end, and kills what
    /// is still alive after `GRACE`. False when nothing runs.
    pub fn stop(&self) -> bool {
        {
            let mut output = lock(&self.shared.output);
            if output.state != FunctionState::Running {
                return false;
            }
            output.state = FunctionState::Stopping;
        }
        self.shared.stop.store(true, Ordering::SeqCst);
        if let Some(child) = lock(&self.shared.child).as_ref() {
            kill_group(child.id(), false);
        }
        true
    }

    /// Kills the running step's whole group now, for when KUI itself is ending and
    /// no supervisor will be left to escalate.
    pub fn kill(&self) {
        self.shared.stop.store(true, Ordering::SeqCst);
        if let Some(child) = lock(&self.shared.child).as_ref() {
            kill_group(child.id(), true);
        }
    }

    pub fn is_active(&self) -> bool {
        lock(&self.shared.output).state.is_active()
    }

    pub fn output(&self) -> FunctionOutput {
        let output = lock(&self.shared.output);
        FunctionOutput { state: output.state.clone(), lines: output.console.lines() }
    }
}

fn supervise(shared: &Arc<Shared>, plan: &LaunchPlan, path: Option<&OsString>) {
    for (i, step) in plan.steps.iter().enumerate() {
        if shared.stop.load(Ordering::SeqCst) {
            break;
        }
        shared.push(Stream::Kui, format!("$ {}", step.display()));
        let status = match run_step(shared, step, &plan.env, path) {
            Ok(status) => status,
            Err(message) => return shared.finish(FunctionState::Failed { message: message.clone() }, message),
        };
        if shared.stop.load(Ordering::SeqCst) {
            break;
        }
        if !status.success() || i + 1 == plan.steps.len() {
            let code = status.code();
            let message = code.map_or_else(|| "Exited".to_string(), |c| format!("Exited with code {c}"));
            return shared.finish(FunctionState::Exited { code }, message);
        }
    }
    shared.finish(FunctionState::Stopped, "Stopped".into());
}

fn run_step(
    shared: &Arc<Shared>,
    step: &Step,
    env: &[(String, String)],
    path: Option<&OsString>,
) -> std::result::Result<ExitStatus, String> {
    let mut command = Command::new(&step.program);
    command
        .args(&step.args)
        .current_dir(&step.cwd)
        .envs(env.iter().map(|(k, v)| (k, v)))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if let Some(path) = path {
        command.env("PATH", path);
    }
    isolate(&mut command);
    let mut child = command.spawn().map_err(|e| spawn_error(step, &e))?;
    let group = child.id();
    journal::record(group, &step.program);

    let (done, drained) = mpsc::channel();
    let mut readers = 0;
    if let Some(out) = child.stdout.take() {
        readers += usize::from(read_into(shared.clone(), Stream::Stdout, out, done.clone()));
    }
    if let Some(err) = child.stderr.take() {
        readers += usize::from(read_into(shared.clone(), Stream::Stderr, err, done));
    }

    *lock(&shared.child) = Some(child);
    // Stop may have run between spawn and here, when there was no child to end.
    if shared.stop.load(Ordering::SeqCst)
        && let Some(child) = lock(&shared.child).as_ref()
    {
        kill_group(child.id(), false);
    }
    let mut stop_seen: Option<Instant> = None;
    let mut forced = false;
    let waited = loop {
        {
            let mut guard = lock(&shared.child);
            let Some(child) = guard.as_mut() else { break Err("The function's process went missing".to_string()) };
            match child.try_wait() {
                Ok(Some(status)) => {
                    *guard = None;
                    break Ok(status);
                }
                Ok(None) => {}
                Err(e) => break Err(format!("Couldn't follow the function's process: {e}")),
            }
        }
        if shared.stop.load(Ordering::SeqCst) {
            let since = *stop_seen.get_or_insert_with(Instant::now);
            if !forced && since.elapsed() >= GRACE {
                kill_group(group, true);
                forced = true;
            }
        }
        thread::sleep(POLL);
    };
    // Whatever the step started outlives it otherwise, still polling the Test Tool and holding memory.
    kill_group(group, true);
    journal::forget(group);
    let status = waited?;
    for _ in 0..readers {
        if drained.recv_timeout(DRAIN).is_err() {
            break;
        }
    }
    Ok(status)
}

/// False when the reader thread couldn't start; the output is then lost, not the run.
fn read_into(shared: Arc<Shared>, stream: Stream, mut source: impl Read + Send + 'static, done: Sender<()>) -> bool {
    thread::Builder::new()
        .name("kui-function-output".into())
        .spawn(move || {
            let mut splitter = LineSplitter::default();
            let mut buf = [0u8; 8192];
            loop {
                match source.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => splitter.push(&buf[..n], |line| shared.push(stream, line)),
                }
            }
            splitter.finish(|line| shared.push(stream, line));
            let _ = done.send(());
        })
        .is_ok()
}

fn spawn_error(step: &Step, e: &std::io::Error) -> String {
    let program = step.program.as_str();
    if e.kind() != std::io::ErrorKind::NotFound {
        return format!("Couldn't start {program}: {e}");
    }
    if !step.cwd.is_dir() {
        return format!(
            "The folder {} doesn't exist. Build the function first, or choose its folder again",
            step.cwd.display()
        );
    }
    let install = match program {
        "dotnet" => "the .NET SDK",
        "node" => "Node.js",
        "python" | "python3" => "Python 3",
        "go" => "Go",
        "cargo" => "Rust (rustup.rs)",
        other => other,
    };
    format!("Couldn't find {program}. Install {install}, or add it to your PATH")
}

/// A process group of its own (Unix) lets Stop end the processes the step
/// starts too, such as the app `dotnet run` builds and runs.
#[cfg(unix)]
fn isolate(command: &mut Command) {
    use std::os::unix::process::CommandExt;
    command.process_group(0);
}

#[cfg(windows)]
fn isolate(command: &mut Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    command.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(any(unix, windows)))]
fn isolate(_: &mut Command) {}

/// Ends the step's process and everything it started. `force` kills outright;
/// otherwise the processes get to shut down.
pub(super) fn kill_group(group: u32, force: bool) {
    let group = group.to_string();
    let mut tree = if cfg!(windows) {
        let mut c = Command::new("taskkill");
        c.args(["/PID", &group, "/T", "/F"]);
        c
    } else {
        // The group id is the leader's pid, from `process_group(0)`.
        let mut c = Command::new("pkill");
        c.args([if force { "-KILL" } else { "-TERM" }, "-g", &group]);
        c
    };
    isolate(&mut tree);
    let _ = tree.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status();
}

/// Processes whose command line matches `pattern` (a regex) that KUI didn't start,
/// such as a function an earlier KUI left behind.
#[cfg(unix)]
pub(super) fn unmanaged_matching(pattern: &str) -> Vec<u32> {
    let Ok(found) = Command::new("pgrep").args(["-f", "--", pattern]).stdin(Stdio::null()).output() else {
        return Vec::new();
    };
    String::from_utf8_lossy(&found.stdout)
        .lines()
        .filter_map(|line| line.trim().parse::<u32>().ok())
        .filter(|pid| *pid != std::process::id() && !journal::owns(*pid))
        .collect()
}

#[cfg(not(unix))]
pub(super) fn unmanaged_matching(_: &str) -> Vec<u32> {
    Vec::new()
}

pub(super) struct ProcessEntry {
    pub pid: u32,
    pub elapsed: String,
    pub command: String,
}

/// Every process of this user with its full command line. Empty where `ps` isn't available.
#[cfg(unix)]
pub(super) fn process_table() -> Vec<ProcessEntry> {
    let Ok(listing) =
        Command::new("ps").args(["-ww", "-x", "-o", "pid=,etime=,command="]).stdin(Stdio::null()).output()
    else {
        return Vec::new();
    };
    String::from_utf8_lossy(&listing.stdout)
        .lines()
        .filter_map(|line| {
            let mut parts = line.split_whitespace();
            let pid = parts.next()?.parse().ok()?;
            let elapsed = parts.next()?.to_string();
            let command = line.trim_start().splitn(3, char::is_whitespace).nth(2)?.trim_start().to_string();
            Some(ProcessEntry { pid, elapsed, command })
        })
        .collect()
}

#[cfg(not(unix))]
pub(super) fn process_table() -> Vec<ProcessEntry> {
    Vec::new()
}

/// Asks `pid` to end, and kills it if it is still there after `grace`.
#[cfg(unix)]
pub(super) fn end_process(pid: u32, grace: Duration) {
    let signal = |name: &str| {
        Command::new("kill")
            .args([name, &pid.to_string()])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|s| s.success())
    };
    if !signal("-TERM") {
        return;
    }
    let started = Instant::now();
    while started.elapsed() < grace {
        if !signal("-0") {
            return;
        }
        thread::sleep(POLL);
    }
    signal("-KILL");
}

#[cfg(not(unix))]
pub(super) fn end_process(_: u32, _: Duration) {}

/// `text` as a regex that matches only itself.
pub(super) fn regex_literal(text: &str) -> String {
    text.chars().fold(String::new(), |mut out, c| {
        if "\\.+*?()|[]{}^$".contains(c) {
            out.push('\\');
        }
        out.push(c);
        out
    })
}

#[cfg(all(test, unix))]
mod tests {
    use std::time::Instant;

    use super::*;
    use crate::function::console::MAX_LINES;

    fn sh(script: &str) -> Step {
        Step { program: "sh".into(), args: vec!["-c".into(), script.into()], cwd: std::env::temp_dir() }
    }

    fn run(steps: Vec<Step>) -> FunctionRun {
        let plan = LaunchPlan { steps, env: vec![("AWS_LAMBDA_RUNTIME_API".into(), "localhost:5050/Fn".into())] };
        FunctionRun::start(plan, None).unwrap()
    }

    fn wait_until(run: &FunctionRun, done: impl Fn(&FunctionOutput) -> bool) -> FunctionOutput {
        let started = Instant::now();
        loop {
            let output = run.output();
            if done(&output) {
                return output;
            }
            assert!(started.elapsed() < Duration::from_secs(10), "timed out in state {:?}", output.state);
            thread::sleep(Duration::from_millis(20));
        }
    }

    fn texts(output: &FunctionOutput, stream: Stream) -> Vec<&str> {
        output.lines.iter().filter(|l| l.stream == stream).map(|l| l.text.as_str()).collect()
    }

    #[test]
    fn runs_steps_in_order_with_the_runtime_api_set() {
        let run = run(vec![sh("echo built"), sh("echo $AWS_LAMBDA_RUNTIME_API; echo oops >&2")]);
        let output = wait_until(&run, |o| !o.state.is_active());
        assert_eq!(output.state, FunctionState::Exited { code: Some(0) });
        assert_eq!(texts(&output, Stream::Stdout), ["built", "localhost:5050/Fn"]);
        assert_eq!(texts(&output, Stream::Stderr), ["oops"]);
        assert!(output.lines[0].text.starts_with("$ sh -c"));
    }

    #[test]
    fn a_failed_step_ends_the_run() {
        let run = run(vec![sh("exit 3"), sh("echo never")]);
        let output = wait_until(&run, |o| !o.state.is_active());
        assert_eq!(output.state, FunctionState::Exited { code: Some(3) });
        assert!(texts(&output, Stream::Stdout).is_empty());
    }

    #[test]
    fn stop_ends_the_process_and_what_it_started() {
        let run = run(vec![sh("sleep 30 & echo started; wait")]);
        wait_until(&run, |o| texts(o, Stream::Stdout) == ["started"]);
        let started = Instant::now();
        assert!(run.stop());
        let output = wait_until(&run, |o| !o.state.is_active());
        assert_eq!(output.state, FunctionState::Stopped);
        assert!(started.elapsed() < Duration::from_secs(5), "waited for the background sleep");
        assert!(!run.stop());
    }

    #[test]
    fn a_missing_program_fails_with_what_to_install() {
        let plan = LaunchPlan {
            steps: vec![Step { program: "cargo-not-here".into(), args: vec![], cwd: std::env::temp_dir() }],
            env: vec![],
        };
        let run = FunctionRun::start(plan, None).unwrap();
        let output = wait_until(&run, |o| !o.state.is_active());
        let FunctionState::Failed { message } = output.state else { panic!("expected the run to fail") };
        assert!(message.starts_with("Couldn't find cargo-not-here"), "{message}");
    }

    #[test]
    fn keeps_only_the_newest_lines() {
        let run = run(vec![sh(&format!("seq 1 {}", MAX_LINES + 500))]);
        let output = wait_until(&run, |o| !o.state.is_active());
        assert_eq!(output.lines.len(), MAX_LINES);
        assert_eq!(output.lines.last().map(|l| l.text.as_str()), Some("Exited with code 0"));
    }

    #[test]
    fn stop_kills_a_function_that_ignores_being_asked_to_end() {
        let run = run(vec![sh("trap '' TERM; echo ready; while true; do sleep 1; done")]);
        wait_until(&run, |o| texts(o, Stream::Stdout) == ["ready"]);
        let started = Instant::now();
        assert!(run.stop());
        let output = wait_until(&run, |o| !o.state.is_active());
        assert_eq!(output.state, FunctionState::Stopped);
        assert!(started.elapsed() >= GRACE, "killed before the function could shut down");
    }

    #[test]
    fn a_step_that_exits_takes_its_stragglers_with_it() {
        let pid_file = std::env::temp_dir().join(format!("kui-straggler-{}", std::process::id()));
        let script = format!("sleep 60 & echo $! > {}", pid_file.display());
        let run = run(vec![sh(&script)]);
        wait_until(&run, |o| !o.state.is_active());
        let pid = std::fs::read_to_string(&pid_file).unwrap().trim().to_string();
        std::fs::remove_file(&pid_file).unwrap();
        let alive = || Command::new("kill").args(["-0", &pid]).stderr(Stdio::null()).status().unwrap().success();
        let started = Instant::now();
        while alive() {
            assert!(started.elapsed() < Duration::from_secs(5), "the straggler kept running");
            thread::sleep(Duration::from_millis(20));
        }
    }

    #[test]
    fn kill_ends_the_group_at_once() {
        let run = run(vec![sh("trap '' TERM; echo ready; while true; do sleep 1; done")]);
        wait_until(&run, |o| texts(o, Stream::Stdout) == ["ready"]);
        let started = Instant::now();
        run.kill();
        wait_until(&run, |o| !o.state.is_active());
        assert!(started.elapsed() < GRACE, "waited for the grace period");
    }

    #[test]
    fn finds_a_process_it_didnt_start_by_its_command_line() {
        let mut stray = Command::new("sleep").arg("59.317").spawn().unwrap();
        let pattern = regex_literal("sleep 59.317");
        let found = unmanaged_matching(&pattern);
        stray.kill().unwrap();
        stray.wait().unwrap();
        assert_eq!(found, [stray.id()]);
        assert!(unmanaged_matching(&pattern).is_empty());
    }

    #[test]
    fn a_literal_regex_matches_only_the_text_itself() {
        assert_eq!(regex_literal("Order.Lambda+1"), "Order\\.Lambda\\+1");
    }
}
