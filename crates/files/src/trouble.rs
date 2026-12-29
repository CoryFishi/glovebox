use std::{
    fmt, io,
    path::{Path, PathBuf},
};

/// What went wrong with a file.
#[derive(Debug)]
pub enum Trouble {
    /// The system says no.
    System { error: io::Error, path: PathBuf },
    /// In words, for the owner or for Claude.
    Words(String),
}
pub type Done<T> = Result<T, Trouble>;

/// `ERROR_SHARING_VIOLATION` and `ERROR_LOCK_VIOLATION`
#[cfg(windows)]
const HELD: [i32; 2] = [32, 33];
#[cfg(not(windows))]
const HELD: [i32; 1] = [16];

impl Trouble {
    pub fn at(path: &Path) -> impl FnOnce(io::Error) -> Self {
        move |error| Self::System { error, path: path.to_owned() }
    }
    fn is(&self, kind: io::ErrorKind) -> bool {
        matches!(self, Self::System { error, .. } if error.kind() == kind)
    }
    pub fn is_gone(&self) -> bool {
        self.is(io::ErrorKind::NotFound)
    }
    /// There is a file already.
    pub fn is_taken(&self) -> bool {
        self.is(io::ErrorKind::AlreadyExists)
    }
    /// Another program is using it.
    pub fn is_held(&self) -> bool {
        matches!(self, Self::System { error, .. } if error.raw_os_error().is_some_and(|code| HELD.contains(&code)))
    }
    /// Windows doesn't let anybody in, for a moment or for good.
    pub fn is_refused(&self) -> bool {
        self.is(io::ErrorKind::PermissionDenied)
    }
    pub fn is_full(&self) -> bool {
        self.is(io::ErrorKind::StorageFull)
    }
    pub fn is_read_only(&self) -> bool {
        self.is(io::ErrorKind::ReadOnlyFilesystem)
    }
    /// The name of the file.
    pub fn name(&self) -> String {
        match self {
            Self::System { path, .. } => path.file_name().unwrap_or_default().to_string_lossy().into(),
            Self::Words(_) => String::new(),
        }
    }
}
impl fmt::Display for Trouble {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::System { error, path } => write!(f, "{error} ({})", path.display()),
            Self::Words(words) => f.write_str(words),
        }
    }
}
impl std::error::Error for Trouble {}
impl From<String> for Trouble {
    fn from(words: String) -> Self {
        Self::Words(words)
    }
}
impl From<&str> for Trouble {
    fn from(words: &str) -> Self {
        Self::Words(words.into())
    }
}
