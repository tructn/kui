//! File access for files the user points KUI at: their size is bounded, and
//! writes never leave a half-written file behind.

use std::io::{Read, Write};
use std::path::Path;
use std::time::Duration;

use crate::{Error, Result};

/// Reads at most `limit` bytes, so a huge file picked by mistake is refused
/// without being loaded. Errors name the file, never its contents.
pub fn read_bounded(path: &Path, limit: u64) -> Result<String> {
    let mut text = String::new();
    std::fs::File::open(path)?
        .take(limit + 1)
        .read_to_string(&mut text)
        .map_err(|_| Error::msg(format!("{} isn't a text file", file_name(path))))?;
    if text.len() as u64 > limit {
        return Err(Error::msg(format!("{} is too large to read", file_name(path))));
    }
    Ok(text)
}

/// Writes through a temporary file and a rename, so readers see the old file
/// or the new one, never a partial write. When another program keeps the file
/// from being replaced, its contents are overwritten instead.
/// Errors name the file and suggest why: an IDE that has the project open can
/// hold the file locked on Windows.
pub fn write_atomic(path: &Path, text: &str) -> Result<()> {
    let mut temp = path.as_os_str().to_owned();
    temp.push(".kui-tmp");
    let temp = Path::new(&temp);
    replace_through(temp, path, text).map_err(|e| {
        let _ = std::fs::remove_file(temp);
        Error::msg(format!(
            "Couldn't write {}: {e}. Check the folder isn't read-only and no other program, such as an IDE, has the file locked, then try again",
            file_name(path)
        ))
    })
}

fn replace_through(temp: &Path, path: &Path, text: &str) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    // `create_new` won't open through a planted symlink; removing one deletes the link, not its target.
    let open = || std::fs::OpenOptions::new().write(true).create_new(true).open(temp);
    let mut out = match open() {
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
            std::fs::remove_file(temp)?;
            open()?
        }
        other => other?,
    };
    out.write_all(text.as_bytes())?;
    drop(out);
    match rename_when_free(temp, path) {
        Err(e) if is_locked(&e) => overwrite_in_place(temp, path, text).map_err(|_| e),
        other => other,
    }
}

/// Gaps between rename attempts. On Windows a virus scanner or an IDE's file
/// watcher opening either file blocks the rename for a moment.
const RENAME_RETRY_DELAYS: [Duration; 4] =
    [Duration::from_millis(50), Duration::from_millis(100), Duration::from_millis(250), Duration::from_millis(500)];

fn rename_when_free(temp: &Path, path: &Path) -> std::io::Result<()> {
    let mut delays = RENAME_RETRY_DELAYS.iter();
    loop {
        match std::fs::rename(temp, path) {
            Err(e) if is_locked(&e) => match delays.next() {
                Some(delay) => std::thread::sleep(*delay),
                None => return Err(e),
            },
            other => return other,
        }
    }
}

/// Visual Studio holds `launchSettings.json` open without delete sharing, so
/// replacing it never succeeds while the project is open, but writing into it
/// does. Truncates only after the open handle proved to be a regular file.
fn overwrite_in_place(temp: &Path, path: &Path, text: &str) -> std::io::Result<()> {
    let mut file = open_regular_file(path)?;
    file.set_len(0)?;
    file.write_all(text.as_bytes())?;
    file.sync_all()?;
    let _ = std::fs::remove_file(temp);
    Ok(())
}

/// Checked on the handle rather than the path, so swapping the file for a
/// link after the check can't redirect the write to another file.
#[cfg(windows)]
fn open_regular_file(path: &Path) -> std::io::Result<std::fs::File> {
    use std::os::windows::fs::OpenOptionsExt;
    // Opens a symlink or junction itself instead of its target.
    const FILE_FLAG_OPEN_REPARSE_POINT: u32 = 0x0020_0000;
    let file = std::fs::OpenOptions::new().write(true).custom_flags(FILE_FLAG_OPEN_REPARSE_POINT).open(path)?;
    if file.metadata()?.is_file() { Ok(file) } else { Err(std::io::ErrorKind::InvalidInput.into()) }
}

