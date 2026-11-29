//! File access for files the user points KUI at: their size is bounded, and
//! writes never leave a half-written file behind.

use std::io::{Read, Write};
use std::path::Path;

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
/// or the new one, never a partial write.
pub fn write_atomic(path: &Path, text: &str) -> Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let mut temp = path.as_os_str().to_owned();
    temp.push(".kui-tmp");
    let temp = Path::new(&temp);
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
    std::fs::rename(temp, path)?;
    Ok(())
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
}
