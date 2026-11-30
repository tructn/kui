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
}