/// The opened inode must be the one `lstat` saw, so a symlink swapped in
/// between is caught, and have no other name, so a hard link can't point the
/// write at a file elsewhere.
#[cfg(unix)]
fn open_regular_file(path: &Path) -> std::io::Result<std::fs::File> {
    use std::os::unix::fs::MetadataExt;
    let seen = std::fs::symlink_metadata(path)?;
    if !seen.is_file() {
        return Err(std::io::ErrorKind::InvalidInput.into());
    }
    let file = std::fs::OpenOptions::new().write(true).open(path)?;
    let opened = file.metadata()?;
    let same = opened.is_file() && opened.dev() == seen.dev() && opened.ino() == seen.ino();
    if same && opened.nlink() == 1 { Ok(file) } else { Err(std::io::ErrorKind::InvalidInput.into()) }
}

/// Only Windows refuses to replace a file another program has open. Elsewhere
/// a failed rename means missing permissions, which writing in place must not
/// get around.
fn is_locked(error: &std::io::Error) -> bool {
    const ERROR_SHARING_VIOLATION: i32 = 32;
    const ERROR_LOCK_VIOLATION: i32 = 33;
    cfg!(windows)
        && (error.kind() == std::io::ErrorKind::PermissionDenied
            || matches!(error.raw_os_error(), Some(ERROR_SHARING_VIOLATION | ERROR_LOCK_VIOLATION)))
}

fn file_name(path: &Path) -> String {
    path.file_name().map_or_else(|| "That file".to_string(), |n| n.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_dir::TestDir;

    #[test]
    fn refuses_files_over_the_limit_by_name() {
        let dir = TestDir::new();
        dir.write("big.json", &" ".repeat(11));
        let error = read_bounded(&dir.path().join("big.json"), 10).unwrap_err().to_string();
        assert_eq!(error, "big.json is too large to read");
        assert_eq!(read_bounded(&dir.path().join("big.json"), 11).unwrap().len(), 11);
    }

    #[test]
    fn writes_replace_the_file_and_leave_no_temp_behind() {
        let dir = TestDir::new();
        let path = dir.path().join("sub/launch.json");
        write_atomic(&path, "one").unwrap();
        write_atomic(&path, "two").unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "two");
        assert!(!dir.path().join("sub/launch.json.kui-tmp").exists());
    }

    #[test]
    fn a_failed_write_names_the_file_and_leaves_no_temp_behind() {
        let dir = TestDir::new();
        dir.mkdir("launch.json");
        let error = write_atomic(&dir.path().join("launch.json"), "{}").unwrap_err().to_string();
        assert!(error.starts_with("Couldn't write launch.json: "), "{error}");
        assert!(!dir.path().join("launch.json.kui-tmp").exists());
    }

    #[test]
    fn a_file_that_cannot_be_replaced_is_overwritten_in_place() {
        let dir = TestDir::new();
        dir.write("launchSettings.json", "old and longer");
        dir.write("launchSettings.json.kui-tmp", "new");
        let path = dir.path().join("launchSettings.json");
        overwrite_in_place(&dir.path().join("launchSettings.json.kui-tmp"), &path, "new").unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "new");
        assert!(!dir.path().join("launchSettings.json.kui-tmp").exists());
    }

    #[test]
    fn overwriting_in_place_refuses_anything_but_a_file() {
        let dir = TestDir::new();
        dir.mkdir("launch.json");
        let result = overwrite_in_place(&dir.path().join("launch.json.kui-tmp"), &dir.path().join("launch.json"), "{}");
        assert!(result.is_err());
    }

    #[cfg(unix)]
    #[test]
    fn overwriting_in_place_never_follows_a_symlink() {
        let dir = TestDir::new();
        dir.write("target.json", "untouched");
        std::os::unix::fs::symlink(dir.path().join("target.json"), dir.path().join("launch.json")).unwrap();
        let result = overwrite_in_place(&dir.path().join("launch.json.kui-tmp"), &dir.path().join("launch.json"), "{}");
        assert!(result.is_err());
        assert_eq!(std::fs::read_to_string(dir.path().join("target.json")).unwrap(), "untouched");
    }

    #[cfg(unix)]
    #[test]
    fn overwriting_in_place_never_writes_through_a_hard_link() {
        let dir = TestDir::new();
        dir.write("target.json", "untouched");
        std::fs::hard_link(dir.path().join("target.json"), dir.path().join("launch.json")).unwrap();
        let result = overwrite_in_place(&dir.path().join("launch.json.kui-tmp"), &dir.path().join("launch.json"), "{}");
        assert!(result.is_err());
        assert_eq!(std::fs::read_to_string(dir.path().join("target.json")).unwrap(), "untouched");
    }

    #[cfg(unix)]
    #[test]
    fn a_permission_error_is_not_a_lock_outside_windows() {
        assert!(!is_locked(&std::io::ErrorKind::PermissionDenied.into()));
    }
}
