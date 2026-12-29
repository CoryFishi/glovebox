//! The tool for work that was done on the car.
use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![tool(
        "log_work",
        "Log work on the car",
        "Writes work that was done on the car into its log: service, a repair, a check, new tires, anything on a receipt. One visit or one receipt is one entry with all its jobs. Log only what the owner said or agreed to, or what their receipt says was done, not what it only recommends. The care plan counts from the day and the mileage given here, so take both from the owner or the receipt. If one is missing, ask once. The mileage can stay out and the day can be just a month or a year, but don’t guess either. Not for work that is only planned (add_to_do) and not for fuel (log_fuel). It also ticks off what was on the shopping list for these jobs. Returns the entry as it was saved, its key, and what it changes in the care plan.",
        Adds,
        &["on"],
        json!({
            "car": car(),
            "on": described(day(), "The day it was done, as 2026-12-27. If the owner only knows the month or the year: 2026-12 or 2026."),
            "miles": miles(),
            "km": km(),
            "jobs": described(jobs(), "Everything that was done and has an id. An oil change with a new filter is oil, and a new insurance card is insurance. get_care_plan has the names."),
            "title": described(words(120), "What was done and has no id among the jobs, in a few words, such as “Replaced the left mirror”"),
            "places": described(places(), "Where in the car that was. Only together with title, because the jobs know their places."),
            "done_by": described(json!({"type": "string", "enum": ["owner", "shop"]}), "Leave it out if nobody said"),
            "shop": described(words(120), "The name of the shop"),
            "cost": described(cost(), "What the whole visit cost, with tax"),
            "parts": described(words(500), "Brands, part numbers and amounts, with semicolons between them, such as “Mobil 1 5W-30, 5 qt; filter PF47”"),
            "text": described(words(2000), "Anything else worth knowing later, in the owner’s words or from the receipt: what was found, what the shop advised"),
            "fixes": described(json!({"default": [], "maxItems": 20, "type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 200}}), "Open problems from the log that this took care of, by key or name. It closes them. Only if the owner said that they are gone or that this was the repair for them."),
            "papers": papers(),
            "owner_confirmed": owner_confirmed()
        }),
    )]
}

use crate::{
    answers::*,
    correcting::is_open_to_claude,
    finding::{key_of, with_every},
    garage::{Found, Tell},
    papers::{Behind, keep_all, papers_for, twin_from},
    parts::bought_text,
    pen::Pen,
    settling::{problem_for, settle, settle_shopping, settled_text},
};
use glovebox_core::{
    find::says_nothing,
    for_claude::quoted,
    jobs::{jobs_for, thing_in},
    logbook::{asked_text, name_of, open_noticed},
    models::reset_of,
    papers::twins::{Read, twin_of},
    records::{Entry, Kind, Todo, Work, only},
    symptoms::{causes_for, symptom_of},
};
use glovebox_files::Done;

pub fn log_work(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let on = a.s("on");
    let jobs = unique(a.list("jobs"));
    let title = a.get("title");
    let shop = a.get("shop");
    let confirmed = a.yes("owner_confirmed");
    if jobs.is_empty() && title.is_none() {
        return Err("Say what was done: with jobs, with a title, or with both.".into());
    }
    if shop.is_some() && a.s("done_by") == "owner" {
        return Err("Work by the owner has no shop. If both worked on the car, log two entries.".into());
    }
    let km = a.km_of("")?;
    let places = a.list("places");
    let mut done = json!({"on": on, "odometer": km, "jobs": jobs, "title": title, "places": some(places.clone()), "doneBy": if shop.is_some(){Some("shop")}else{a.get("done_by")}, "shop": shop, "cost": a.0["cost"]});
    check(now, Some(on), km, &jobs, &places, confirmed, None)?;
    let mut facts = done.clone();
    facts["kind"] = "work".into();
    let behind = papers_for(a, &facts, now)?;
    if !confirmed {
        refuse_twice(&done, &behind, now)?;
    }
    let fixed = a.list("fixes").iter().map(|s| problem_for(s, on, now)).collect::<Done<Vec<_>>>()?;
    done["parts"] = a.0["parts"].clone();
    done["text"] = a.0["text"].clone();
    done["fixes"] = json!(some(unique(fixed)));
    done["papers"] = json!(keep_all(&behind, pen)?);
    let entry = pen.add(Kind::Work, done)?;
    let Entry::Work(work) = &entry else { return Err("Work was expected.".into()) };
    let changes = settle(now, pen, None, work)?;
    let bought = settle_shopping(work, now, pen)?;
    Ok(Box::new(move |before, after| {
        Ok(paragraphs!(
            saved_text(&entry, after, &behind),
            settled_text(&changes),
            bought_text(&bought, after),
            effect_text(before, after, after.units, &jobs),
            loose_ends(&entry, before, after)
        ))
    }))
}
/// The same receipt twice would put the costs and the plan wrong.
fn refuse_twice(done: &Value, behind: &[Behind], now: &Found) -> Done<()> {
    let mut read: Read = serde_json::from_value(done.clone()).map_err(|e| e.to_string())?;
    if let Some(e) = twin_from(behind, &read.on, now, Kind::Work) {
        return Err(same_paper(&e, now));
    }
    read.is_typed = true;
    let Some(twin) = twin_of(&read, None, &now.entries, &now.papers).map(Entry::from) else { return Ok(()) };
    let can = is_open_to_claude(&twin, now);
    let what = if !behind.is_empty() {
        format!("add the paper{} with change_entry", when!(can, " and what is missing"))
    } else {
        format!("leave it at that{}", when!(can, ", or add what is missing with change_entry"))
    };
    Err(there_already(
        "the log already has this",
        &twin,
        now,
        &format!("If it is the same visit, {what}. If the owner says that it was done twice, call this again with owner_confirmed."),
    ))
}
/// What the work may have settled as well. Only the owner knows, so Claude has to ask.
fn loose_ends(e: &Entry, before: &Found, after: &Found) -> String {
    let Entry::Work(w) = e else { return String::new() };
    let todos = only::<Todo>(&after.entries).into_iter().filter(|t| t.done.is_none() && t.job.as_ref().is_some_and(|id| w.jobs.contains(id)));
    let problems = open_noticed(&after.entries).into_iter().filter(|p| {
        p.symptom
            .as_deref()
            .and_then(symptom_of)
            .is_some_and(|s| causes_for(s, &after.looks).iter().any(|c| c.job.as_ref().is_some_and(|id| w.jobs.contains(id))))
    });
    paragraphs!(
        unnamed_text(w, after),
        bullets(
            "Still on the to-do list with the same job. If this settles it, tick it off with finish_to_do:",
            todos.map(|t| format!("{} (key {})", quoted(&t.text), key_of(&t.id)))
        ),
        when!(
            after.care.model.is_none(),
            bullets(
                "The car’s own message is still open, because Glovebox doesn’t know what it stands for. If this settles it, close it with close_problem:",
                after.care.asked.iter().map(|r| format!("{} (key {})", asked_text(&r.entry.codes, None), key_of(&r.entry.id)))
            )
        ),
        bullets(
            "Still open, and this work is a usual cure for it. If the owner says that it is gone, add it to this work with change_entry (fixes):",
            problems.map(|p| format!("“{}” (key {})", name_of(&p), key_of(&p.id)))
        ),
        reset_text(before, after)
    )
}
/// A title that says what is one of the jobs. The care plan can't count that, so it would ask for it again.
fn unnamed_text(w: &Work, now: &Found) -> String {
    let Some(title) = w.title.as_deref().filter(|t| !says_nothing(t)) else { return String::new() };
    let like = with_every(&thing_in(title), &jobs_for(&now.looks), |j| format!("{} {} {} {}", j.name, j.short, j.done, j.words.join(" ")));
    if like.is_empty() || like.iter().any(|j| w.jobs.iter().any(|id| id == j.id)) {
        return String::new();
    }
    format!(
        "The care plan only counts work by the ids of its jobs. If this was {}, add the id with change_entry (jobs), and clear the title if it says nothing more.",
        like.iter().take(3).map(|j| format!("“{}” ({})", j.name, j.id)).collect::<Vec<_>>().join(" or ")
    )
}
/// The car doesn't know that the work was done until somebody resets its reminder.
fn reset_text(before: &Found, after: &Found) -> String {
    for asked in &before.care.asked {
        let still = after.care.asked.iter().find(|s| s.entry.id == asked.entry.id);
        if let Some(job) = asked.open.iter().find(|j| still.is_none_or(|s| !s.open.contains(j)) && reset_of(j, after.care.model).is_some()) {
            return format!("If the car still shows its message, its reminder has to be reset by hand: get_care_plan with the job {job} tells how.");
        }
    }
    String::new()
}
