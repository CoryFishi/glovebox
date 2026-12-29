//! The tools that take something out of the folder again.
use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![
        tool(
            "delete_entry",
            "Delete an entry or a paper",
            "Deletes an entry that Claude logged or that Glovebox filled in from a paper, because it is wrong or the owner doesn’t want it. To correct it, use change_entry instead. Its paper stays and waits for another entry, and a problem that it fixed is open again. The owner’s own entries can only be deleted in Glovebox. Also deletes a paper without an entry or a file in the inbox, but only if the owner says so or if there is another one just like it. Returns what was deleted.",
            Replaces,
            &["key"],
            json!({
                "car": car(),
                "key": described(words(1000), "The key of the entry or the paper, or the name of a file in the inbox")
            }),
        ),
        tool(
            "undo",
            "Take back a change",
            "Takes back the last call that wrote something with this key, together with everything else that call changed, such as a problem it closed or a paper it filed. Use it when the owner didn’t want it after all, also for what has no other way back: a cause ruled out, a problem closed, a to-do ticked off, a paper deleted or moved, a change to the care plan. Using it again takes back the call before that. It only reaches back to when this server was started, which is usually the beginning of this conversation.",
            Replaces,
            &["key"],
            json!({
                "key": described(words(1000), "The key from the answer of the call, such as “20261227T101112Z-work”, or “plan” for the care plan. For a file from the inbox, its name.")
            }),
        ),
    ]
}

