//! The folder with everything Glovebox remembers, as the app works with it.

use crate::{
    Done,
    files::{about, in_folder, is_created, last_touched, make_folders, names_in, none_if_gone, now, read, read_if_there, remove_if_there, rename, replace},
    inbox::{ToBin, add_to},
    records::{Contents, path_of, read_folder, read_json, text_of},
};
use glovebox_core::{
    js::{Date, json},
    re,
    records::{GloveboxRecord, INBOX, Kind, Paper, REMOVED, besides, file_path, is_car_folder, is_inbox, paper_path, parse_record, record_id},
    versions::{Change, on_top, same_records, together},
};
use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde_json::{Value, json};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard, PoisonError, RwLock, mpsc},
    thread,
    time::{Duration, Instant},
};

/// What in the folder has changed.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Where {
    Records,
    Inbox,
}
impl Where {
    pub const fn name(self) -> &'static str {
        match self {
            Self::Records => "records",
            Self::Inbox => "inbox",
        }
    }
}
type Tell = Arc<dyn Fn(Where) + Send + Sync>;

const DAY: f64 = 86_400_000.0;
/// So long nothing more may happen before the page hears of it.
const SOON: Duration = Duration::from_millis(150);

pub struct RecordFolder {
    /// Not in Documents, because OneDrive would upload it from there.
    usual: PathBuf,
    settings: PathBuf,
    tell: Tell,
    path: RwLock<PathBuf>,
    /// One thing at a time, so that nothing gets in the way of a move. Whoever holds it may also watch.
    turn: Mutex<Option<RecommendedWatcher>>,
}

impl RecordFolder {
    /// `tell` is called when something in the folder has changed, no matter who did it.
    pub fn open(data: &Path, tell: impl Fn(Where) + Send + Sync + 'static) -> Self {
        let settings = data.join("settings.json");
        let chosen = fs::read(&settings).ok().and_then(|text| serde_json::from_slice::<Value>(&text).ok()?.get("folder")?.as_str().map(PathBuf::from));
        let usual = data.join("Cars");
        Self { settings, path: RwLock::new(chosen.unwrap_or_else(|| usual.clone())), usual, tell: Arc::new(tell), turn: Mutex::new(None) }
    }

