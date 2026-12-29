//! The files of papers: next to their records, in the inbox, and where deleted ones wait. A place inside the Glovebox folder is
//! written as 'Inbox/invoice.pdf' here. This is how the connector works with them.

use crate::{
    Done, Trouble,
    files::{about, create, is_there, last_touched, make_folders, names_in, now, patiently, read, remove, remove_if_there, written_at},
    inbox::{STILL, arrived_in, parted},
    records::{path_of, text_of},
};
use glovebox_core::{
    days::day_of,
    js::Date,
    papers::file_type::{LARGEST, XLSX, type_of},
    re,
    records::{INBOX, Kept, Paper, REMOVED, file_path, is_car_folder, paper_path},
    vin::without_vin,
};
use sha2::{Digest, Sha256};
use std::{
    path::{Path, PathBuf},
    thread::sleep,
    time::Duration,
};

/// A file in the inbox, with the day it came in.
#[derive(Debug, PartialEq)]
pub struct Arrived {
    pub name: String,
    pub size: u64,
    pub on: String,
}

/// Files that nobody has filed yet, the first that came in first.
pub fn read_inbox(root: &Path) -> Done<Vec<Arrived>> {
    let files = crate::files::none_if_gone(arrived_in(&root.join(INBOX)))?.unwrap_or_default();
    Ok(files.into_iter().map(|one| Arrived { name: one.name, size: one.size, on: day_of(Date(one.at as i64)) }).collect())
}

/// '20261227T103000Z-paper.', which a record and its file share.
fn stem_of(paper: &Paper) -> String {
    let (_, file) = file_path(&paper.id);
    file.strip_suffix("json").unwrap_or(&file).into()
}

/// Where the file of a paper is, or `None` if it is gone. A newer version may have given it an ending that isn't known here.
pub fn place_of(root: &Path, paper: &Paper) -> Done<Option<String>> {
    let (folder, usual) = paper_path(&paper.id, &paper.type_);
    let files = names_in(&root.join(&folder))?;
    let stem = stem_of(paper);
    let file = files.iter().find(|name| **name == usual).or_else(|| files.iter().find(|name| name.starts_with(&stem) && !re!(r"\.(json|tmp)$").test(name)));
    Ok(file.map(|file| format!("{folder}/{file}")))
}

/// Keeps a new paper: first its file and then its record, so that there is never one without a file.
pub fn create_paper(root: &Path, make: impl Fn(Date) -> Paper, content: &[u8]) -> Done<Paper> {
    let mut at = Date::now();
    loop {
        let paper = make(at);
        at.0 += 1000;
        let record = path_of(root, &paper.id);
        let (folder, file) = paper_path(&paper.id, &paper.type_);
        let file = root.join(folder).join(file);
        let text = text_of(&paper.clone().into_record())?;
        let stem = stem_of(&paper);
        if names_in(record.parent().unwrap_or(root))?.iter().any(|name| name.starts_with(&stem)) {
            continue;
        }
        match create(&file, content) {
            Err(trouble) if trouble.is_taken() => continue,
            done => done?,
        }
        match create(&record, text.as_bytes()) {
            Ok(()) => return Ok(paper),
            Err(trouble) => {
                remove_if_there(&file)?;
                if !trouble.is_taken() {
                    return Err(trouble);
                }
            }
        }
    }
}

/// Milliseconds after which nothing more follows a new paper, and after which the app knows what was written here. It takes
/// about 200, and 450 with 3,000 entries.
pub const SETTLED: u64 = 1000;

/// Whether one of these was written a moment ago. The time in a paper doesn't tell, because that can be the one when its file
/// came into the inbox.
pub fn are_new<'a>(root: &Path, papers: impl IntoIterator<Item = &'a Paper>) -> bool {
    papers.into_iter().any(|paper| (now() - about(&path_of(root, &paper.id)).map_or(0.0, |about| written_at(&about))).abs() < SETTLED as f64)
}