use crate::{
    answers::*,
    correcting::{is_open_to_claude, written_entry},
    filled_in::{about_entry, called_in, entries_from, paper_keys},
    finding::key_of,
    garage::{Found, Garage, Tell, say},
    papers::{Meant, about_in, car_of, keys_at, meant_by},
    pen::{Pen, Step},
    pending::open_without_its,
    settling::{reopen, settled_text},
};
use glovebox_core::{
    for_claude::entry_line,
    papers::stack::stack_of,
    records::{Entry, GloveboxRecord as Record, Kind, Paper, is_inbox, papers_in},
    same::Same,
    words::listed,
};
use glovebox_files::{Done, papers::is_aside};
const COPIED: &str = "If Glovebox is open in a browser, it may have a copy of this already and bring it back. Then the owner has to delete it there.";
pub fn undo(key: &str, g: &mut Garage) -> Done<String> {
    let Some((before, after, steps)) = g.undo(key)? else {
        return Err(format!("Nothing with the key {key} was written since this server was started, so there is nothing to take back. delete_entry removes older entries that Claude logged.").into());
    };
    let mut lines = vec![];
    for step in &steps {
        let text = step_text(step, &before, &after)?;
        if !text.is_empty() {
            lines.push(format!("- {text}"));
        }
    }
    let entries = steps.iter().flat_map(|s| s.before.iter().chain(&s.after)).filter_map(Record::entry).cloned().collect::<Vec<_>>();
    Ok(paragraphs!(
        format!("Taken back:\n{}", lines.join("\n")),
        effects_text(&before, &after, &entries)?,
        when!(g.copied && steps.iter().any(|s| s.before.is_some() && s.after.is_none()), COPIED)
    ))
}
pub fn delete_one(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let key = a.s("key");
    if !now.entries.iter().any(|e| [key_of(e.id()), e.id()].contains(&key))
        && let Ok((meant, _)) = meant_by(key, &now.all)
    {
        match meant {
            Meant::Paper(p) => return delete_paper(p, now, pen),
            Meant::File { from: Some(from), .. } => {
                let name = from.strip_prefix("Inbox/").unwrap_or(&from);
                pen.drop_file(name)?;
                return say(format!("Took “{name}” out of the inbox. If that was wrong, undo with this name brings it back."));
            }
            Meant::File { .. } => return Err("This file isn’t in Glovebox, so it stays where it is.".into()),
        }
    }
    let entry = written_entry(key, now, "delete")?;
    if !is_open_to_claude(&entry, now) {
        return Err("The owner wrote this entry, so only they can delete it, in Glovebox.".into());
    }
    let open = open_without_its(&entry, now, &about_in(now))?;
    pen.remove(entry.clone().into())?;
    for p in &now.papers {
        if let Some(left) = open.get(&p.id) {
            pen.paper(p, |p| p.open = Some(left.clone()))?;
        }
    }
    let others = now.entries.iter().filter(|e| **e != entry).cloned().collect::<Vec<_>>();
    let changes = reopen(std::slice::from_ref(&entry), &others, now, pen)?;
    Ok(Box::new(move |before, after| {
        let jobs = if let Entry::Work(w) = &entry { w.jobs.as_slice() } else { &[] };
        Ok(paragraphs!(
            format!("Deleted:\n- {}", entry_line(&entry, before, before.units)),
            waits_text(&entry, before, after),
            settled_text(&changes),
            effect_text(before, after, after.units, jobs),
            when!(before.copied, COPIED)
        ))
    }))
}
/// Of several receipts in a file, only the one that it was about.
fn waits_text(e: &Entry, before: &Found, after: &Found) -> String {
    let its = after.waiting.iter().filter(|p| papers_in(e).contains(&p.id)).collect::<Vec<_>>();
    let mut parts = vec![];
    for p in &its {
        let had = before.papers.iter().find(|o| o.id == p.id).and_then(|o| o.open.as_deref()).unwrap_or_default();
        let places = p.open.iter().flatten().filter(|n| !had.contains(n)).copied().collect::<Vec<_>>();
        parts.extend(keys_at(p, &places));
    }
    if !parts.is_empty() {
        return format!(
            "The receipt that it was made from has no entry now: {}. If the owner doesn’t want it either, keep it without an entry with change_paper.",
            listed(&parts)
        );
    }
    when!(
        !its.is_empty(),
        format!(
            "Its {} {} still there and has no entry now. If the owner doesn’t want it either, delete it by its key as well.",
            paper_keys(e),
            if its.len() > 1 { "are" } else { "is" }
        )
    )
}
fn delete_paper(p: Same<Paper>, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let its = now.cars_now(&p.car)?;
    let entries = entries_from(&p, &its);
    if !entries.is_empty() {
        let lines = entries.iter().take(5).map(|e| format!("- {} ({})", entry_line(e, &its, now.units), about_entry(e, &its))).collect::<Vec<_>>().join("\n");
        return Err(format!("Nothing was deleted, because this paper is behind something in the log:\n{lines}\nIf that is wrong as well, delete it first. If only the paper doesn’t belong there, take it off with change_entry (clear: papers).").into());
    }
    let others = stack_of(&p, &its.papers).iter().filter(|one| one.id != p.id).map(|one| key_of(&one.id).to_owned()).collect::<Vec<_>>();
    pen.remove(p.clone().into())?;
    say(paragraphs!(
        format!("Deleted the paper {}. If that was wrong, undo with this key brings it back.", called_in(&p)),
        when!(!others.is_empty(), format!("Its other pages are papers of their own and still there: {}.", listed(&others))),
        when!(now.copied, COPIED)
    ))
}
/// Nothing to say about the new copy of a paper that is back with its old car.
fn step_text(s: &Step, was: &Found, now: &Found) -> Done<String> {
    let to = s.file.as_ref().map(|f| f.to.as_str());
    let back = || format!("“{}” is back in the inbox", to.and_then(|s| s.rsplit('/').next()).unwrap_or_default());
    let Some(r) = s.after.as_ref().or(s.before.as_ref()) else { return Ok(back()) };
    let restored = s.after.is_some();
    let changed = s.before.is_some();
    if r.kind() == Kind::Plan {
        return Ok(
            if restored { "The care plan is as it was before" } else { "What was decided about the care plan is gone, so it goes by the manual again" }.into()
        );
    }
    if let Record::Entry(e) = r {
        return Ok(if restored {
            format!("{}: {}", if changed { "As it was before" } else { "Back in the log" }, line_of(e, &now.cars_now(e.car())?, now.units))
        } else {
            format!("No longer in the log: {}", entry_line(e, &was.cars_now(e.car())?, was.units))
        });
    }
    let Record::Paper(p) = r else { return Ok(String::new()) };
    if restored {
        return Ok(format!(
            "The paper {} is {}",
            called_in(p),
            if changed { "as it was before".into() } else { format!("back with the {}", car_of(p, &now.all).as_ref().map_or(&p.car, |c| &c.name)) }
        ));
    }
    if to.and_then(|s| s.split('/').next()).is_some_and(is_inbox) {
        return Ok(back());
    }
    Ok(when!(to.is_none_or(is_aside), format!("The paper {} is gone again. The file it was copied from is still where it was", called_in(p))))
}