    pub fn path(&self) -> PathBuf {
        self.path.read().unwrap_or_else(PoisonError::into_inner).clone()
    }
    pub fn inbox(&self) -> PathBuf {
        self.path().join(INBOX)
    }
    fn take_turn(&self) -> MutexGuard<'_, Option<RecommendedWatcher>> {
        self.turn.lock().unwrap_or_else(PoisonError::into_inner)
    }
    /// Waits until everything that was asked for so far is done, and keeps others waiting during this.
    pub fn in_turn<T>(&self, action: impl FnOnce(&Path) -> T) -> T {
        let _turn = self.take_turn();
        action(&self.path())
    }

    pub fn load(&self) -> Done<Contents> {
        let mut turn = self.take_turn();
        let path = self.path();
        // A chosen folder that is gone was moved or unplugged. An empty one in its place would look as if everything was lost.
        if path == self.usual {
            make_folders(&path)?;
        }
        // First, so that nothing slips through while the files are being read.
        if turn.is_none() {
            // The folder can be gone, or on a drive that can't be watched. Reading tells which, and the next time tries again.
            *turn = watch(&path, self.tell.clone()).ok();
        }
        // Whatever is in this place the next time has to be watched anew.
        read_folder(&path).inspect_err(|_| *turn = None)
    }

    /// Puts changes on top of what is in the files by now, because Claude can have written something in the meantime. Gives
    /// back the ids of what it had to leave out: nobody writes over a file that can't be read.
    pub fn save(&self, changes: &[Change]) -> Done<Vec<String>> {
        self.in_turn(|root| {
            let mut refused = vec![];
            let mut failure = None;
            for change in changes {
                match put(root, change) {
                    Ok(true) => {}
                    Ok(false) => refused.push(change.after.id().to_owned()),
                    // The others still get their turn. All of them come again, and what is in its file by then stays as it is.
                    Err(trouble) => failure = failure.or(Some(trouble)),
                }
            }
            failure.map_or(Ok(refused), Err)
        })
    }

    /// Removes every file they are in, and a car's folder once it is empty. Other files in there are left alone.
    pub fn remove(&self, ids: &[String]) -> Done<()> {
        self.in_turn(|root| {
            let Contents { files, records, unreadable } = read_folder(root)?;
            for id in ids {
                let paper = records.iter().find_map(|record| if let GloveboxRecord::Paper(paper) = record { (paper.id == *id).then_some(paper) } else { None });
                let (folder, file) = file_path(id);
                let usual = format!("{folder}/{file}");
                if unreadable.contains(&usual) {
                    return Err(format!("Glovebox can’t read {usual}. Close it in other programs and try again.").into());
                }
                let others = files.get(id).into_iter().flatten().filter(|file| **file != usual);
                for file in std::iter::once(&usual).chain(others) {
                    // First, because only the record tells what kind of file it is.
                    let moved = match paper {
                        Some(paper) => put_aside(root, &besides(file, &paper.type_))?,
                        None => None,
                    };
                    let path = root.join(file);
                    if let Err(error) = remove_if_there(&path) {
                        // If Windows holds the record open, its original must stay with it, even after the next cleanup.
                        if let Some((original, aside)) = moved {
                            rename(&aside, &original)?;
                        }
                        return Err(error);
                    }
                    remove_empty(path.parent());
                }
            }
            Ok(())
        })
    }

    /// Where the file of a paper is.
    pub fn path_of(&self, paper: &Paper) -> PathBuf {
        file_of(&self.path(), paper)
    }
    /// The file of a paper, or `None` if it isn't there.
    pub fn file(&self, paper: &Paper) -> Done<Option<Vec<u8>>> {
        read_if_there(&self.path_of(paper))
    }

    /// Keeps the file of a new paper. Its record comes after that, so there is never one without a file. `false` if another
    /// paper came in at the same second, for example through Claude, even if it was deleted and can only come back. A paper
    /// that has lost its file gets it again.
    pub fn keep(&self, paper: &Paper, content: &[u8]) -> Done<bool> {
        self.in_turn(|root| {
            let (folder, record) = file_path(&paper.id);
            if !is_car_folder(&folder) || !re!(r"^\d{8}T\d{6}Z-paper\.json$").test(&record) || format!("{}.json", paper.id) != format!("{folder}/{record}") {
                return Err("A paper was expected.".into());
            }
            let stem = record.trim_end_matches("json");
            let mut there = vec![];
            for place in [root.join(&folder), root.join(REMOVED).join(&folder)] {
                there.extend(names_in(&place)?.into_iter().filter(|file| file.starts_with(stem)));
            }
            if !there.is_empty() {
                let known = if there == [record.as_str()] { read_json(&root.join(&folder).join(&record)).record() } else { None };
                if !matches!(known, Some(GloveboxRecord::Paper(known)) if known.hash == paper.hash) {
                    return Ok(false);
                }
            }
            is_created(&file_of(root, paper), content)
        })
    }

    /// What was deleted more than a day ago goes into the Recycle Bin.
    pub fn empty_removed(&self, to_bin: &ToBin) {
        self.empty_removed_at(now(), to_bin);
    }
    /// As of the given time, in milliseconds since 1970.
    pub fn empty_removed_at(&self, now: f64, to_bin: &ToBin) {
        self.in_turn(|root| {
            let root = root.join(REMOVED);
            for folder in names_in(&root).unwrap_or_default() {
                for file in names_in(&root.join(&folder)).unwrap_or_default() {
                    let path = root.join(&folder).join(file);
                    if last_touched(&path).is_ok_and(|since| now - since > DAY) {
                        // Not every drive has one. Then it stays where it is.
                        let _ = to_bin(&path);
                    }
                }
                remove_empty(Some(&root.join(folder)));
            }
            remove_empty(Some(&root));
        });
    }

    /// Works in another folder from now on and takes everything along. The old folder stays as it is, and the new one keeps
    /// what it has.
    pub fn move_to(&self, chosen: &Path) -> Done<()> {
        let mut turn = self.take_turn();
        let from = self.path();
        let mut chosen = chosen.to_owned();
        if chosen.parent().is_none() {
            // A whole drive. Windows keeps folders there that nobody may read, so this gets one of its own.
            chosen.push("Glovebox");
            make_folders(&chosen)?;
        }
        if is_one(&from, &chosen) {
            return Ok(());
        }
        // Fails here, before anything is written, if something in the new folder can't be read.
        let unreadable = read_folder(&chosen)?.unreadable;
        let files = files_in(&from)?;
        if let Some(blocked) = unreadable.iter().find(|file| files.contains(file)) {
            return Err(format!("The file {blocked} in that folder can’t be read, so nothing was moved there.").into());
        }
        for file in &files {
            let mine = read(&from.join(file))?;
            let there = chosen.join(file);
            let theirs = read_if_there(&there)?;
            let here = record_in(&mine);
            let other = theirs.as_deref().and_then(record_in);
            if let Some(GloveboxRecord::Paper(paper)) = &here {
                if let Some(GloveboxRecord::Paper(other)) = &other
                    && paper.hash != other.hash
                {
                    return Err(conflict(file));
                }
                copy_to(&from, &chosen, &besides(file, &paper.type_))?;
            }
            if theirs.is_none() {
                // Preserve even an unreadable file byte for byte. A writer may have got there in the meantime.
                if !is_created(&there, &mine)? {
                    return Err(conflict(file));
                }
            } else if let (Some(here), Some(other)) = (here, other) {
                let both = together(&other, &here);
                if !same_records(&both, &other) {
                    replace(&there, text_of(&both)?.as_bytes())?;
                }
            }
        }
        for name in files_of(&from.join(INBOX)) {
            add_to(&chosen.join(INBOX), &name, &read(&from.join(INBOX).join(&name))?)?;
        }
        // What was deleted a moment ago can still come back.
        for folder in names_in(&from.join(REMOVED))? {
            for name in files_of(&from.join(REMOVED).join(&folder)) {
                make_folders(&chosen.join(REMOVED).join(&folder))?;
                copy_to(&from, &chosen, &format!("{REMOVED}/{folder}/{name}"))?;
            }
        }
        replace(&self.settings, format!("{}\n", json::pretty(&json!({ "folder": chosen.to_string_lossy() }))).as_bytes())?;
        *turn = None;
        *self.path.write().unwrap_or_else(PoisonError::into_inner) = chosen;
        Ok(())
    }

    /// Stops watching.
    pub fn close(&self) {
        *self.take_turn() = None;
    }
}

