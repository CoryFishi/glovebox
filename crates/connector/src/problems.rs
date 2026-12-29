//! The tools for what the owner notices: from the first noise until it is over.
use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![
        tool(
            "log_problem",
            "Log a problem",
            "Writes down something the owner hears, sees, smells or feels, so that it stays open in the log until it is over. Log it once the owner agrees and it can be described; what it may come from is for the talk and not for this entry. Take the symptom from find_symptoms: with it, Glovebox shows the owner the usual causes and rule_out can cross them off. A problem that is already open isn’t logged again. A code from a check-up isn’t either, because Glovebox keeps those by itself. Returns the entry, its key, what usually causes it and what was done to the car shortly before.",
            Adds,
            &["text"],
            json!({
                "car": car(),
                "text": described(words(2000), "What the owner said, in their own words and without your conclusions: what it is like, when it happens, what was tried"),
                "since": described(day(), "The day they first noticed it, as 2026-12-27, 2026-12 or 2026. Ask for it, because what was done to the car shortly before can be the reason. Without it, the problem counts from today."),
                "symptom": described(symptom(), "Leave it out if none fits"),
                "places": described(places(), "Where in the car, if the owner knows. Not where you suspect it."),
                "miles": miles(),
                "km": km(),
                "papers": papers(),
                "owner_confirmed": owner_confirmed()
            }),
        ),
        tool(
            "rule_out",
            "Rule out a cause",
            "Crosses off usual causes of an open problem that were checked and are fine, so that nobody checks them again. Use it when the owner says what they looked at and that it is good, never because a cause seems unlikely. It works for problems with a symptom, which come with a list of usual causes. Returns the problem and what is left to check, the easiest first.",
            Changes,
            &["problem", "causes"],
            json!({
                "car": car(),
                "problem": described(words(200), "The open problem, by its key or name"),
                "causes": described(json!({"minItems": 1, "maxItems": 20, "type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 200}}), "The causes that are fine, as the problem’s list of usual causes names them. If the owner’s words fit several, such as “the pads” for front and rear, ask which ones were checked.")
            }),
        ),
        tool(
            "close_problem",
            "Close a problem",
            "Marks a problem as over, because it is fixed or went away by itself. The problem and the owner’s words stay in the log. If work fixed it, use log_work with fixes instead, which logs the work and closes the problem in one go. Only when the owner says that it is over. It also closes a service message of the car that is taken care of although no work in the log answers it.",
            Changes,
            &["problem", "how", "on"],
            json!({
                "car": car(),
                "problem": described(words(200), "The open problem or service message, by its key or name"),
                "how": described(json!({"type": "string", "enum": ["fixed", "went_away"]}), "went_away if nobody did anything about it. Then it may come back."),
                "on": described(day(), "Since when it is over, as 2026-12-27. The owner’s rough idea is good enough: for “since last week”, take the day a week ago."),
                "text": described(words(500), "How it ended, in the owner’s words, if they said more than that")
            }),
        ),
    ]
}

use crate::{
    answers::*,
    finding::{key_of, meant, pick},
    garage::{Found, Tell},
    know_how::{causes_left_text, first_steps_text},
    papers::{attach_text, keep_all, papers_for},
    pen::Pen,
};
use glovebox_core::{
    days::{format_on, last_day_of},
    find::says_nothing,
    for_claude::entry_line,
    js::text,
    logbook::{asked_text, name_of, open_noticed},
    records::{Entry, Kind, Writer},
    stories::Advice,
    symptoms::{CauseFor, causes_for, find_symptoms, symptom_of},
};
use glovebox_files::Done;
pub fn log_problem(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let counted = a.get("since").is_none();
    let on = a.get("since").unwrap_or(&now.care.today);
    let km = a.km_of("")?;
    let places = a.list("places");
    let confirmed = a.yes("owner_confirmed");
    check(now, Some(on), km, &[], &places, confirmed, None)?;
    let behind = papers_for(a, &json!({"kind": "noticed", "on": on, "odometer": km, "places": places}), now)?;
    let id = a.get("symptom");
    let words = a.s("text");
    let known = open_noticed(&now.entries).into_iter().find(|e| {
        if let Some(id) = id { e.symptom.as_deref() == Some(id) } else { e.text.as_ref().is_some_and(|s| text::trim(s).to_lowercase() == words.to_lowercase()) }
    });
    if let Some(e) = known
        && !confirmed
    {
        return Err(there_already(
            "this problem is already open",
            &e.into(),
            now,
            &join(
                [
                    "If it is the same, nothing has to be logged: add_note keeps what is new about it.".into(),
                    attach_text(&behind),
                    "If the owner says that it is another one, call this again with owner_confirmed.".into(),
                ],
                " ",
            ),
        ));
    }
    let symptom = id.and_then(symptom_of);
    let papers = keep_all(&behind, pen)?;
    let entry = pen.add(Kind::Noticed, json!({"on": on, "odometer": km, "places": some(places), "symptom": id, "text": words, "papers": papers}))?;
    let like = if symptom.is_some() || says_nothing(words) {
        vec![]
    } else {
        find_symptoms(words, &now.looks).into_iter().take(3).map(|s| format!("“{}” ({})", s.name, s.id)).collect::<Vec<_>>()
    };
    Ok(Box::new(move |before, after| {
        Ok(paragraphs!(
            saved_text(&entry, after, &behind),
            when!(counted, "It counts from today, because since wasn’t given. If the owner noticed it earlier, correct that with change_entry (on)."),
            if let (Some(s), Entry::Noticed(n)) = (symptom, &entry) { first_steps_text(s, n, after) } else { String::new() },
            when!(
                !like.is_empty(),
                format!("This may be {}. If so, add that with change_entry (symptom), because Glovebox knows the usual causes for it.", like.join(" or "))
            ),
            effect_text(before, after, after.units, &[])
        ))
    }))
}
pub fn pick_problem(wanted: &str, now: &Found, include_asked: bool) -> Done<Entry> {
    let mut entries = open_noticed(&now.entries).into_iter().map(Entry::from).collect::<Vec<_>>();
    if include_asked {
        entries.extend(now.care.asked.iter().map(|r| Entry::from(r.entry.clone())));
    }
    pick(
        wanted,
        &entries,
        |e| match e {
            Entry::Noticed(n) => name_of(n),
            Entry::Asked(m) => asked_text(&m.codes, now.care.model),
            _ => String::new(),
        },
        "open problem",
    )
}
pub fn rule_out(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let entry = pick_problem(a.s("problem"), now, false)?;
    let Entry::Noticed(n) = &entry else { return Err("This car has no open problem.".into()) };
    let Some(symptom) = n.symptom.as_deref().and_then(symptom_of) else {
        let way = if n.by == Writer::Claude {
            "If find_symptoms has one that fits, add it with change_entry first."
        } else {
            "The owner can choose one in Glovebox."
        };
        return Err(format!(
            "“{}” has no symptom, so there is no list of usual causes to cross off. {way} Otherwise, keep what was checked with add_note.",
            name_of(n)
        )
        .into());
    };
    let usual = causes_for(symptom, &now.looks);
    let names = |some: &[CauseFor]| some.iter().map(|c| format!("“{}”", c.text)).collect::<Vec<_>>().join(", ");
    let mut ruled = n.ruled_out.clone().unwrap_or_default();
    let len = ruled.len();
    for cause in a.list("causes") {
        let matches = meant(&cause, &usual, |c| c.text.clone());
        match matches.as_slice() {
            [] => {
                return Err(format!(
                    "“{cause}” is none of the usual causes of “{}”: {}. Keep it with add_note if it is worth knowing.",
                    name_of(n),
                    names(&usual)
                )
                .into());
            }
            [one] => ruled.push(one.text.clone()),
            _ => {
                return Err(format!(
                    "“{cause}” fits several causes: {}. Name each one that was checked, and ask the owner if that isn’t clear.",
                    names(&matches)
                )
                .into());
            }
        }
    }
    let ruled = unique(ruled);
    let is_new = ruled.len() > len;
    if is_new {
        pen.change(&entry, json!({"ruledOut": ruled}))?;
    }
    Ok(Box::new(move |_, after| {
        Ok(paragraphs!(
            if is_new {
                changed_text(&entry, after)
            } else {
                format!("This was ruled out before, so nothing was saved:\n- {}", entry_line(&entry, after, after.units))
            },
            causes_left_text(symptom, &ruled, after)
        ))
    }))
}
pub fn close_problem(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let entry = pick_problem(a.s("problem"), now, true)?;
    let on = a.s("on");
    check(now, Some(on), None, &[], &[], false, None)?;
    let began = entry.on().unwrap_or_default();
    if last_day_of(on).as_str() < began {
        let way = if entry.by() == Some(Writer::Claude) {
            format!("If it was earlier, correct that with change_entry first (key {}, on), and then close it.", key_of(entry.id()))
        } else {
            "They can correct that day in Glovebox.".into()
        };
        return Err(format!(
            "Nothing was saved, because this can’t be over since {}: in the log, it began on {}. Ask the owner when it began. {way}",
            format_on(on),
            format_on(began)
        )
        .into());
    }
    if let Entry::Asked(m) = &entry {
        pen.change(&entry, json!({"over": on}))?;
        let jobs = m
            .codes
            .iter()
            .filter_map(|code| now.care.model?.display.codes.iter().find(|c| c.id == code))
            .flat_map(|c| c.jobs)
            .map(|s| s.to_string())
            .collect::<Vec<_>>();
        return Ok(Box::new(move |before, after| Ok(paragraphs!(changed_text(&entry, after), effect_text(before, after, after.units, &jobs)))));
    }
    let fixed = a.s("how") == "fixed";
    let mut over = json!({"on": on, "how": if fixed{"fixed"}else{"went away"}});
    if let Some(s) = a.get("text") {
        over["text"] = s.into();
    }
    pen.change(&entry, json!({"over": over}))?;
    let driving = if let Entry::Noticed(n) = &entry { n.symptom.as_deref().and_then(symptom_of).and_then(|s| s.driving) } else { None };
    let way = if fixed {
        format!("If somebody worked on it, log that too: log_work, with {} in fixes.", key_of(entry.id()))
    } else {
        format!(
            "Nothing was repaired, so it may come back. If it does, log it as a new problem.{}",
            driving.filter(|d| d.advice == Advice::Stop).map(|d| format!(" Until somebody has looked at it: {}", d.text)).unwrap_or_default()
        )
    };
    Ok(Box::new(move |before, after| Ok(paragraphs!(changed_text(&entry, after), way, effect_text(before, after, after.units, &[])))))
}
