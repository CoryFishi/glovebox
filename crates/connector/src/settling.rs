//! What work does to the problems in the log and to the shopping list.
use crate::{answers::join, finding::key_of, garage::Found, pen::Pen, problems::pick_problem};
use glovebox_core::{
    days::{format_on, last_day_of},
    finder::{
        bought::{Paid, settled_items},
        last::{Logged, pieces_of},
    },
    fixes::noticed_after,
    js::text,
    logbook::name_of,
    papers::file_paper::open_without,
    records::{Entry, Kind, Todo, Work},
    same::Same,
    words::first_line,
};
use glovebox_files::Done;
use serde_json::json;

/// One that is over already has to be named by its key, because an open one can have the same name.
pub fn problem_for(wanted: &str, on: &str, now: &Found) -> Done<String> {
    let problem = match now.entries.iter().find(|e| e.kind() == Kind::Noticed && key_of(e.id()) == text::trim(wanted)) {
        Some(e) => e.clone(),
        None => pick_problem(wanted, now, false)?,
    };
    if let Entry::Noticed(n) = &problem
        && n.on > last_day_of(on)
    {
        return Err(format!(
            "“{}” began on {}, after this work, so this can’t have fixed it. Check the day, or leave it out of fixes.",
            name_of(n),
            format_on(&n.on)
        )
        .into());
    }
    Ok(problem.id().into())
}
/// Closes the problems that work has fixed, and opens those again that it no longer fixes, by the same rules as the page.
pub fn settle(now: &Found, pen: &mut Pen, before: Option<&Work>, after: &Work) -> Done<Vec<Entry>> {
    let mut changes = vec![];
    for one in noticed_after(&now.entries, before, Some(after)) {
        if let Some(problem) = now.entries.iter().find(|e| e.kind() == Kind::Noticed && e.id() == one.id) {
            changes.push(pen.change(problem, json!({"over": one.over}))?);
        }
    }
    Ok(changes)
}
/// Opens the problems and reminders again that only these entries had settled.
pub fn reopen(gone: &[Entry], others: &[Entry], now: &glovebox_core::now::CarNow, pen: &mut Pen) -> Done<Vec<Entry>> {
    let mut changes = vec![];
    for changed in open_without(gone, others, now) {
        if let Some(entry) = others.iter().find(|e| e.id() == changed.id()) {
            match entry {
                Entry::Todo(_) => changes.push(pen.change(entry, json!({"done": null}))?),
                Entry::Noticed(_) => changes.push(pen.change(entry, json!({"over": null}))?),
                _ => {}
            }
        }
    }
    Ok(changes)
}
/// Ticks off what stood on the shopping list for this work, by the same rules as the page.
pub fn settle_shopping(work: &Work, now: &Found, pen: &mut Pen) -> Done<Vec<Same<Todo>>> {
    let paid = Paid { lines: pieces_of(work.parts.as_deref().unwrap_or_default()), jobs: work.jobs.clone(), on: work.on.clone(), done: true };
    let logged = Logged { entries: now.entries.clone(), looks: now.looks.clone(), care: (&now.care).into() };
    let mut ticked = vec![];
    for one in settled_items(&paid, &logged) {
        let Some(item @ Entry::Todo(t)) = now.entries.iter().find(|e| e.id() == one.id) else { continue };
        let after = pen.change(item, json!({"done": one.done, "buy": one.buy}))?;
        if t.done.is_none()
            && let Entry::Todo(todo) = after
        {
            ticked.push(todo);
        }
    }
    Ok(ticked)
}
/// 'Closed as fixed: “Squeals when braking”.'
pub fn settled_text(changes: &[Entry]) -> String {
    let mut closed = vec![];
    let mut open = vec![];
    for e in changes {
        let (done, name) = match e {
            Entry::Todo(t) => (t.done.is_some(), first_line(Some(&t.text))),
            Entry::Noticed(n) => (n.over.is_some(), name_of(n)),
            _ => continue,
        };
        (if done { &mut closed } else { &mut open }).push(format!("“{name}”"));
    }
    join(
        [when!(!closed.is_empty(), format!("Closed as fixed: {}.", closed.join(", "))), when!(!open.is_empty(), format!("Open again: {}.", open.join(", ")))],
        " ",
    )
}
