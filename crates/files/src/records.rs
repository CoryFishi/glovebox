//! Records as files: '2008-pontiac-torrent/20261227T103000Z-work.json'

use crate::{
    Done, Trouble,
    files::{create, in_folder, names_in, read, remove_if_there, replace},
};
use glovebox_core::{
    js::{Date, json},
    records::{GloveboxRecord, Kept, Writer, changed, file_path, is_car_folder, is_record_file, new_note, parse_record},
};
use indexmap::IndexMap;
use serde_json::Value;
use std::{
    path::{Path, PathBuf},
    thread::sleep,
    time::Duration,
};

#[derive(Default, Debug)]
pub struct Contents {
    pub records: Vec<GloveboxRecord>,
    /// Where each record is, by its id. A sync program or a copied folder can leave one in several files.
    pub files: IndexMap<String, Vec<String>>,
    /// Files of Glovebox that can't be read, such as '2008-pontiac-torrent/plan.json'. A newer version may have written them,
    /// so nobody may replace them.
    pub unreadable: Vec<String>,
}

/// Reads every car's folder. Whatever else is in there is left alone.
pub fn read_folder(root: &Path) -> Done<Contents> {
    let mut found = Contents::default();
    for car in in_folder(root)?.into_iter().filter(|one| one.is_folder && is_car_folder(&one.name)) {
        let files: Vec<String> = names_in(&root.join(&car.name))?.into_iter().filter(|file| file.ends_with(".json")).collect();
        for (file, content) in files.iter().zip(read_all(&root.join(&car.name), &files)) {
            let place = format!("{}/{file}", car.name);
            let is_there = !matches!(content, Content::Gone);
            if let Some(record) = content.record() {
                found.files.entry(record.id().to_owned()).or_default().push(place);
                found.records.push(record);
            } else if is_there && is_record_file(file) {
                found.unreadable.push(place);
            }
        }
    }
    Ok(found)
}
/// Several at once, because a virus scanner looks at each of them first.
fn read_all(folder: &Path, files: &[String]) -> Vec<Content> {
    let hands = std::thread::available_parallelism().map_or(4, usize::from).min(8);
    if files.len() < 32 {
        return files.iter().map(|file| read_json(&folder.join(file))).collect();
    }
    std::thread::scope(|scope| {
        let parts: Vec<_> = files
            .chunks(files.len().div_ceil(hands))
            .map(|part| scope.spawn(move || part.iter().map(|file| read_json(&folder.join(file))).collect::<Vec<_>>()))
            .collect();
        parts.into_iter().flat_map(|part| part.join().expect("reading never gives up")).collect()
    })
}

#[derive(Debug)]
pub enum Content {
    Json(Value),
    Unreadable,
    Gone,
}
impl Content {
    pub fn record(self) -> Option<GloveboxRecord> {
        if let Self::Json(json) = self { parse_record(json) } else { None }
    }
}
/// Looks twice, because somebody may be in the middle of writing it.
pub fn read_json(path: &Path) -> Content {
    for attempt in [1, 2] {
        match read(path) {
            Err(trouble) if trouble.is_gone() => return Content::Gone,
            Ok(bytes) => {
                if let Ok(json) = serde_json::from_str(&String::from_utf8_lossy(&bytes)) {
                    return Content::Json(json);
                }
            }
            Err(_) => {}
        }
        if attempt == 1 {
            sleep(Duration::from_millis(100));
        }
    }
    Content::Unreadable
}

/// Where a record belongs.
pub fn path_of(root: &Path, id: &str) -> PathBuf {
    let (folder, file) = file_path(id);
    root.join(folder).join(file)
}

/// What nobody could read again must not get into the folder.
pub fn text_of(record: &GloveboxRecord) -> Done<String> {
    if serde_json::to_value(record).ok().and_then(parse_record).is_none() {
        return Err("This doesn’t fit into the log, so nothing was saved. Please check the values.".into());
    }
    Ok(format!("{}\n", json::pretty(record)))
}

/// Only remember the names, including those inside prices, due dates and plan jobs.
/// Values always come from the validated record, even on undo.
#[derive(Default)]
pub struct FieldOrder(Vec<(String, FieldOrder)>);

impl FieldOrder {
    pub fn new(names: &[&str]) -> Self {
        Self(names.iter().map(|name| (name.to_string(), Self::default())).collect())
    }
    fn of(value: &Value) -> Self {
        Self(value.as_object().into_iter().flatten().map(|(k, v)| (k.clone(), Self::of(v))).collect())
    }
    pub fn append(&mut self, change: &Value) {
        self.0.extend(Self::of(change).0);
    }
    fn apply(&self, value: &mut Value) {
        let Some(fields) = value.as_object_mut() else { return };
        let mut rest = std::mem::take(fields);
        for (key, nested) in &self.0 {
            if let Some(mut v) = rest.shift_remove(key) {
                nested.apply(&mut v);
                fields.insert(key.clone(), v);
            }
        }
        fields.extend(rest);
    }
}