fn put(root: &Path, change: &Change) -> Done<bool> {
    let Change { before, after } = change;
    let path = path_of(root, after.id());
    let content = read_json(&path);
    let is_gone = matches!(content, crate::records::Content::Gone);
    let there = content.record();
    if !is_gone && there.is_none() {
        return Ok(false);
    }
    if let (Some(there), None) = (&there, before)
        && is_another(there, after)
    {
        return put(root, &Change { before: None, after: a_second_later(after) });
    }
    if let GloveboxRecord::Paper(paper) = after {
        bring_back(root, paper)?;
    }
    let Some(there) = there else {
        // Claude can have written one at this very moment.
        if is_created(&path, text_of(after)?.as_bytes())? {
            return Ok(true);
        }
        // A dangling link also occupies the name, but reading it will always say it is gone.
        return if matches!(read_json(&path), crate::records::Content::Gone) { Ok(false) } else { put(root, change) };
    };
    let next = on_top(&there, change, false);
    if !same_records(&there, &next) {
        replace(&path, text_of(&next)?.as_bytes())?;
    }
    Ok(true)
}

/// The owner and Claude can both write an entry in the same second. Then the two have one id, although they are not the same.
fn is_another(there: &GloveboxRecord, after: &GloveboxRecord) -> bool {
    let by = |record: &GloveboxRecord| match record {
        GloveboxRecord::Paper(paper) => Some(paper.by),
        GloveboxRecord::Car(_) => None,
        GloveboxRecord::Entry(entry) => entry.by(),
    };
    by(there).zip(by(after)).is_some_and(|(one, other)| one != other)
}
fn a_second_later(record: &GloveboxRecord) -> GloveboxRecord {
    let at = Date(Date::parse(record.at()).unwrap_or_else(Date::now).0 + 1000);
    let id = |kind: Kind| record_id(record.car().unwrap_or_default(), kind, at);
    match record {
        GloveboxRecord::Entry(entry) => entry.stamped(&id(entry.kind()), &at.iso(), entry.car()).into(),
        GloveboxRecord::Paper(paper) => GloveboxRecord::Paper(paper.with(|paper| (paper.id, paper.at) = (id(Kind::Paper), at.iso()))),
        GloveboxRecord::Car(_) => record.clone(),
    }
}

fn file_of(root: &Path, paper: &Paper) -> PathBuf {
    let (folder, file) = paper_path(&paper.id, &paper.type_);
    root.join(folder).join(file)
}

/// The file of a deleted paper waits here, in case the owner takes it back.
fn put_aside(root: &Path, file: &str) -> Done<Option<(PathBuf, PathBuf)>> {
    let (path, aside) = (root.join(file), root.join(REMOVED).join(file));
    if none_if_gone(about(&path))?.is_none() {
        return Ok(None);
    }
    if let Some(folder) = aside.parent() {
        make_folders(folder)?;
    }
    rename(&path, &aside)?;
    Ok(Some((path, aside)))
}
fn bring_back(root: &Path, paper: &Paper) -> Done<()> {
    let (path, aside) = (file_of(root, paper), file_of(&root.join(REMOVED), paper));
    if none_if_gone(about(&path))?.is_some() || none_if_gone(about(&aside))?.is_none() {
        return Ok(());
    }
    if let Some(folder) = path.parent() {
        make_folders(folder)?;
    }
    rename(&aside, &path)
}

