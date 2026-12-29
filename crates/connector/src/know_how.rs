//! What Glovebox knows about symptoms and jobs, for one car and its log.
use crate::{
    answers::{bullets, join},
    finding::key_of,
    garage::Found,
};
use glovebox_core::{
    clues::{Began, faults_at, near_to, work_before},
    days::{day_of_text, format_on},
    finder::{fits::Known, for_claude::part_text, takes::none_for},
    for_claude::{care_line, causes_left, causes_text, entry_line, in_one_line, sentences},
    job_list::{Effort, Job},
    jobs::careful_of,
    logbook::{on_day, places_in},
    models::{facts_of, reset_of},
    now::why_no_check_up,
    records::{Entry, NoticedEntry, Todo, Work, only},
    same::Same,
    symptom_list::Symptom,
    symptoms::{causes_for, check_up_for},
    words::{listed, lower},
};

/// What can be behind a symptom, how to check it, and what the log says about the same parts.
pub fn symptom_text(s: &Symptom, now: &Found, entry: Option<&Same<NoticedEntry>>) -> String {
    let ruled = entry.and_then(|e| e.ruled_out.as_deref()).unwrap_or_default();
    let places = places_for(s, now, entry);
    let reasons = lately(&places, now, entry);
    let reason = if entry.is_some() {
        "Shortly before it began, so look first at what was touched then."
    } else {
        "Done lately. If this is new, look first at what was touched then."
    };
    let near = near_to(&s.causes.iter().filter_map(|c| c.place.map(str::to_owned)).collect::<Vec<_>>(), &now.looks);
    // The same thing noticed before, and work close to where it can come from. Newest first.
    let related = now
        .entries
        .iter()
        .filter(|e| {
            entry.is_none_or(|n| n.id != e.id())
                && match e {
                    Entry::Noticed(n) => n.symptom.as_deref() == Some(s.id),
                    Entry::Work(_) => places_in(e).iter().any(|p| near.contains(p)),
                    _ => false,
                }
        })
        .take(5)
        .map(|e| format!("{}{}", entry_line(e, now, now.units), when!(reasons.iter().any(|w| w.id == e.id()), format!(" ({reason})"))));
    join(
        [
            s.means.into(),
            driving_text(s),
            when!(!ruled.is_empty(), format!("Ruled out before: {}", ruled.iter().map(|n| lower(n)).collect::<Vec<_>>().join("; "))),
            causes_left_text(s, ruled, now),
            check_up_text(s, now, entry, &places),
            bullets("In this car’s log about the same parts:", related),
        ],
        "\n",
    )
}
/// What to do about something that was just logged. The rest was in the answer that named the symptom.
pub fn first_steps_text(s: &Symptom, entry: &Same<NoticedEntry>, now: &Found) -> String {
    let reasons = lately(&places_for(s, now, Some(entry)), now, Some(entry));
    join(
        [
            driving_text(s),
            causes_left_text(s, entry.ruled_out.as_deref().unwrap_or_default(), now),
            bullets("Done shortly before it began. Look first at what was touched then:", reasons.into_iter().map(|w| entry_line(&w.into(), now, now.units))),
        ],
        "\n",
    )
}
fn driving_text(s: &Symptom) -> String {
    s.driving.map(|d| format!("Driving: {}", d.text)).unwrap_or_default()
}
/// What it can still be, and how to find out.
pub fn causes_left_text(s: &Symptom, ruled: &[String], now: &Found) -> String {
    let causes = causes_left(s, ruled, &now.looks);
    if causes.is_empty() {
        return "None of the usual causes is left, so a shop should look at it.".into();
    }
    let title = if ruled.is_empty() {
        "Usual causes, the easiest to check first"
    } else if causes.len() == 1 {
        "Only this one of the usual causes is left, which makes it likely but not certain"
    } else {
        "Usual causes that are left, the easiest to check first"
    };
    format!("{title}:\n{}", causes_text(&causes, &now.looks))
}
/// Where it can come from.
fn places_for(s: &Symptom, now: &Found, e: Option<&Same<NoticedEntry>>) -> Vec<String> {
    let mut places = e.map(|n| places_in(&n.clone().into())).unwrap_or_default();
    places.extend(causes_for(s, &now.looks).into_iter().filter_map(|c| c.place));
    places
}
/// Work shortly before it began, or before today if nobody has said when that was.
fn lately(places: &[String], now: &Found, entry: Option<&Same<NoticedEntry>>) -> Vec<Same<Work>> {
    let began = Began { on: entry.map_or_else(|| now.care.today.clone(), |e| e.on.clone()), id: entry.map(|e| e.id.clone()) };
    work_before(&began, places, &now.entries, &now.looks)
}
/// What the car itself says about it, or whether a check-up can tell more.
fn check_up_text(s: &Symptom, now: &Found, e: Option<&Same<NoticedEntry>>, places: &[String]) -> String {
    if !now.takes_adapter {
        return why_no_check_up(&now.looks).into();
    }
    let faults = faults_at(places, &now.problems)
        .into_iter()
        .map(|p| {
            format!("“{}”{}", p.title, when!(!p.codes.is_empty(), format!(" ({})", p.codes.iter().map(|c| c.code.as_str()).collect::<Vec<_>>().join(", "))))
        })
        .collect::<Vec<_>>();
    let found = when!(!faults.is_empty(), format!("The newest check-up found something that can come from the same parts: {}.", listed(&faults)));
    match check_up_for(s) {
        "later" => join([found, "A new check-up has to wait: the car stays off until somebody has looked at this.".into()], " "),
        "standing" => join([found, "The car has stored why, so a check-up helps, but only with the ignition on and without starting the engine.".into()], " "),
        _ if !found.is_empty() => found,
        "blind" => "The car’s computer doesn’t watch this, so a check-up without codes says nothing about it.".into(),
        _ => {
            if let Some(latest) = now.check_ups.first() {
                let day = day_of_text(&latest.at);
                format!(
                    "The newest check-up, {}, found nothing that fits. {}",
                    on_day(&day),
                    if e.is_some_and(|n| day >= n.on) { "That doesn’t rule anything out." } else { "If this began later, a new one can tell more." }
                )
            } else {
                "The car’s computer may know more about it, so a check-up helps.".into()
            }
        }
    }
}