/// Moves a file and gives back its new place. Never writes over another one: outside of the cars, a name that is taken gets a
/// number.
pub fn move_file(root: &Path, from: &str, to: &str) -> Done<String> {
    let content = patiently(|| read(&root.join(from)))?;
    let (folder, file) = to.rsplit_once('/').unwrap_or(("", to));
    let (stem, ending) = parted(file);
    if folder.starts_with(&format!("{REMOVED}/")) {
        make_folders(&root.join(REMOVED))?;
    }
    let mut number = 1;
    loop {
        let place = if number == 1 { to.to_owned() } else { format!("{folder}/{stem} ({number}){ending}") };
        number += 1;
        match create(&root.join(&place), &content) {
            Err(trouble) if trouble.is_taken() && !is_car_folder(folder) => continue,
            done => done?,
        }
        return match remove_file(root, from) {
            Ok(()) => Ok(place),
            Err(trouble) => {
                let _ = remove_file(root, &place);
                Err(trouble)
            }
        };
    }
}

/// Fails if it is gone, because then somebody else was faster. If two do it at the very same moment, Windows can tell both that
/// it worked.
pub fn remove_file(root: &Path, place: &str) -> Done<()> {
    remove(&root.join(place))
}

/// Where a deleted file waits, so that it can be taken back.
pub fn aside_of(place: &str) -> String {
    format!("{REMOVED}/{place}")
}
pub fn is_aside(place: &str) -> bool {
    place.strip_prefix(REMOVED).is_some_and(|rest| rest.starts_with('/'))
}
pub fn is_in_inbox(place: &str) -> bool {
    place.strip_prefix(INBOX).is_some_and(|rest| rest.starts_with('/'))
}

/// A file that can become a paper.
#[derive(Clone, Debug)]
pub struct NewFile {
    pub name: String,
    pub content: Vec<u8>,
    pub type_: String,
    /// The start of its SHA-256, by which it is known again.
    pub hash: String,
    /// Its place if it lies in the inbox. It is moved from there, and copied from anywhere else.
    pub from: Option<String>,
}

/// What can be kept, in words.
const KINDS: &[(&str, &str)] = &[
    ("image/jpeg", "photo"),
    ("image/png", "picture"),
    ("image/webp", "photo"),
    ("application/pdf", "PDF"),
    ("text/csv", "table"),
    ("text/plain", "text"),
    (XLSX, "spreadsheet"),
];
fn known_kind(type_: &str) -> Option<&'static str> {
    KINDS.iter().find(|(known, _)| *known == type_).map(|(_, kind)| *kind)
}
pub fn kind_of(type_: &str) -> &'static str {
    known_kind(type_).unwrap_or("file")
}

/// Reads a file and makes sure that it can be a paper, going by its content and not by its name.
pub fn read_file_at(path: &Path, from: Option<String>) -> Done<NewFile> {
    let name: String = path.file_name().unwrap_or_default().to_string_lossy().into();
    let read_it = || {
        let before = about(path)?;
        if !before.is_file() {
            return Err(format!("“{name}” is a folder. Give the files in it one by one.").into());
        }
        if before.len() as f64 > LARGEST as f64 {
            return Err(format!("“{name}” is larger than 50 MB, and Glovebox can’t keep it. Ask the owner for a smaller copy.").into());
        }
        if (now() - last_touched(path)?).abs() < STILL {
            sleep(Duration::from_millis(STILL as u64));
        }
        let content = patiently(|| read(path))?;
        let after = about(path)?;
        if after.len() != before.len() || written_at(&after) != written_at(&before) {
            return Err(format!("Another program is still writing “{name}”. Try again in a moment.").into());
        }
        let type_ = checked_type(&content, &name)?;
        Ok(NewFile { hash: hash_of(&content), name: name.clone(), content, type_, from })
    };
    read_it().map_err(in_words)
}
/// The start of the SHA-256, 32 signs of it.
pub fn hash_of(content: &[u8]) -> String {
    Sha256::digest(content).iter().take(16).map(|byte| format!("{byte:02x}")).collect()
}

