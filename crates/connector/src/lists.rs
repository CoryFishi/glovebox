//! The tools for the to-do list and for notes.
use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![
        tool(
            "add_to_do",
            "Put something on the to-do list",
            "Puts something that still has to be done on the car’s list, for example advice from a shop or an appointment. The app shows the list as reminders and brings each one up when it is due. Only for what the owner wants to be reminded of. What the care plan counts anyway, such as the next oil change, doesn’t need it, and something to buy belongs on the shopping list (add_to_shopping_list). Returns the entry and its key.",
            Adds,
            &["text"],
            json!({
                "car": car(),
                "text": described(words(500), "What there is to do, short enough for a list"),
                "job": described(job(), "If it is one of the known jobs"),
                "due_on": described(day(), "By when, as 2026-12-27, 2026-12 or 2026"),
                "due_miles": described(json!({"type": "number", "minimum": 0, "maximum": 2000000}), "What the odometer will show when it is due, in miles. Not how many miles from now."),
                "due_km": described(json!({"type": "number", "minimum": 0, "maximum": 2000000}), "The same in kilometers, instead of miles"),
                "papers": papers()
            }),
        ),
        tool(
            "finish_to_do",
            "Tick off a to-do",
            "Ticks off something on the car’s to-do list that is done, or something on its shopping list that was bought. If it was work on the car, log that with log_work as well, because the care plan only counts work in the log.",
            Changes,
            &["to_do"],
            json!({
                "car": car(),
                "to_do": described(words(500), "The to-do, by its key or a few of its words"),
                "on": described(day(), "The day it was done, as 2026-12-27. Without it, today counts.")
            }),
        ),
        tool(
            "add_note",
            "Add a note",
            "Saves a note in the car’s log, such as a conclusion from this conversation that is worth knowing next time, or something about the car that fits nowhere else. Only for what the owner said or agreed to keep. For work, problems, fuel, mileage and plans, use the tool for that, because Glovebox can only count with those. Returns the note and its key.",
            Adds,
            &["text"],
            json!({
                "car": car(),
                "text": described(words(2000), "Clear enough to be understood in a year. Say how sure it is if it is a conclusion."),
                "papers": papers()
            }),
        ),
    ]
}

use crate::{
    answers::*,
    finding::{key_of, pick},
    garage::{Found, Tell},
    papers::{attach_text, keep_all, papers_for},
    pen::Pen,
};
use glovebox_core::{
    care::CareState,
    for_claude::{entry_line, in_one_line},
    jobs::job_of,
    js::text,
    records::{Entry, Kind, Todo, Work, only},
    words::{first_line, lower},
};
use glovebox_files::Done;
pub fn add_note(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let behind = papers_for(a, &json!({"kind": "note"}), now)?;
    let papers = keep_all(&behind, pen)?;
    let entry = pen.add(Kind::Note, json!({"text": a.s("text"), "papers": papers}))?;
    Ok(Box::new(move |_, after| Ok(saved_text(&entry, after, &behind))))
}
pub fn add_to_do(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let due = a.due(now)?;
    let words = a.s("text");
    let job = a.get("job");
    let known = only::<Todo>(&now.entries)
        .into_iter()
        .find(|t| t.done.is_none() && [text::trim(&t.text), &first_line(Some(&t.text))].iter().any(|s| s.to_lowercase() == words.to_lowercase()));
    let behind = papers_for(a, &json!({"kind": "to-do", "text": words, "job": job}), now)?;
    if let Some(t) = known {
        return Ok(Box::new(move |_, after| {
            Ok(paragraphs!(
                format!("This is on the list already, so nothing was saved:\n- {}\nKey: {}", entry_line(&t.clone().into(), after, after.units), key_of(&t.id)),
                attach_text(&behind)
            ))
        }));
    }
    let papers = keep_all(&behind, pen)?;
    let entry = pen.add(Kind::ToDo, json!({"text": words, "job": job, "due": due, "papers": papers}))?;
    let planned = job
        .filter(|id| is_planned(id, now))
        .map(|id| format!("The care plan counts “{}” by itself too, so it can come up twice.", lower(job_of(id).map_or(words, |j| j.name))))
        .unwrap_or_default();
    Ok(Box::new(move |before, after| Ok(paragraphs!(saved_text(&entry, after, &behind), planned, effect_text(before, after, after.units, &[])))))
}
fn is_planned(job: &str, now: &Found) -> bool {
    now.care.items.iter().any(|i| i.job.id == job && i.state != CareState::Off)
}
pub fn finish_to_do(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let todos = only::<Todo>(&now.entries).into_iter().filter(|t| t.done.is_none()).map(Entry::from).collect::<Vec<_>>();
    let todo = pick(a.s("to_do"), &todos, |one| in_one_line(one.text().unwrap_or_default()), "open to-do")?;
    let done = a.get("on").unwrap_or(&now.care.today).to_owned();
    check(now, Some(&done), None, &[], &[], false, None)?;
    pen.change(&todo, json!({"done": done}))?;
    Ok(Box::new(move |before, after| Ok(paragraphs!(changed_text(&todo, after), effect_text(before, after, after.units, &[]), unlogged(&todo, &done, after)))))
}
/// Ticking it off doesn't tell the plan that the job was done.
fn unlogged(todo: &Entry, done: &str, now: &Found) -> String {
    let Entry::Todo(t) = todo else { return String::new() };
    let Some(job) = &t.job else { return String::new() };
    if t.buy.is_some() || only::<Work>(&now.entries).iter().any(|w| w.jobs.contains(job) && w.on.as_str() >= text::slice(done, 0, Some(7))) {
        return String::new();
    }
    format!(
        "The log doesn’t have this as work yet. If it was done, log it with log_work ({job}){}.",
        when!(is_planned(job, now), ", so that the care plan counts from it")
    )
}