/// One job in full: when, how, with what, and when it was done before.
pub fn job_text(job: &Job, now: &Found) -> String {
    let care = &now.care;
    let units = now.units;
    let item = care.items.iter().find(|i| i.job.id == job.id);
    let facts = facts_of(care.model, job.id, care.plan.as_ref().and_then(|p| p.engine.as_deref()));
    let times = only::<Work>(&now.entries).into_iter().filter(|w| w.jobs.iter().any(|id| id == job.id)).collect::<Vec<_>>();
    let todos = only::<Todo>(&now.entries).into_iter().filter(|t| t.job.as_deref() == Some(job.id) && t.done.is_none());
    let none = none_for(job.id, &now.looks, &Known::from(care));
    let effort = match job.effort {
        Effort::Easy => "Anyone can do it.",
        Effort::Some => "It can be done at home with a few tools.",
        Effort::Hard => "For somebody with experience. Otherwise, a shop should do it.",
        Effort::Shop => "A job for a shop. There are no steps here on purpose, so please don’t add any of your own.",
    };
    let numbered = |title: &str, lines: Vec<&str>| {
        when!(!lines.is_empty(), format!("{title}:\n{}", lines.iter().enumerate().map(|(i, s)| format!("{}. {s}", i + 1)).collect::<Vec<_>>().join("\n")))
    };
    paragraphs!(
        format!("# {} ({})", job.name, job.id),
        if let Some(i) = item {
            care_line(i, care, units, true)
        } else {
            sentences(&[
                "The care plan of this car doesn’t count this job, so nothing here says when it is due".to_owned(),
                when!(
                    !facts.is_empty(),
                    format!("For this car: {}", facts.iter().map(|f| format!("{}: {}", lower(&f.name), f.value)).collect::<Vec<_>>().join("; "))
                ),
            ])
        },
        format!("{} {effort}", job.why),
        if let Some(n) = &none { part_text(n.supply.id, now, units) } else { bullets("What it takes:", job.needs.iter().map(|s| s.to_string())) },
        bullets(
            if job.effort == Effort::Shop { "What to ask the shop and to watch out for:" } else { "Be careful:" },
            careful_of(job, &now.looks).into_iter().map(str::to_owned)
        ),
        when!(none.is_none(), numbered("Steps", job.steps.iter().map(|s| s.text.as_ref()).collect())),
        numbered("To reset the car’s own reminder afterwards", reset_of(job.id, care.model).unwrap_or_default().to_vec()),
        bullets("Signs that it is time:", job.signs.iter().map(|s| s.to_string())),
        if times.is_empty() {
            "The log has never had it, which doesn’t mean that nobody ever did it.".to_owned()
        } else {
            bullets("In the log, newest first:", times.iter().take(10).map(|w| entry_line(&w.clone().into(), now, units)))
        },
        when!(times.len() > 10, format!("{} older ones are left out.", times.len() - 10)),
        bullets(
            "Open reminders for it:",
            todos.map(|t| format!(
                "{}{} (key {})",
                in_one_line(&t.text),
                t.due.as_ref().and_then(|d| d.on.as_deref()).map(|s| format!(" by {}", format_on(s))).unwrap_or_default(),
                key_of(&t.id)
            ))
        )
    )
}
