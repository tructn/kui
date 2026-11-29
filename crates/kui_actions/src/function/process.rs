//! Runs a function's launch plan and keeps its output for the console.

use std::collections::VecDeque;
use std::ffi::OsString;
use std::io::Read;
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use std::time::Duration;

use super::launch::{LaunchPlan, Step};
use super::lines::LineSplitter;
use crate::model::{FunctionOutput, FunctionState, OutputLine, Stream};
use crate::{Error, Result};

/// The console keeps this many of the newest lines, and at most `MAX_BYTES` of text. The whole console crosses
/// IPC on every refresh, so the byte budget bounds that payload when lines are long.
pub const MAX_LINES: usize = 10_000;
const MAX_BYTES: usize = 4 * 1024 * 1024;
const POLL: Duration = Duration::from_millis(100);
/// How long to wait for the last output after a process exits. A process it
/// started may hold the pipe open well after, so the wait is bounded.
const DRAIN: Duration = Duration::from_secs(2);

pub struct FunctionRun {
    shared: Arc<Shared>,
}

struct Shared {
    output: Mutex<Output>,
    child: Mutex<Option<Child>>,
    stop: AtomicBool,
}

struct Output {
    lines: VecDeque<OutputLine>,
    bytes: usize,
    next_seq: u64,
    state: FunctionState,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

impl Shared {
    fn push(&self, stream: Stream, text: String) {
        let mut output = lock(&self.output);
        let seq = output.next_seq;
        output.next_seq += 1;
        output.bytes += text.len();
        output.lines.push_back(OutputLine { seq, stream, text });
        while output.lines.len() > MAX_LINES || (output.bytes > MAX_BYTES && output.lines.len() > 1) {
            if let Some(old) = output.lines.pop_front() {
                output.bytes -= old.text.len();
            }
        }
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
            output: Mutex::new(Output { lines: VecDeque::new(), bytes: 0, next_seq: 0, state: FunctionState::Running }),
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

    /// Ends the running step and every process it started. False when nothing runs.
    pub fn stop(&self) -> bool {
        {
            let mut output = lock(&self.shared.output);
            if output.state != FunctionState::Running {
                return false;
            }
            output.state = FunctionState::Stopping;
        }
        self.shared.stop.store(true, Ordering::SeqCst);
        if let Some(child) = lock(&self.shared.child).as_mut() {
            kill_tree(child);
        }
        true
    }

    pub fn is_active(&self) -> bool {
        lock(&self.shared.output).state.is_active()
    }

    pub fn output(&self) -> FunctionOutput {
        let output = lock(&self.shared.output);
        FunctionOutput { state: output.state.clone(), lines: output.lines.iter().cloned().collect() }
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
        && let Some(child) = lock(&shared.child).as_mut()
    {
        kill_tree(child);
    }
    let status = loop {
        {
            let mut guard = lock(&shared.child);
            let Some(child) = guard.as_mut() else { return Err("The function's process went missing".into()) };
            match child.try_wait() {
                Ok(Some(status)) => {
                    *guard = None;
                    break status;
                }
                Ok(None) => {}
                Err(e) => return Err(format!("Couldn't follow the function's process: {e}")),
            }
        }
        thread::sleep(POLL);
    };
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

fn kill_tree(child: &mut Child) {
    let pid = child.id().to_string();
    let mut tree = if cfg!(windows) {
        let mut c = Command::new("taskkill");
        c.args(["/PID", &pid, "/T", "/F"]);
        c
    } else {
        // The group id is the child's pid, from `process_group(0)`.
        let mut c = Command::new("pkill");
        c.args(["-TERM", "-g", &pid]);
        c
    };
    isolate(&mut tree);
    let _ = tree.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status();
    let _ = child.kill();
}

#[cfg(all(test, unix))]
mod tests {
    use std::time::Instant;

    use super::*;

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
    fn long_lines_are_evicted_by_the_byte_budget() {
        let run = run(vec![sh("true")]);
        wait_until(&run, |o| !o.state.is_active());
        let line = "x".repeat(super::super::lines::MAX_LINE_BYTES);
        for _ in 0..(MAX_BYTES / line.len() + 50) {
            run.shared.push(Stream::Stdout, line.clone());
        }
        let output = run.output();
        let bytes: usize = output.lines.iter().map(|l| l.text.len()).sum();
        assert!(bytes <= MAX_BYTES, "console holds {bytes} bytes");
        assert!(output.lines.len() < MAX_LINES);
    }

    #[test]
    fn keeps_only_the_newest_lines() {
        let run = run(vec![sh(&format!("seq 1 {}", MAX_LINES + 500))]);
        let output = wait_until(&run, |o| !o.state.is_active());
        assert_eq!(output.lines.len(), MAX_LINES);
        assert_eq!(output.lines.last().map(|l| l.text.as_str()), Some("Exited with code 0"));
    }
}
