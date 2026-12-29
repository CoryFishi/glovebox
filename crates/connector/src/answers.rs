//! What the tools say back: exactly what the folder has now, and what that changes for the car.
use crate::{
    filled_in::{about_entry, paper_keys},
    finding::key_of,
    garage::Found,
    papers::{Behind, pages_left_text},
};
use glovebox_core::{
    care::{Care, CareState, Scheduled, due_text, last_text},
    for_claude::entry_line,
    format::{Units, format_distance, format_guess},
    jobs::job_of,
    name::the_car,
    now::CarNow,
    records::{Entry, Work, only},
    suggestions::Suggestion,
    words::lower,
};
use glovebox_files::{Done, Trouble};
use serde_json::{Value, json};

macro_rules! when {
    ($condition:expr,$value:expr) => {
        if $condition { String::from($value) } else { String::new() }
    };
}
/// Paragraphs, without the ones that have nothing to say.
macro_rules! paragraphs {
 ($($part:expr),* $(,)?)=>{crate::answers::join([$(String::from($part)),*],"\n\n")};
}
pub fn join(parts: impl IntoIterator<Item = String>, separator: &str) -> String {
    parts.into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join(separator)
}
pub fn answer(text: String) -> Value {
    json!({"content": [{"type": "text", "text": text}]})
}
pub fn count(n: usize, one: &str, many: &str) -> String {
    format!("{n} {}", if n == 1 { one } else { many })
}
pub fn bullets(title: &str, lines: impl IntoIterator<Item = String>) -> String {
    let lines = lines.into_iter().map(|s| format!("- {s}")).collect::<Vec<_>>();
    when!(!lines.is_empty(), format!("{title}\n{}", lines.join("\n")))
}
/// A line for each, but only so many that nobody has to read a whole log.
pub fn list_of<T>(items: &[T], line: impl Fn(&T) -> String) -> Vec<String> {
    let mut lines = items.iter().take(20).map(line).collect::<Vec<_>>();
    if items.len() > 20 {
        lines.push(format!("and {} more", items.len() - 20));
    }
    lines
}
/// The entry as the log has it by now.
pub fn line_of(entry: &Entry, now: &CarNow, units: Units) -> String {
    entry_line(now.entries.iter().find(|e| e.id() == entry.id()).unwrap_or(entry), now, units)
}
pub fn saved_text(e: &Entry, after: &Found, behind: &[Behind]) -> String {
    paragraphs!(
        format!("Saved in the log of {}:\n- {}\n{}", the_car(&after.car.name), line_of(e, after, after.units), keys_of(e)),
        pages_left_text(behind, after)
    )
}
pub fn changed_text(e: &Entry, after: &Found) -> String {
    format!("Saved. The log now says:\n- {}\n{}", line_of(e, after, after.units), keys_of(e))
}
/// 'Key: 20261227T103000Z-work (paper 20261227T102900Z-paper)'
pub fn keys_of(e: &Entry) -> String {
    let papers = paper_keys(e);
    format!("Key: {}{}", key_of(e.id()), when!(!papers.is_empty(), format!(" ({papers})")))
}
/// Why nothing was saved, if the log has it already, and what to do about it.
pub fn there_already(what: &str, e: &Entry, now: &Found, ways: &str) -> Trouble {
    format!("Nothing was saved, because {what}:\n- {} ({})\n{ways}", entry_line(e, now, now.units), about_entry(e, now)).into()
}
pub fn same_paper(e: &Entry, now: &Found) -> Trouble {
    there_already(
        "this paper is already in the log, with",
        e,
        now,
        "Correct or complete that entry with change_entry. Only if the paper lists another visit besides this one, call this again with owner_confirmed.",
    )
}
/// Puts what has the same to say into one line.
pub fn together(said: impl IntoIterator<Item = (String, String)>) -> Vec<(String, String)> {
    let mut groups: Vec<(String, String)> = vec![];
    for (name, what) in said {
        if let Some((names, _)) = groups.iter_mut().find(|(_, w)| *w == what) {
            names.push_str(", ");
            names.push_str(&lower(&name));
        } else {
            groups.push((name, what));
        }
    }
    groups
}
pub fn unique<T: PartialEq>(items: impl IntoIterator<Item = T>) -> Vec<T> {
    let mut out = vec![];
    for i in items {
        if !out.contains(&i) {
            out.push(i);
        }
    }
    out
}
/// What is different after something was written. The plan is told for the jobs it was about in any case.
pub fn effect_text(before: &CarNow, after: &CarNow, units: Units, jobs: &[String]) -> String {
    let (a, b) = (&before.care, &after.care);
    let about = jobs
        .iter()
        .filter(|id| item_of(a, id).is_some() || item_of(b, id).is_some() || only::<Work>(&after.entries).iter().any(|w| w.jobs.contains(id)))
        .map(String::as_str)
        .collect::<Vec<_>>();
    let others = b.items.iter().filter(|item| !jobs.iter().any(|j| j == item.job.id) && has_moved(item, a, b, units)).map(|i| i.job.id).collect::<Vec<_>>();
    let lines_for = |ids: Vec<&str>| {
        together(ids.into_iter().map(|id| (job_of(id).map_or(id, |j| j.name).to_owned(), job_change(id, a, b, units))))
            .into_iter()
            .map(|(names, what)| format!("{names}: {what}"))
            .collect::<Vec<_>>()
    };
    let mut lines = vec![];
    let mileage = |care: &Care| {
        care.mileage.now.map_or_else(
            || "not known".into(),
            |km| if care.mileage.stands.iter().any(|s| s.on == care.today) { format_distance(km, units) } else { format!("about {}", format_guess(km, units)) },
        )
    };
    let (was, now) = (mileage(a), mileage(b));
    if was != now {
        lines.push(format!("Mileage today: {now} (before: {was})"));
    }
    lines.extend(lines_for(about));
    let more = lines_for(others);
    lines.extend(more.iter().take(5).cloned());
    if more.len() > 5 {
        lines.push("More has moved in the care plan. get_care_plan has all of it.".into());
    }
    lines.extend(suggestion_changes(&before.suggestions, &after.suggestions));
    if lines.is_empty() { "Nothing else changes: the same things are due and suggested as before.".into() } else { bullets("What this changes:", lines) }
}
/// The same for every car that entries were written or deleted for. A paper alone changes nothing.
pub fn effects_text(before: &Found, after: &Found, entries: &[Entry]) -> Done<String> {
    let cars = unique(entries.iter().map(Entry::car));
    let mut lines = vec![];
    for &car in &cars {
        let jobs = unique(
            entries
                .iter()
                .filter_map(|e| {
                    if let Entry::Work(w) = e
                        && w.car == car
                    {
                        Some(w.jobs.clone())
                    } else {
                        None
                    }
                })
                .flatten(),
        );
        let (was, now) = (before.cars_now(car)?, after.cars_now(car)?);
        lines.push(format!("{}{}", when!(cars.len() > 1, format!("{}. ", now.car.name)), effect_text(&was, &now, after.units, &jobs)));
    }
    Ok(lines.join("\n\n"))
}
fn item_of<'a>(care: &'a Care, id: &str) -> Option<&'a Scheduled> {
    care.items.iter().find(|i| i.job.id == id).map(|i| &**i)
}
/// With every new mileage, all dates in the plan move a little. Only another state or interval is worth a line.
fn has_moved(item: &Scheduled, before: &Care, after: &Care, units: Units) -> bool {
    item_of(before, item.job.id)
        .is_none_or(|was| was.state != item.state || (was.every != item.every && when_text(was, before, units) != when_text(item, after, units)))
}
/// 'next in Aug 2027, or when the car asks (before: the car has asked since Dec 18, 2026)'
fn job_change(id: &str, before: &Care, after: &Care, units: Units) -> String {
    let was = item_of(before, id);
    let Some(item) = item_of(after, id) else {
        return if was.is_some() { "no longer in the care plan" } else { "kept in the log, but not counted in the care plan" }.into();
    };
    let then = was.map(|i| when_text(i, before, units));
    let now = when_text(item, after, units);
    if then.as_deref() != Some(&now) {
        return format!("{now} (before: {})", then.as_deref().unwrap_or("not in the plan"));
    }
    let why = last_text(item, units)
        .map(|last| if item.asked.is_some() { format!(", because that is after the last time in the log ({last})") } else { format!(", counted from {last}") })
        .unwrap_or_default();
    format!("still {now}{why}")
}
fn when_text(item: &Scheduled, care: &Care, units: Units) -> String {
    let due = lower(&due_text(item, care, units));
    if item.state != CareState::Later || item.with_oil {
        return due;
    }
    format!("next {}{due}", if due.starts_with("at ") { "" } else { "in " })
}
fn suggestion_changes(before: &[Suggestion], after: &[Suggestion]) -> Vec<String> {
    let gone = before.iter().filter(|s| !after.iter().any(|o| s.title == o.title)).map(|s| format!("“{}”", s.title)).collect::<Vec<_>>();
    let mut lines = vec![];
    if !gone.is_empty() {
        lines.push(format!("No longer suggested: {}", gone.join(", ")));
    }
    lines.extend(
        together(after.iter().filter(|s| !before.iter().any(|o| s.title == o.title)).map(|s| (format!("“{}”", s.title), s.why.clone())))
            .into_iter()
            .map(|(titles, why)| format!("Now suggested: {titles}. {why}")),
    );
    lines
}
