//! Reading and writing single files, so that nothing is lost when a program crashes or two of them write at once.

use crate::{Done, Trouble};
use std::{
    fs::{self, Metadata},
    io::Write,
    path::Path,
    thread::sleep,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

/// What is in a folder: the name, and whether it is a file.
pub struct Named {
    pub name: String,
    pub is_file: bool,
    pub is_folder: bool,
}

/// What is in a folder, in the same order every time.
pub fn in_folder(folder: &Path) -> Done<Vec<Named>> {
    let mut all = vec![];
    for one in fs::read_dir(folder).map_err(Trouble::at(folder))? {
        let one = one.map_err(Trouble::at(folder))?;
        let kind = one.file_type().map_err(Trouble::at(folder))?;
        all.push(Named { name: one.file_name().to_string_lossy().into(), is_file: kind.is_file(), is_folder: kind.is_dir() });
    }
    if cfg!(not(windows)) {
        all.sort_by(|a, b| a.name.cmp(&b.name));
    }
    Ok(all)
}
/// The names in a folder, or none if there is no such folder.
pub fn names_in(folder: &Path) -> Done<Vec<String>> {
    match in_folder(folder) {
        Ok(all) => Ok(all.into_iter().map(|one| one.name).collect()),
        Err(trouble) if trouble.is_gone() => Ok(vec![]),
        Err(trouble) => Err(trouble),
    }
}

pub fn read(path: &Path) -> Done<Vec<u8>> {
    fs::read(path).map_err(Trouble::at(path))
}
/// `None` if there is no such file.
pub fn read_if_there(path: &Path) -> Done<Option<Vec<u8>>> {
    none_if_gone(read(path))
}
pub fn none_if_gone<T>(result: Done<T>) -> Done<Option<T>> {
    match result {
        Ok(value) => Ok(Some(value)),
        Err(trouble) if trouble.is_gone() => Ok(None),
        Err(trouble) => Err(trouble),
    }
}
pub fn about(path: &Path) -> Done<Metadata> {
    fs::metadata(path).map_err(Trouble::at(path))
}
pub fn is_there(path: &Path) -> bool {
    fs::metadata(path).is_ok()
}

/// Makes this folder, but not the one above it.
pub fn make_folder(folder: &Path) -> Done<()> {
    match fs::create_dir(folder).map_err(Trouble::at(folder)) {
        Err(trouble) if !trouble.is_taken() => Err(trouble),
        _ => Ok(()),
    }
}
/// Makes this folder and every one above it that is missing.
pub fn make_folders(folder: &Path) -> Done<()> {
    fs::create_dir_all(folder).map_err(Trouble::at(folder))
}

/// Each writer has its own draft. The Inbox ignores it and no reader sees a half-written original or record.
fn draft(path: &Path, content: &[u8]) -> Done<tempfile::TempPath> {
    // Only the car's folder. If the one above it is missing, an empty one in its place would look as if everything was lost.
    let folder = path.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new("."));
    make_folder(folder)?;
    let mut file = tempfile::Builder::new().prefix(".glovebox-").suffix(".tmp").tempfile_in(folder).map_err(Trouble::at(path))?;
    file.write_all(content).and_then(|()| file.as_file().sync_all()).map_err(Trouble::at(path))?;
    Ok(file.into_temp_path())
}

/// Fails if another writer got there first, including while the draft was being written.
pub fn create(path: &Path, content: &[u8]) -> Done<()> {
    // Avoid writing another large photo just to discover a name collision.
    if fs::symlink_metadata(path).is_ok() {
        return Err(Trouble::at(path)(std::io::ErrorKind::AlreadyExists.into()));
    }
    draft(path, content)?.persist_noclobber(path).map_err(|failure| Trouble::at(path)(failure.error))
}
/// The same, but `false` if there is a file already.
pub fn is_created(path: &Path, content: &[u8]) -> Done<bool> {
    match create(path, content) {
        Ok(()) => Ok(true),
        Err(trouble) if trouble.is_taken() => Ok(false),
        Err(trouble) => Err(trouble),
    }
}

