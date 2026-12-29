//! The tool that puts right what Claude wrote itself and what the app filled in from a paper.
use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![tool(
        "change_entry",
        "Correct an entry",
        "Corrects or completes an entry that Claude logged or that Glovebox filled in from a paper, for example when the owner says that a day was wrong, or when something on the paper wasn’t clear. Give only what is different: everything else stays. Each field means the same as in the tool that wrote the entry. If all of it is right, say so with looked_over. Either way, nobody is asked about that entry again. The owner’s own entries can only be changed in Glovebox, but they take papers and what wasn’t clear on those. What was noticed is closed with close_problem and a to-do is ticked off with finish_to_do, not with this. Returns the entry as it was and as it is now.",
        Replaces,
        &["key"],
        json!({
            "car": car(),
            "key": described(words(200), "The key of the entry, from the answer of the tool that wrote it, from get_papers or from get_log"),
            "on": described(day(), "Not for to-dos and notes"),
            "miles": miles(),
            "km": km(),
            "jobs": described(json!({"maxItems": 30, "type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 60}}), "Work only. All ids that count from now on, because they replace the ones it had."),
            "title": words(120),
            "places": described(json!({"maxItems": 20, "type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 60}}), "Work and problems. They replace the ones it had."),
            "done_by": json!({"type": "string", "enum": ["owner", "shop"]}),
            "shop": words(120),
            "cost": cost(),
            "parts": words(500),
            "text": words(2000),
            "fixes": described(json!({"maxItems": 20, "type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 200}}), "Work only. They replace the ones it had, and a problem that is no longer among them is open again."),
            "symptom": described(words(60), "Problems only, an id from find_symptoms"),
            "gallons": json!({"type": "number", "exclusiveMinimum": 0, "maximum": 200}),
            "liters": json!({"type": "number", "exclusiveMinimum": 0, "maximum": 700}),
            "full": json!({"type": "boolean"}),
            "job": described(words(60), "To-dos only"),
            "due_on": described(day(), "To-dos only"),
            "due_miles": described(json!({"type": "number", "minimum": 0, "maximum": 2000000}), "To-dos only: what the odometer will show when it is due, in miles"),
            "due_km": described(json!({"type": "number", "minimum": 0, "maximum": 2000000}), "The same in kilometers, instead of miles"),
            "papers": described(json!({"maxItems": 20, "type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 1000}}), "Papers to add, named as in log_work"),
            "clear": described(json!({"type": "array", "items": {"type": "string", "enum": ["mileage", "title", "places", "done_by", "shop", "cost", "parts", "text", "symptom", "job", "due", "papers"]}}), "What to empty because it is wrong and nobody knows better. papers: it was made from another one."),
            "looked_over": described(json!({"type": "boolean"}), "true if you or the owner compared the entry with its paper and the rest of it is right"),
            "owner_confirmed": owner_confirmed()
        }),
    )]
}

use crate::{
    answers::*,
    filled_in::{is_from_app, unclear_in, unsure_of},
    finding::key_of,
    garage::{Found, Tell},
    papers::{keep_all, pages_left_text, papers_for},
    pen::{Pen, with_fields},
    settling::{problem_for, settle, settled_text},
};
use glovebox_core::{
    for_claude::entry_line,
    js::text,
    now::CarNow,
    records::{DoneBy, Entry, Kind, Writer, happened_on, papers_in},
    symptoms::symptom_of,
    words::listed,
};
use glovebox_files::Done;
use serde_json::Map;

/// An entry that somebody wrote or that came from a paper.
pub fn written_entry(key: &str, now: &CarNow, what: &str) -> Done<Entry> {
    let meant = |id: &str| [id, key_of(id)].contains(&text::trim(key));
    let Some(entry) = now.entries.iter().find(|e| meant(e.id())) else {
        if now.papers.iter().any(|p| meant(&p.id)) {
            return Err("This is a paper and not an entry. change_paper keeps it without one or puts it with another car.".into());
        }
        return Err(format!("No entry of this car has the key {key}. get_log has the keys of all of them.").into());
    };
    match entry {
        Entry::Plan(_) => Err("The care plan is changed with plan_job and describe_car.".into()),
        Entry::CheckUp(_) => Err(format!("A check-up is what the car said, so nobody can {what} it from here.").into()),
        _ => Ok(entry.clone()),
    }
}
/// The owner's own entries are for the owner to change.
pub fn is_open_to_claude(entry: &Entry, now: &CarNow) -> bool {
    entry.by() == Some(Writer::Claude) || is_from_app(entry, now)
}
/// What the record calls them, if it isn’t the same.
fn in_record(field: &str) -> &str {
    match field {
        "mileage" => "odometer",
        "done_by" => "doneBy",
        "amount" => "liters",
        k => k,
    }
}
type Fields = Map<String, Value>;
pub fn change_entry(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let entry = written_entry(a.s("key"), now, "change")?;
    let open = is_open_to_claude(&entry, now);
    let mut wanted = wanted_in(a, &entry, now)?;
    expect_possible(&wanted, &entry)?;
    if !open {
        expect_unclear(&wanted, &entry)?;
    }
    if a.get("shop").is_some() && a.get("done_by").is_none() && (open || json!(entry).get("doneBy").is_none()) {
        wanted.insert("done_by".into(), "shop".into());
    }
    let fields: Fields = wanted.into_iter().map(|(k, v)| (in_record(&k).to_owned(), v)).collect();
    let new = !fields.is_empty();
    let looked = a.yes("looked_over");
    let seen = new || looked;
    let mut patch = Value::Object(fields.clone());
    if seen && entry.auto().is_some() {
        patch["auto"] = Value::Null;
    }
    // From now on, this is what Claude says.
    if seen && open {
        patch["by"] = "claude".into();
    }
    // A note has no day of its own until it is changed. Without one, it would move to today.
    if entry.kind() == Kind::Note {
        patch["on"] = happened_on(&entry).into();
    }
    let after = with_fields(&entry, &patch)?;
    if new {
        check_whole(&after, now, a.yes("owner_confirmed"), Some(&entry))?;
    }
    let behind = papers_for(a, &json!(after), now)?;
    let clear = a.list("clear").iter().any(|s| s == "papers");
    if !seen && behind.is_empty() && !clear {
        return Err("Say what is different.".into());
    }
    let mut papers = if clear { vec![] } else { papers_in(&entry).to_vec() };
    papers.extend(keep_all(&behind, pen)?.unwrap_or_default());
    let papers = unique(papers);
    if !new && !(seen && entry.auto().is_some()) && papers.join(",") == papers_in(&entry).join(",") {
        return Ok(Box::new(move |_, then| {
            Ok(paragraphs!(
                format!(
                    "{}, so it stays as it is:\n- {}\n{}",
                    if !behind.is_empty() { "This entry has that paper already" } else { "Nobody has to look this entry over" },
                    line_of(&entry, then, then.units),
                    keys_of(&entry)
                ),
                pages_left_text(&behind, then)
            ))
        }));
    }
    let off = papers_in(&entry).iter().filter(|id| !papers.contains(id)).cloned().collect::<Vec<_>>();
    // change_entry signs the whole corrected entry. Let the pen remove VINs from
    // words already in the record as well as those supplied in this call.
    for (name, value) in json!(after).as_object().into_iter().flatten() {
        if patch.get(name).is_none() {
            patch[name] = value.clone();
        }
    }
    patch["papers"] = json!(some(papers));
    let written = pen.change(&entry, patch)?;
    // If they waited, the app would find that they fit this entry and put them right back.
    for p in &now.papers {
        if off.contains(&p.id) && p.open.is_none() && !now.entries.iter().any(|e| e != &entry && papers_in(e).contains(&p.id)) {
            pen.paper(p, |one| one.kept = Some(true))?;
        }
    }
    let mut about = vec![];
    let mut settled = vec![];
    if let (true, Entry::Work(before), Entry::Work(after)) = (new, &entry, &written) {
        settled = settle(now, pen, Some(before), after)?;
        // The rest of it doesn't count in the care plan.
        if ["on", "odometer", "jobs"].iter().any(|&k| fields.contains_key(k)) {
            about = unique(before.jobs.iter().chain(&after.jobs).cloned());
        }
    }
    Ok(Box::new(move |before, then| {
        Ok(paragraphs!(
            if new {
                format!(
                    "Changed. Before:\n- {}\nNow:\n- {}\n{}",
                    entry_line(&entry, before, before.units),
                    line_of(&entry, then, then.units),
                    keys_of(&written)
                )
            } else {
                changed_text(&written, then)
            },
            when!(
                !off.is_empty(),
                format!(
                    "No longer behind this entry: {}. Nobody is asked about that now, so log what is on it if it is about something else, with this key in papers.",
                    listed(&off.iter().map(|id| key_of(id)).collect::<Vec<_>>())
                )
            ),
            pages_left_text(&behind, then),
            when!(seen, still_unclear_text(&entry, &written, &fields, looked)),
            settled_text(&settled),
            when!(new, effect_text(before, then, then.units, &about))
        ))
    }))
}
/// What is different, by the names of the tool. A null here says that it has to go.
fn wanted_in(a: &Args, entry: &Entry, now: &Found) -> Done<Fields> {
    let day = happened_on(entry);
    let fixes = a.list("fixes").iter().map(|s| problem_for(s, a.get("on").unwrap_or(&day), now)).collect::<Done<Vec<_>>>()?;
    let clear = a.list("clear");
    let mut due = a.due(now)?;
    if !due.is_null()
        && !clear.iter().any(|s| s == "due")
        && let Entry::Todo(t) = entry
        && let Some(old) = &t.due
    {
        for (k, v) in json!(old).as_object().into_iter().flatten() {
            if due.get(k).is_none() {
                due[k] = v.clone();
            }
        }
    }
    let km = a.km_of("")?;
    let liters = a.liters_of()?;
    let mut fields = Fields::new();
    for k in clear {
        if k != "papers" {
            fields.insert(k, Value::Null);
        }
    }
    for k in ["fixes", "places"] {
        if a.0[k] == json!([]) {
            fields.insert(k.into(), Value::Null);
        }
    }
    for k in ["on", "mileage", "jobs", "title", "places", "done_by", "shop", "cost", "parts", "text", "fixes", "symptom", "amount", "full", "job", "due"] {
        let v = match k {
            "mileage" => json!(km),
            "amount" => json!(liters),
            "places" => json!(some(a.list(k))),
            "fixes" => json!(some(fixes.clone())),
            "due" => due.clone(),
            _ => a.0[k].clone(),
        };
        if !v.is_null() {
            fields.insert(k.into(), v);
        }
    }
    Ok(fields)
}
fn expect_possible(wanted: &Fields, e: &Entry) -> Done<()> {
    let (name, can, needs) = match e {
        Entry::Work(_) => ("work", "on mileage jobs title places done_by shop cost parts text fixes", ""),
        Entry::Noticed(_) => ("a problem", "on mileage symptom places text", ""),
        Entry::Asked(_) => ("a service message", "on mileage", ""),
        Entry::Fuel(_) => ("a fill-up", "on mileage amount full cost text", ""),
        Entry::Mileage(_) => ("a mileage reading", "on mileage", "mileage"),
        Entry::Todo(_) => ("a to-do", "text job due", "text"),
        Entry::Note(_) => ("a note", "text", "text"),
        _ => return Err("This entry cannot be changed.".into()),
    };
    let wrong = wanted.keys().filter(|s| !can.split(' ').any(|k| k == *s)).cloned().collect::<Vec<_>>();
    if !wrong.is_empty() {
        return Err(format!("This is {name}, and that has no {}. It can have: {}.", wrong.join(" and no "), can.replace(' ', ", ")).into());
    }
    if wanted.get(needs).is_some_and(Value::is_null) {
        return Err(format!("Without its {needs}, there is nothing left of it. Use delete_entry if it is wrong.").into());
    }
    if let Some(s) = wanted.get("symptom").and_then(Value::as_str)
        && symptom_of(s).is_none()
    {
        return Err(format!("There is no symptom {s}. find_symptoms has the ids.").into());
    }
    Ok(())
}
/// Of the owner's own entries, only what a paper left open.
fn expect_unclear(wanted: &Fields, e: &Entry) -> Done<()> {
    let open = unsure_of(e);
    let others = wanted.keys().filter(|k| !open.iter().any(|s| s == in_record(k))).collect::<Vec<_>>();
    if others.is_empty() {
        return Ok(());
    }
    let can = if open.is_empty() {
        "add papers to it".into()
    } else {
        format!("add papers and fill in what wasn’t clear on one: {}", listed(&unclear_in(e, open)))
    };
    Err(format!(
        "The owner wrote this entry, so only they can change its {}, in Glovebox. From here, you can only {can}. add_note keeps anything else.",
        listed(&others)
    )
    .into())
}
/// Nobody is asked about these any more, so Claude has to be sure.
fn still_unclear_text(before: &Entry, after: &Entry, fields: &Fields, confirmed: bool) -> String {
    let value = json!(after);
    let left = unsure_of(before).iter().filter(|s| !fields.contains_key(*s) && (!confirmed || value.get(*s).is_none())).cloned().collect::<Vec<_>>();
    when!(
        !left.is_empty(),
        format!(
            "Not clear on its paper either: {}. It counts as looked over now, so ask the owner about that if the paper doesn’t tell, and correct it here.",
            listed(&unclear_in(after, &left))
        )
    )
}
/// Refuses what doesn't fit together or can't be right for this car. `before` is the entry that this one replaces.
pub fn check_whole(e: &Entry, now: &Found, confirmed: bool, before: Option<&Entry>) -> Done<()> {
    let (jobs, places): (&[String], &[String]) = match e {
        Entry::Work(w) => {
            if w.jobs.is_empty() && w.title.is_none() {
                return Err("Work needs at least a job or a title.".into());
            }
            if w.done_by == Some(DoneBy::Owner) && w.shop.is_some() {
                return Err("Work by the owner has no shop. Clear the shop, or say in done_by that a shop did it.".into());
            }
            (&w.jobs, w.places.as_deref().unwrap_or_default())
        }
        Entry::Noticed(n) => {
            if n.symptom.is_none() && n.text.is_none() {
                return Err("A problem needs at least a symptom or a text.".into());
            }
            (&[], n.places.as_deref().unwrap_or_default())
        }
        Entry::Todo(t) => return check(now, None, None, t.job.as_slice(), &[], false, None),
        Entry::Note(_) => return Ok(()),
        _ => (&[], &[]),
    };
    check(now, e.on(), e.odometer(), jobs, places, confirmed, before)
}
