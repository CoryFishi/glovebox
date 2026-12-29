//! Papers that came in and aren't filed yet: plain files in a folder next to the cars, so that a scanner, a phone or a cloud
//! service can put them there too.

use crate::{
    Done,
    files::{about, create, in_folder, last_touched, make_folder, now, read, read_if_there, remove_if_there},
    papers::hash_of,
};
use glovebox_core::{
    js::text,
    re,
    records::{INBOX, REMOVED, is_passing},
};
use serde::Serialize;
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Mutex,
};

/// How long a file has to lie still before it is read, in milliseconds, because a scanner may be in the middle of writing it.
pub const STILL: f64 = 700.0;

/// A file in the inbox.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Arrived {
    pub name: String,
    pub size: u64,
    /// When it came in, in milliseconds since 1970.
    pub at: f64,
}

/// What lies in there and could be a paper, the first that came in first. Nothing if there is no such folder.
pub fn arrived_in(inbox: &Path) -> Done<Vec<Arrived>> {
    arrivals(inbox, std::convert::identity)
}

fn arrivals(inbox: &Path, time: impl Fn(f64) -> f64) -> Done<Vec<Arrived>> {
    let mut all: Vec<Arrived> = in_folder(inbox)?
        .into_iter()
        .filter(|one| one.is_file && !is_passing(&one.name))
        .filter_map(|one| {
            let path = inbox.join(&one.name);
            Some(Arrived { size: about(&path).ok()?.len(), at: time(last_touched(&path).ok()?), name: one.name })
        })
        .collect();
    all.sort_by(|a, b| a.at.total_cmp(&b.at).then_with(|| text::locale_compare(&a.name, &b.name)));
    Ok(all)
}

/// Puts a file into the Recycle Bin.
pub type ToBin = dyn Fn(&Path) -> Result<(), String> + Send + Sync;

/// The inbox of the app.
#[derive(Default)]
pub struct Inbox {
    /// What Glovebox put here itself. The owner has the original somewhere else.
    copies: Mutex<HashMap<PathBuf, String>>,
}

/// What is ready in the inbox.
pub struct Ready {
    pub files: Vec<Arrived>,
    /// Something else may still be written, so it is worth looking again after `STILL`.
    pub look_again: bool,
}

impl Inbox {
    fn copies(&self) -> std::sync::MutexGuard<'_, HashMap<PathBuf, String>> {
        self.copies.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// The first that came in comes first.
    pub fn list(&self, inbox: &Path) -> Ready {
        // The page knows whole milliseconds. Within one of them the name decides.
        let all = arrivals(inbox, f64::round).unwrap_or_default();
        let count = all.len();
        let copies = self.copies();
        let files: Vec<Arrived> = all.into_iter().filter(|one| copies.contains_key(&inbox.join(&one.name)) || (now().floor() - one.at).abs() > STILL).collect();
        Ready { look_again: files.len() < count, files }
    }

    /// Gives back the name it got.
    pub fn put(&self, inbox: &Path, name: &str, content: &[u8]) -> Done<String> {
        let given = add_to(inbox, name, content)?;
        let hash = hash_of(content);
        self.copies().insert(inbox.join(&given), hash);
        Ok(given)
    }

    /// It is filed, or the owner doesn't want it. What somebody else put here can still be the only one, so it goes into the
    /// Recycle Bin.
    pub fn done(&self, inbox: &Path, name: &str, to_bin: &ToBin) -> Done<()> {
        let path = inbox.join(name);
        // A scanner may already have used the same name for a different original.
        let copy = self.copies().remove(&path);
        let is_copy = copy.is_some_and(|hash| read(&path).is_ok_and(|bytes| hash_of(&bytes) == hash));
        if !is_copy {
            if to_bin(&path).is_ok() {
                // The name is free again. Never remove what has taken its place.
                return Ok(());
            }
            // Not every drive has one.
            let Some(content) = read_if_there(&path)? else { return Ok(()) };
            let root = inbox.parent().map_or_else(|| PathBuf::from(REMOVED), |cars| cars.join(REMOVED));
            make_folder(&root)?;
            add_to(&root.join(INBOX), name, &content)?;
        }
        remove_if_there(&path)
    }
}

/// Saves a file under its name, or as 'invoice (2).pdf' if there is another one. Gives back the name it got.
pub fn add_to(folder: &Path, name: &str, content: &[u8]) -> Done<String> {
    let name = fitting(name);
    let (stem, ending) = parted(&name);
    let mut number = 1;
    loop {
        let given = if number == 1 { name.clone() } else { format!("{stem} ({number}){ending}") };
        match create(&folder.join(&given), content) {
            Ok(()) => return Ok(given),
            Err(trouble) if !trouble.is_taken() => return Err(trouble),
            Err(_) => {}
        }
        if read(&folder.join(&given)).is_ok_and(|there| there == content) {
            return Ok(given);
        }
        number += 1;
    }
}

/// 'invoice.pdf' is 'invoice' and '.pdf'. A point at the start begins no ending.
pub(crate) fn parted(name: &str) -> (&str, &str) {
    name.rfind('.').filter(|at| *at > 0 && name != "..").map_or((name, ""), |at| name.split_at(at))
}

/// A name that Windows takes.
fn fitting(name: &str) -> String {
    let plain = re!(r#"[<>:"\/\\|?*\s\p{Cc}]+"#, "gu").replace(name, " ");
    let (stem, ending) = parted(text::trim(&plain));
    let short = re!(r"^[.~\s]+|[.\s]+$", "g").replace(text::slice(stem, 0, Some(100)), "");
    let short = if short.is_empty() { "Paper" } else { &short };
    let taken = re!(r"^(con|prn|aux|nul|com\d|lpt\d)$", "i").test(short);
    format!("{short}{}{}", if taken { " paper" } else { "" }, text::trim_end(text::slice(ending, 0, Some(10))))
}
