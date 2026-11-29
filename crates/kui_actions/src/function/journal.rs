//! Remembers which process groups KUI started for functions, on disk, so a KUI
//! that was killed, crashed or restarted by `tauri dev` can end them on its next
//! start instead of leaving them polling the Test Tool and holding memory.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use kui_kafka::lock;

static JOURNAL: OnceLock<Journal> = OnceLock::new();

struct Journal {
    path: PathBuf,
    /// Process group id -> the program that led it, to tell it from an unrelated group that reused the id.
    groups: Mutex<BTreeMap<u32, String>>,
}

/// Ends the groups a previous KUI left behind, then keeps this one's in `path`.
/// Best effort: a journal that can't be read or written only loses the cleanup.
pub fn install(path: PathBuf) {
    let left: BTreeMap<u32, String> =
        std::fs::read(&path).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default();
    for (group, program) in &left {
        reap(*group, program);
    }
    let journal = Journal { path, groups: Mutex::new(BTreeMap::new()) };
    journal.save(&BTreeMap::new());
    let _ = JOURNAL.set(journal);
}

pub(super) fn record(group: u32, program: &str) {
    if let Some(journal) = JOURNAL.get() {
        let mut groups = lock(&journal.groups);
        groups.insert(group, program.to_string());
        journal.save(&groups);
    }
}

pub(super) fn forget(group: u32) {
    if let Some(journal) = JOURNAL.get() {
        let mut groups = lock(&journal.groups);
        if groups.remove(&group).is_some() {
            journal.save(&groups);
        }
    }
}

/// Whether KUI itself started the process group led by `pid`.
pub(super) fn owns(pid: u32) -> bool {
    JOURNAL.get().is_some_and(|journal| lock(&journal.groups).contains_key(&pid))
}

impl Journal {
    fn save(&self, groups: &BTreeMap<u32, String>) {
        if let Ok(bytes) = serde_json::to_vec(groups) {
            let _ = write_atomically(&self.path, &bytes);
        }
    }
}

fn write_atomically(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, bytes)?;
    std::fs::rename(tmp, path)
}

#[cfg(unix)]
fn reap(group: u32, program: &str) {
    use std::process::{Command, Stdio};
    let id = group.to_string();
    let alive = Command::new("pgrep")
        .args(["-g", &id, "-f", program])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success());
    if alive {
        super::process::kill_group(group, true);
    }
}

// Windows has no process group id to name later; its processes end with the job KUI starts them in.
#[cfg(not(unix))]
fn reap(_: u32, _: &str) {}

#[cfg(all(test, unix))]
mod tests {
    use std::process::{Command, Stdio};
    use std::thread;
    use std::time::Duration;

    use super::*;

    #[test]
    fn reaping_ends_a_group_a_dead_kui_left_but_not_one_that_reused_the_id() {
        use std::os::unix::process::CommandExt;
        let mut orphan = Command::new("sleep").arg("60").process_group(0).stdout(Stdio::null()).spawn().unwrap();
        let group = orphan.id();

        reap(group, "not-sleeping");
        assert!(orphan.try_wait().unwrap().is_none(), "ended a group led by another program");

        reap(group, "sleep");
        let mut ended = false;
        for _ in 0..50 {
            if orphan.try_wait().unwrap().is_some() {
                ended = true;
                break;
            }
            thread::sleep(Duration::from_millis(20));
        }
        assert!(ended, "the orphaned group kept running");
    }
}