fn text_in_order(record: &GloveboxRecord, order: &FieldOrder) -> Done<String> {
    if order.0.is_empty() {
        return text_of(record);
    }
    let mut value = serde_json::to_value(record).unwrap_or_default();
    order.apply(&mut value);
    let text = json::pretty(&value);
    if parse_record(value).is_none() {
        return Err("This doesn’t fit into the log, so nothing was saved. Please check the values.".into());
    }
    Ok(format!("{text}\n"))
}

/// Saves a new entry as a new file. Never replaces one: a second entry in the same second counts as one second later.
pub fn create_record<R: Clone + Into<GloveboxRecord>>(root: &Path, make: impl Fn(Date) -> R) -> Done<R> {
    create_in_order(root, make, &FieldOrder::default())
}
pub fn create_in_order<R: Clone + Into<GloveboxRecord>>(root: &Path, make: impl Fn(Date) -> R, order: &FieldOrder) -> Done<R> {
    let mut taken = None;
    let mut at = Date::now();
    loop {
        let made = make(at);
        let record: GloveboxRecord = made.clone().into();
        let path = path_of(root, record.id());
        if taken.as_ref() == Some(&path) {
            return Err(if read_json(&path).record().is_some() { JUST_CHANGED.into() } else { unreadable_text(record.id()).into() });
        }
        match create(&path, text_in_order(&record, order)?.as_bytes()) {
            Ok(()) => return Ok(made),
            Err(trouble) if trouble.is_taken() => taken = Some(path),
            Err(trouble) => return Err(trouble),
        }
        at.0 += 1000;
    }
}
pub fn add_note(root: &Path, car: &str, text: &str) -> Done<()> {
    create_record(root, |at| new_note(car, text, Writer::Claude, Some(at))).map(|_| ())
}

const JUST_CHANGED: &str = "This entry was changed or deleted in the meantime, by the owner or by another tool, so nothing was saved. Look at it again and see if this is still right.";

/// Why a file stays as it is, although something had to go into it.
fn unreadable_text(id: &str) -> String {
    let (folder, file) = file_path(id);
    format!("The file {folder}/{file} can’t be read, so Glovebox left it as it is. Another program may be holding on to it, or a newer Glovebox wrote it.")
}

pub fn change_record<K: Kept>(root: &Path, record: &K, change: impl FnOnce(&mut K)) -> Done<K> {
    let after = changed(record, change, None);
    replace_record(root, &record.clone().into_record(), &after.clone().into_record())?;
    Ok(after)
}
/// Puts another version of an entry in its place. Fails if it isn't there as it is known here.
pub fn replace_record(root: &Path, record: &GloveboxRecord, after: &GloveboxRecord) -> Done<()> {
    replace_in_order(root, record, after, &Value::Null)
}
pub fn replace_in_order(root: &Path, record: &GloveboxRecord, after: &GloveboxRecord, changes: &Value) -> Done<()> {
    let mut order = expect_known(root, record)?;
    order.append(changes);
    replace(&path_of(root, record.id()), text_in_order(after, &order)?.as_bytes())
}
/// Removes every file it is in, or an older version of it would come back.
pub fn remove_record(root: &Path, record: &GloveboxRecord) -> Done<FieldOrder> {
    let order = expect_known(root, record)?;
    for file in read_folder(root)?.files.get(record.id()).into_iter().flatten() {
        remove_if_there(&root.join(file))?;
    }
    Ok(order)
}
fn expect_known(root: &Path, record: &GloveboxRecord) -> Done<FieldOrder> {
    let content = read_json(&path_of(root, record.id()));
    let is_gone = matches!(content, Content::Gone);
    // It can still be in a file with another name.
    if is_gone && read_folder(root)?.files.contains_key(record.id()) {
        return Ok(FieldOrder::default());
    }
    let order = match &content {
        Content::Json(v) => FieldOrder::of(v),
        _ => FieldOrder::default(),
    };
    match content.record() {
        None if !is_gone => Err(unreadable_text(record.id()).into()),
        Some(there) if there.at() <= record.at() => Ok(order),
        _ => Err(Trouble::from(JUST_CHANGED)),
    }
}

#[test]
fn existing_nested_names_come_first_but_only_current_values_are_written() {
    use serde_json::json;
    let order = FieldOrder::of(&json!({"cost":{"currency":"USD","amount":1},"due":{"odometer":100}}));
    let mut current = json!({"due":{"on":"2030","odometer":200},"cost":{"amount":2,"currency":"EUR"}});
    order.apply(&mut current);
    assert_eq!(current.to_string(), r#"{"cost":{"currency":"EUR","amount":2},"due":{"odometer":200,"on":"2030"}}"#);
}

#[test]
fn a_deleted_note_cannot_return_from_a_sync_copy() -> Result<(), Box<dyn std::error::Error>> {
    let temp = tempfile::tempdir()?;
    let root = temp.path();
    let note = new_note("2008-pontiac-torrent", "Windows cleaned", Writer::Claude, None).into_record();
    let path = path_of(root, note.id());
    create(&path, text_of(&note)?.as_bytes())?;
    let copy = path.with_file_name("conflicting copy.json");
    std::fs::copy(&path, &copy)?;
    remove_record(root, &note)?;
    assert!(!path.exists() && !copy.exists());
    assert!(remove_record(root, &note).is_err());
    Ok(())
}
