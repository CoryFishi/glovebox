//! What a tool writes with. Everything it adds is signed by Claude, and every step can be taken back.
use crate::vin::without_vins;
use glovebox_core::{
    js::text,
    records::{Entry, GloveboxRecord as Record, INBOX, Kind, Paper, Writer, changed_entry, from_filled, new_entry, new_entry_of, paper_path},
    same::Same,
    versions::taken_back,
};
use glovebox_files::{
    Done,
    papers::{NewFile, aside_of, create_paper, move_file, place_of, remove_file},
    records::{change_record, create_in_order, remove_record, replace_in_order, replace_record},
};
use serde_json::{Value, json};
use std::path::Path;

pub struct Pen<'a> {
    pub root: &'a Path,
    pub car: &'a str,
    pub steps: &'a mut Vec<Step>,
}
/// One thing that was written. Without before the record is new, and without after it is gone.
#[derive(Default)]
pub struct Step {
    pub before: Option<Record>,
    pub after: Option<Record>,
    pub file: Option<Moved>,
    /// The field order to restore when undoing a deletion.
    removed_order: Vec<String>,
}
/// Without from, it was copied from somewhere else on the computer.
pub struct Moved {
    pub from: Option<String>,
    pub to: String,
}
const LONGEST_NAME: isize = 200;
const INVALID: &str = "This doesn’t fit into the log, so nothing was saved. Please check the values.";

impl Pen<'_> {
    pub fn add(&mut self, kind: Kind, mut filled: Value) -> Done<Entry> {
        // Only the plan has no writer.
        if kind != Kind::Plan && filled.get("by").is_none() {
            filled["by"] = "claude".into();
        }
        without_vins(&mut filled);
        let mut order = ["version", "kind", "id", "at", "car", "by"].map(String::from).to_vec();
        if let Some(fields) = filled.as_object() {
            order.extend(fields.keys().cloned());
        }
        let entry = from_filled(kind, filled).map_err(|_| INVALID)?;
        let after = create_in_order(self.root, |at| new_entry_of(self.car, &entry, Some(at)), &order)?;
        self.steps.push(Step { after: Some(after.clone().into()), ..Step::default() });
        Ok(after)
    }

    pub fn change(&mut self, entry: &Entry, mut changes: Value) -> Done<Entry> {
        without_vins(&mut changes);
        let one = with_fields(entry, &changes)?;
        let after = changed_entry(entry, |_| one, None);
        let before = entry.clone().into();
        let record = after.clone().into();
        replace_in_order(self.root, &before, &record, &changes)?;
        self.steps.push(Step { before: Some(before), after: Some(record), ..Step::default() });
        Ok(after)
    }

    pub fn paper(&mut self, one: &Same<Paper>, change: impl FnOnce(&mut Paper)) -> Done<Paper> {
        let after = change_record(self.root, &**one, change)?;
        self.steps.push(Step { before: Some(one.clone().into()), after: Some(Record::Paper(after.clone().into())), ..Step::default() });
        Ok(after)
    }

    /// The file of a paper goes to where it can be taken back from.
    pub fn remove(&mut self, record: Record) -> Done<()> {
        let from = if let Record::Paper(p) = &record { place_of(self.root, p)? } else { None };
        let file = if let Some(from) = from { Some(Moved { to: move_file(self.root, &from, &aside_of(&from))?, from: Some(from) }) } else { None };
        let removed_order = with_file(self.root, file.as_ref(), || remove_record(self.root, &record))?;
        self.steps.push(Step { before: Some(record), after: None, file, removed_order });
        Ok(())
    }

    /// Makes a paper from a file. about is what is known about it already.
    pub fn keep(&mut self, file: &NewFile, about: impl Fn(&mut Paper)) -> Done<Paper> {
        let mut paper = Paper {
            by: Writer::Claude,
            name: Some(text::slice(&glovebox_core::vin::without_vin(&file.name), -LONGEST_NAME, None).into()),
            type_: file.type_.clone(),
            hash: file.hash.clone(),
            ..Paper::default()
        };
        about(&mut paper);
        if let Some(name) = &mut paper.name {
            *name = glovebox_core::vin::without_vin(name);
        }
        let after = create_paper(self.root, |at| new_entry(self.car, paper.clone(), Some(at)), &file.content)?;
        let (folder, name) = paper_path(&after.id, &after.type_);
        let to = format!("{folder}/{name}");
        self.steps.push(Step { after: Some(Record::Paper(after.clone().into())), file: Some(Moved { from: None, to }), ..Step::default() });
        // Whoever finds it gone has to give up the paper again.
        if let Some(from) = &file.from {
            remove_file(self.root, from)?;
            if let Some(moved) = self.steps.last_mut().and_then(|s| s.file.as_mut()) {
                moved.from = Some(from.clone());
            }
        }
        Ok(after)
    }
    /// Puts a file from the inbox away without making a paper from it.
    pub fn drop_file(&mut self, name: &str) -> Done<()> {
        let from = format!("{INBOX}/{name}");
        let to = move_file(self.root, &from, &aside_of(&from))?;
        self.steps.push(Step { file: Some(Moved { from: Some(from), to }), ..Step::default() });
        Ok(())
    }
}

/// A null in a patch empties the field. A field that isn't named stays as it was.
pub fn with_fields(entry: &Entry, changes: &Value) -> Done<Entry> {
    let mut record = json!(entry);
    if let Some(fields) = record.as_object_mut() {
        for (name, v) in changes.as_object().into_iter().flatten() {
            if v.is_null() {
                fields.shift_remove(name);
            } else {
                fields.insert(name.clone(), v.clone());
            }
        }
    }
    Ok(serde_json::from_value(record).map_err(|_| INVALID)?)
}

/// Takes one step back. What comes out is a step as well, so that this can be taken back too.
pub fn opposite(root: &Path, step: &Step) -> Done<Step> {
    let file = if let Some(moved) = &step.file {
        let to = moved.from.clone().unwrap_or_else(|| aside_of(&moved.to));
        Some(Moved { from: Some(moved.to.clone()), to: move_file(root, &moved.to, &to)? })
    } else {
        None
    };
    let mut removed_order = vec![];
    let restored = with_file(root, file.as_ref(), || match (&step.before, &step.after) {
        (Some(before), Some(after)) => {
            let restored = taken_back(after, before, after);
            replace_record(root, after, &restored)?;
            Ok(Some(restored))
        }
        (None, Some(after)) => {
            removed_order = remove_record(root, after)?;
            Ok(None)
        }
        (Some(before), None) => create_in_order(root, |_| before.clone(), &step.removed_order).map(Some),
        (None, None) => Ok(None),
    })?;
    Ok(Step { before: step.after.clone(), after: restored, file, removed_order })
}
/// A file moves before its record is written. If that can't be done, the file goes back.
fn with_file<T>(root: &Path, file: Option<&Moved>, write: impl FnOnce() -> Done<T>) -> Done<T> {
    let result = write();
    if result.is_err()
        && let Some(Moved { from: Some(from), to }) = file
    {
        move_file(root, to, from)?;
    }
    result
}