/// Writes a second file and swaps it in, so a crash leaves the old one or the new one, but never half of one.
pub fn replace(path: &Path, content: &[u8]) -> Done<()> {
    let draft = draft(path, content)?;
    let draft = draft.keep().map_err(|failure| Trouble::at(path)(failure.error))?;
    rename(&draft, path).inspect_err(|_| {
        let _ = fs::remove_file(&draft);
    })
}
pub fn rename(from: &Path, to: &Path) -> Done<()> {
    patiently(|| fs::rename(from, to).map_err(Trouble::at(from)))
}
/// Fails if it is gone.
pub fn remove(path: &Path) -> Done<()> {
    patiently(|| fs::remove_file(path).map_err(Trouble::at(path)))
}
pub fn remove_if_there(path: &Path) -> Done<()> {
    none_if_gone(remove(path)).map(|_| ())
}

/// Windows refuses for a moment while a virus scanner or a sync program holds on to a file.
pub fn patiently<T>(action: impl Fn() -> Done<T>) -> Done<T> {
    for attempt in 1..6 {
        match action() {
            Err(trouble) if trouble.is_held() || trouble.is_refused() => sleep(Duration::from_millis(attempt * 40)),
            done => return done,
        }
    }
    action()
}

/// In milliseconds since 1970.
pub fn milliseconds(time: SystemTime) -> f64 {
    time.duration_since(UNIX_EPOCH).map_or_else(|before| -before.duration().as_secs_f64(), |after| after.as_secs_f64()) * 1000.0
}
pub fn now() -> f64 {
    milliseconds(SystemTime::now())
}
pub fn written_at(about: &Metadata) -> f64 {
    about.modified().map_or(0.0, milliseconds)
}

#[test]
fn writers_never_share_a_draft_or_publish_over_another_original() {
    let temp = tempfile::tempdir().unwrap();
    let file = temp.path().join("paper.pdf");
    let first = draft(&file, b"first").unwrap();
    assert!(!file.exists());
    create(&file, b"second").unwrap();
    assert!(first.persist_noclobber(&file).is_err());
    assert!(!is_created(&file, b"third").unwrap());
    assert_eq!(read(&file).unwrap(), b"second");
    // A file with the old draft name could even belong to the owner.
    let other = temp.path().join(format!("paper.pdf.{}.tmp", std::process::id()));
    fs::write(&other, b"unrelated").unwrap();
    replace(&file, b"last").unwrap();
    assert_eq!(read(&other).unwrap(), b"unrelated");
    assert_eq!(read(&file).unwrap(), b"last");
    assert_eq!(names_in(temp.path()).unwrap().len(), 2);
}
/// When it was written or put where it is, whichever was later. A copied file keeps its old time, but not the one when it was
/// put here.
pub fn last_touched(path: &Path) -> Done<f64> {
    let about = about(path)?;
    Ok(written_at(&about).max(changed_at(path, &about).unwrap_or(0.0)))
}
#[cfg(windows)]
fn changed_at(path: &Path, _: &Metadata) -> Option<f64> {
    use std::fs::OpenOptions;
    use std::os::windows::{fs::OpenOptionsExt, io::AsRawHandle};
    use windows_sys::Win32::Storage::FileSystem::{
        FILE_BASIC_INFO, FILE_FLAG_BACKUP_SEMANTICS, FILE_READ_ATTRIBUTES, FileBasicInfo, GetFileInformationByHandleEx,
    };
    let file = OpenOptions::new().access_mode(FILE_READ_ATTRIBUTES).custom_flags(FILE_FLAG_BACKUP_SEMANTICS).open(path).ok()?;
    let mut info = FILE_BASIC_INFO::default();
    // SAFETY: the handle is open during the call, and `info` has the size that is named.
    let worked = unsafe { GetFileInformationByHandleEx(file.as_raw_handle(), FileBasicInfo, (&raw mut info).cast(), size_of::<FILE_BASIC_INFO>() as u32) };
    // Windows counts in tenths of a microsecond from 1601.
    (worked != 0).then_some(info.ChangeTime as f64 / 10_000.0 - 11_644_473_600_000.0)
}
#[cfg(unix)]
fn changed_at(_: &Path, about: &Metadata) -> Option<f64> {
    use std::os::unix::fs::MetadataExt;
    Some(about.ctime() as f64 * 1000.0 + about.ctime_nsec() as f64 / 1_000_000.0)
}