/// Removes a folder if there is nothing in it.
fn remove_empty(folder: Option<&Path>) {
    if let Some(folder) = folder {
        let _ = fs::remove_dir(folder);
    }
}

/// Whether both lead to the same folder. Windows doesn't mind large and small letters.
fn is_one(one: &Path, other: &Path) -> bool {
    let plain = |path: &Path| {
        let path: PathBuf = path.components().collect();
        if cfg!(windows) { path.to_string_lossy().to_lowercase() } else { path.to_string_lossy().into_owned() }
    };
    plain(one) == plain(other)
}

/// None if the folder can't be opened, because then there is nothing to take along.
fn files_of(folder: &Path) -> Vec<String> {
    in_folder(folder).unwrap_or_default().into_iter().filter(|one| one.is_file).map(|one| one.name).collect()
}
/// The records, such as '2008-pontiac-torrent/plan.json'. None if the folder can't be opened any more.
fn files_in(root: &Path) -> Done<Vec<String>> {
    let mut all = vec![];
    for car in in_folder(root).unwrap_or_default().into_iter().filter(|one| one.is_folder && is_car_folder(&one.name)) {
        let names: Vec<_> = in_folder(&root.join(&car.name))?;
        all.extend(names.into_iter().filter(|file| file.name.ends_with(".json")).map(|file| format!("{}/{}", car.name, file.name)));
    }
    Ok(all)
}
/// An original with the same name can be another receipt taken in the same second.
fn copy_to(from: &Path, to: &Path, file: &str) -> Done<()> {
    let path = to.join(file);
    if let Some(content) = read_if_there(&from.join(file))?
        && !is_created(&path, &content)?
        && read(&path)? != content
    {
        return Err(conflict(file));
    }
    Ok(())
}

fn conflict(file: &str) -> crate::Trouble {
    format!("That folder already has a different file named {file}. Your cars are still in the old folder. Choose another folder.").into()
}
fn record_in(bytes: &[u8]) -> Option<GloveboxRecord> {
    serde_json::from_slice(bytes).ok().and_then(parse_record)
}

/// Tells of every change, once for all that happen in one go.
fn watch(root: &Path, tell: Tell) -> notify::Result<RecommendedWatcher> {
    let (news, heard) = mpsc::channel::<Option<Where>>();
    // macOS tells of a change by the real path, also when the folder was reached through a link.
    let above = [Some(root.to_owned()), root.canonicalize().ok()];
    let mut watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        let Ok(event) = event else {
            // The folder is gone, or its drive was unplugged.
            let _ = news.send(Some(Where::Records));
            return;
        };
        if matches!(event.kind, EventKind::Access(_)) {
            return;
        }
        if event.paths.is_empty() || event.need_rescan() {
            let _ = news.send(None);
        }
        for path in &event.paths {
            if let Some(place) = place_of(above.iter().flatten().find_map(|root| path.strip_prefix(root).ok()).unwrap_or(path)) {
                let _ = news.send(Some(place));
            }
        }
    })?;
    watcher.watch(root, RecursiveMode::Recursive)?;
    thread::spawn(move || {
        let mut due: [Option<Instant>; 2] = [None, None];
        loop {
            let next = due.iter().flatten().min().map(|at| at.saturating_duration_since(Instant::now()));
            let news = match next {
                Some(rest) => heard.recv_timeout(rest),
                None => heard.recv().map_err(|_| mpsc::RecvTimeoutError::Disconnected),
            };
            match news {
                Ok(place) => {
                    for (at, one) in [Where::Records, Where::Inbox].into_iter().enumerate() {
                        if place.is_none_or(|place| place == one) {
                            due[at] = Some(Instant::now() + SOON);
                        }
                    }
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {
                    for (at, one) in [Where::Records, Where::Inbox].into_iter().enumerate() {
                        if due[at].is_some_and(|at| at <= Instant::now()) {
                            due[at] = None;
                            tell(one);
                        }
                    }
                }
                Err(mpsc::RecvTimeoutError::Disconnected) => return,
            }
        }
    });
    Ok(watcher)
}
/// Only cars and their records. Somebody may have chosen a folder with a lot more in it.
fn place_of(path: &Path) -> Option<Where> {
    let parts: Vec<_> = path.iter().map(|part| part.to_string_lossy()).collect();
    match parts.as_slice() {
        [first, ..] if is_inbox(first) => Some(Where::Inbox),
        [car] if !car.starts_with('.') => Some(Where::Records),
        [car, file] if !car.starts_with('.') && file.ends_with(".json") && file.len() > 5 => Some(Where::Records),
        _ => None,
    }
}

#[cfg(test)]
mod tests;
