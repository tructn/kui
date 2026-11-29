use std::ffi::OsString;
use std::path::PathBuf;

/// The machine a function runs on, passed in so tests can fake a home folder.
#[derive(Debug, Clone)]
pub struct Host {
    pub windows: bool,
    pub home: Option<PathBuf>,
}

impl Host {
    pub fn current() -> Self {
        let windows = cfg!(windows);
        let home = std::env::var_os(if windows { "USERPROFILE" } else { "HOME" }).map(PathBuf::from);
        Self { windows, home }
    }

    /// How a launch profile writes the home folder: Visual Studio expands
    /// `%USERPROFILE%`, Rider on macOS and Linux only `%HOME%`.
    pub fn home_variable(&self) -> &'static str {
        if self.windows { "%USERPROFILE%" } else { "%HOME%" }
    }

    /// `PATH` for a function's process. Opened from the Finder or the Dock, a
    /// macOS app gets only the system folders, so `dotnet`, `go` and `cargo`
    /// wouldn't be found; their usual install folders go after the inherited ones.
    pub fn search_path(&self, inherited: Option<OsString>) -> Option<OsString> {
        if self.windows {
            return inherited;
        }
        let mut dirs: Vec<PathBuf> =
            inherited.as_deref().map(|p| std::env::split_paths(p).collect()).unwrap_or_default();
        let home = self.home.as_deref();
        let extra = [".dotnet", ".dotnet/tools", ".cargo/bin", "go/bin", ".local/bin", ".bun/bin"]
            .iter()
            .filter_map(|d| home.map(|h| h.join(d)))
            .chain(
                [
                    "/usr/local/share/dotnet",
                    "/usr/local/go/bin",
                    "/opt/homebrew/bin",
                    "/usr/local/bin",
                    "/usr/bin",
                    "/bin",
                ]
                .iter()
                .map(PathBuf::from),
            );
        for dir in extra {
            if !dirs.contains(&dir) {
                dirs.push(dir);
            }
        }
        std::env::join_paths(dirs).ok().or(inherited)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // `split_paths` and `join_paths` use the running OS's separator, so a Unix host can only be checked on Unix.
    #[cfg(unix)]
    #[test]
    fn adds_tool_folders_after_the_inherited_path() {
        use std::path::Path;

        let host = Host { windows: false, home: Some("/Users/me".into()) };
        let path = host.search_path(Some("/usr/bin:/custom".into())).unwrap();
        let dirs: Vec<PathBuf> = std::env::split_paths(&path).collect();
        assert_eq!(&dirs[..2], [PathBuf::from("/usr/bin"), PathBuf::from("/custom")]);
        assert!(dirs.contains(&PathBuf::from("/Users/me/.cargo/bin")));
        assert_eq!(dirs.iter().filter(|d| *d == Path::new("/usr/bin")).count(), 1);
    }

    #[test]
    fn leaves_windows_path_alone() {
        let host = Host { windows: true, home: None };
        assert_eq!(host.search_path(Some("C:\\bin".into())), Some("C:\\bin".into()));
    }
}