/// The file of a paper as a new one, for another car.
pub fn file_of(root: &Path, paper: &Paper) -> Done<NewFile> {
    let Some(from) = place_of(root, paper)? else {
        let (folder, file) = paper_path(&paper.id, &paper.type_);
        return Err(format!("The file of this paper isn’t in the folder any more ({folder}/{file}), so nothing was changed. Tell the owner.").into());
    };
    Ok(NewFile {
        name: paper.name.clone().unwrap_or_else(|| from.rsplit('/').next().unwrap_or_default().into()),
        content: patiently(|| read(&root.join(&from)))?,
        type_: paper.type_.clone(),
        hash: paper.hash.clone(),
        from: Some(from),
    })
}

fn checked_type(content: &[u8], name: &str) -> Done<String> {
    if content.is_empty() {
        return Err(
            format!("“{name}” is empty. If somebody is scanning it right now, try again in a moment. Otherwise, it has to be scanned or saved again.").into()
        );
    }
    let type_ = type_of(content, name);
    if type_ == "locked" {
        return Err(format!("“{name}” is protected with a password. Ask the owner to save it without one.").into());
    }
    // Without this, a key or a settings file of another program would pass for a paper.
    if known_kind(type_).is_some() && (!type_.starts_with("text/") || re!(r"\.(txt|csv|tsv)$", "i").test(name)) {
        return Ok(type_.into());
    }
    if re!(r"^(image\/|text\/html|message\/)").test(type_) {
        return Err(format!("Only the app can open “{name}”. If the owner opens Glovebox, it files this by itself or asks them about it. Otherwise, ask them for a JPEG, a screenshot or a PDF of it.").into());
    }
    Err(format!("Glovebox can’t keep “{name}”. It takes photos, PDFs, spreadsheets (XLSX, CSV) and texts (TXT). If it is a paper about the car, ask the owner to print it to a PDF or to take a photo of it.").into())
}

/// What went wrong with a file, and what to do about it.
pub fn in_words(trouble: Trouble) -> Trouble {
    let name = without_vin(&trouble.name());
    if trouble.is_gone() {
        format!("“{name}” isn’t there any more, so nothing was changed. The app or somebody else may have filed it just now. get_papers has what is there.")
            .into()
    } else if trouble.is_held() || trouble.is_refused() {
        format!("Another program holds on to “{name}”, so nothing was changed. Ask the owner to close it there, and try again.").into()
    } else if trouble.is_full() {
        "The disk is full, so nothing was saved. Tell the owner.".into()
    } else {
        trouble
    }
}

/// '2.4 MB'
pub fn size_text(bytes: u64) -> String {
    if bytes < 1_000_000 {
        format!("{} KB", ((bytes as f64 / 1000.0).round() as u64).max(1))
    } else {
        format!("{} MB", glovebox_core::js::num::to_fixed(bytes as f64 / 1_000_000.0, 1))
    }
}

/// A place in the folder as a path of this computer.
pub fn path_at(root: &Path, place: &str) -> PathBuf {
    place.split('/').fold(root.to_path_buf(), |path, part| path.join(part))
}
pub fn is_at(root: &Path, place: &str) -> bool {
    is_there(&root.join(place))
}

#[test]
fn the_connector_sees_even_a_paper_that_just_came_in() -> Result<(), Box<dyn std::error::Error>> {
    let folder = tempfile::tempdir()?;
    let root = folder.path();
    assert!(read_inbox(root)?.is_empty());
    assert_eq!(path_at(root, "Inbox/Bill.txt").as_os_str(), root.join(INBOX).join("Bill.txt").as_os_str());
    create(&root.join(INBOX).join("scan.tmp"), b"")?;
    let path = root.join(INBOX).join("Bill.txt");
    create(&path, b"Bill")?;
    let on = day_of(Date(last_touched(&path)? as i64));
    assert_eq!(read_inbox(root)?, [Arrived { name: "Bill.txt".into(), size: 4, on }]);
    Ok(())
}
