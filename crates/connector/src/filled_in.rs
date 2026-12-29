//! What the app has filled in from papers by itself, and what wasn't clear on them.
use crate::finding::key_of;
use glovebox_core::{
    days::{day_of, format_on},
    now::CarNow,
    records::{Entry, Paper, Writer, came_in, papers_in},
    vin::without_vin,
    words::listed,
};

/// Whether the app made this from a paper and the owner had no hand in it yet.
/// If the owner wrote it and added the paper later, it is still theirs.
pub fn is_from_app(entry: &Entry, now: &CarNow) -> bool {
    if entry.by() != Some(Writer::Owner) || entry.auto().is_none_or(|a| a.touched == Some(true)) {
        return false;
    }
    let papers = now.papers.iter().filter(|p| papers_in(entry).contains(&p.id));
    // The app gives the rows of a list one second each.
    let rows: usize = papers.clone().map(|p| entries_from(p, now).len()).sum();
    let first = papers.filter_map(|p| came_in(&p.id)).map(|d| d.0).min();
    came_in(entry.id()).zip(first).is_some_and(|(made, first)| made.0 >= first - (rows as i64 + 60) * 1000)
}
pub fn entries_from(p: &Paper, now: &CarNow) -> Vec<Entry> {
    now.entries.iter().filter(|e| papers_in(e).contains(&p.id)).cloned().collect()
}
/// '“invoice.pdf” (key 20261227T102900Z-paper)'
pub fn called_in(p: &Paper) -> String {
    let key = key_of(&p.id);
    p.name.as_deref().filter(|s| !s.is_empty()).map_or_else(|| key.into(), |name| format!("“{}” (key {key})", without_vin(name)))
}
/// 'Dec 27, 2026', when a paper came in.
pub fn came_on(p: &Paper) -> String {
    came_in(&p.id).map(|d| format_on(&day_of(d))).unwrap_or_default()
}
/// What wasn't clear on the paper, as the record calls it.
pub fn unsure_of(e: &Entry) -> &[String] {
    e.auto().and_then(|a| a.unsure.as_deref()).unwrap_or_default()
}
/// The same in words: 'the mileage (left out)'.
pub fn unclear_in(e: &Entry, fields: &[String]) -> Vec<String> {
    let entry = serde_json::json!(e);
    fields
        .iter()
        .map(|field| {
            // What the app calls a field, in words.
            let name = match field.as_str() {
                "on" => "the day",
                "odometer" => "the mileage",
                "jobs" => "whether that is all that was done",
                "title" => "what was done",
                "doneBy" => "who did it",
                "shop" => "the shop",
                "cost" => "the cost",
                "parts" => "the parts",
                "text" => "the text",
                "liters" => "the amount of fuel",
                "full" => "whether the tank was full",
                "job" => "which job it is",
                "due" => "when it is due",
                other => other,
            };
            format!("{name}{}", if entry.get(field).is_none() { " (left out)" } else { "" })
        })
        .collect()
}
/// What to know about an entry apart from what it says: 'key 20261227T103000Z-work, paper 20261227T102900Z-paper, filled in by the app, not clear on its paper: the cost (left out)'
pub fn about_entry(e: &Entry, now: &CarNow) -> String {
    let mut parts = vec![format!("key {}", key_of(e.id())), paper_keys(e)];
    if is_from_app(e, now) {
        parts.push("filled in by the app".into());
    }
    if !unsure_of(e).is_empty() {
        parts.push(format!("not clear on its paper: {}", listed(&unclear_in(e, unsure_of(e)))));
    }
    parts.retain(|s| !s.is_empty());
    parts.join(", ")
}
/// 'paper 20261227T102900Z-paper'
pub fn paper_keys(e: &Entry) -> String {
    let keys = papers_in(e).iter().map(|id| key_of(id)).collect::<Vec<_>>();
    if keys.is_empty() {
        return String::new();
    }
    format!("paper{} {}", if keys.len() > 1 { "s" } else { "" }, listed(&keys))
}
