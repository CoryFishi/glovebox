//! The tools for what the care plan goes by: the car's own display, the owner's decisions, and what kind of car it is.
use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![
        tool(
            "log_service_message",
            "Log that the car asks for service",
            "Writes down that the car’s own display asks for service, such as “Change engine oil” or the codes B and 1 of a Honda. The care plan then follows the car, and work in the log answers the message by itself. Not for warning lights such as the check engine light, the battery or the oil can: those are problems (log_problem). Returns the entry, its key and which jobs the message stands for.",
            Adds,
            &["shows"],
            json!({
                "car": car(),
                "shows": described(json!({"minItems": 1, "maxItems": 8, "type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 80}}), "What the display shows, exactly. Every code by itself: “B”, “1”"),
                "on": described(day(), "The day it came on, as 2026-12-27, 2026-12 or 2026. Without it, today counts."),
                "miles": miles(),
                "km": km(),
                "papers": papers(),
                "owner_confirmed": owner_confirmed()
            }),
        ),
        tool(
            "plan_job",
            "Change the care plan for one job",
            "Changes how the care plan counts one job, as the owner decides: with an interval of their own, not at all, or as due because nobody knows when it was last done. The plan goes by the owner’s manual without this, so use it only when the owner asks for something else, and tell them what the manual says. It doesn’t say that the job was done, log_work does. Returns the job as the plan has it now.",
            Replaces,
            &["job", "decision"],
            json!({
                "car": car(),
                "job": job(),
                "decision": described(json!({"type": "string", "enum": ["own_interval", "not_needed", "last_time_unknown", "reset"]}), "own_interval: count with every_… below. not_needed: this car doesn’t need the job, so never suggest it. last_time_unknown: the owner can’t say when it was last done, so it counts as due until it is logged. reset: back to what the manual says."),
                "every_miles": json!({"type": "number", "exclusiveMinimum": 0, "maximum": 300000}),
                "every_km": json!({"type": "number", "exclusiveMinimum": 0, "maximum": 500000}),
                "every_months": described(json!({"type": "integer", "exclusiveMinimum": 0, "maximum": 240}), "Together with a distance, whichever comes first counts")
            }),
        ),
        tool(
            "describe_car",
            "Say more about a car",
            "Keeps what the owner says about the car itself and what the care plan depends on: which engine it has, whether it has a hard life, and since when it is on the road. Amounts, parts and intervals differ by these. get_car says which of them are still missing and how to tell the engines apart. Give only what the owner said.",
            Replaces,
            &[],
            json!({
                "car": car(),
                "engine": described(words(80), "One of the engines that get_car names for this car, such as “3.4-liter V6”"),
                "use": described(json!({"type": "string", "enum": ["normal", "hard"]}), "hard: mostly short trips, towing, dust, mountains or heavy city traffic. get_car has what the manual of this car counts."),
                "on_the_road_since": described(day(), "When it was sold new, as 2026-12-27, 2026-12 or 2026")
            }),
        ),
    ]
}

use crate::{
    answers::*,
    display::codes_shown,
    finding::key_of,
    garage::{Found, Tell},
    papers::{attach_text, keep_all, papers_for},
    pen::Pen,
};
use glovebox_core::{
    care::{CareState, Wish, every_text, wishes_with},
    days::format_on,
    for_claude::{care_line, entry_line},
    jobs::job_of,
    models::facts_of,
    records::{Every, Kind},
    words::lower,
};
use glovebox_files::Done;
pub fn log_service_message(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let model = now.care.model;
    let codes = codes_shown(&a.list("shows"), model)?;
    let known = now.care.asked.iter().find(|r| r.entry.codes.len() == codes.len() && codes.iter().all(|c| r.entry.codes.contains(c)));
    let on = a.get("on").unwrap_or(&now.care.today);
    let km = a.km_of("")?;
    let behind = papers_for(a, &json!({"kind": "asked", "on": on, "odometer": km}), now)?;
    if let Some(r) = known {
        let entry = r.entry.clone();
        return Ok(Box::new(move |_, after| {
            Ok(paragraphs!(
                format!(
                    "The log already has this message, and it is still open, so nothing was saved:\n- {}\nKey: {}",
                    entry_line(&entry.clone().into(), after, after.units),
                    key_of(&entry.id)
                ),
                attach_text(&behind)
            ))
        }));
    }
    check(now, Some(on), km, &[], &[], a.yes("owner_confirmed"), None)?;
    let papers = keep_all(&behind, pen)?;
    let entry = pen.add(Kind::Asked, json!({"on": on, "odometer": km, "codes": codes, "papers": papers}))?;
    let meaning = model.into_iter().flat_map(|m| m.display.codes).filter(|c| codes.iter().any(|id| id == c.id)).collect::<Vec<_>>();
    let jobs = meaning.iter().flat_map(|c| c.jobs).map(|s| s.to_string()).collect::<Vec<_>>();
    Ok(Box::new(move |before, after| {
        Ok(paragraphs!(
            saved_text(&entry, after, &behind),
            if meaning.is_empty() {
                "Glovebox doesn’t know the display of this car, so look it up in the owner’s manual. The message stays open until close_problem says that it is taken care of.".to_owned()
            } else {
                bullets("What it means in this car:", meaning.iter().map(|c| format!("{}: {}", c.name, c.means)))
            },
            effect_text(before, after, after.units, &jobs)
        ))
    }))
}
/// The plan is one file for each car, so undo takes this for a key.
const PLAN_KEY: &str = "Key: plan";
pub fn plan_job(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let job = a.s("job").to_owned();
    let decision = a.s("decision");
    let every = Every { km: a.km_of("every_")?, months: a.num("every_months"), ..Default::default() };
    let interval = every.km.is_some() || every.months.is_some();
    if interval != (decision == "own_interval") {
        return Err(if interval {
            "An interval only goes with own_interval."
        } else {
            "Say how often: every_miles or every_km, every_months, or a distance and months."
        }
        .into());
    }
    check(now, None, None, std::slice::from_ref(&job), &[], false, None)?;
    if decision == "last_time_unknown"
        && let Some(i) = now.care.items.iter().find(|i| i.job.id == job && i.last.is_some())
    {
        return Err(format!("The log knows when it was last done: {}", care_line(i, &now.care, now.units, false)).into());
    }
    let wish = match decision {
        "own_interval" => Some(Wish { every: Some(every), off: Some(false), ..Default::default() }),
        "not_needed" => Some(Wish { off: Some(true), ..Default::default() }),
        "last_time_unknown" => Some(Wish { unknown: Some(true), off: Some(false), ..Default::default() }),
        _ => None,
    };
    write_plan(now, pen, json!({"jobs": wishes_with(now.care.plan.as_deref(), &job, wish.as_ref())}))?;
    Ok(Box::new(move |before, after| {
        let manual = after.care.model.and_then(|m| m.care.iter().find(|l| l.job == job)).and_then(|l| l.every);
        Ok(paragraphs!(
            format!("Saved in the care plan:\n- {}\n{PLAN_KEY}", planned_text(&job, after)),
            manual.filter(|_| interval).map(|e| format!("The manual says: {}.", lower(&every_text(&e.into(), after.units)))).unwrap_or_default(),
            effect_text(before, after, after.units, &[])
        ))
    }))
}
fn planned_text(id: &str, now: &Found) -> String {
    let name = job_of(id).map_or(id, |j| j.name);
    match now.care.items.iter().find(|i| i.job.id == id) {
        None => format!("{name}: nothing counts this for this car any more."),
        Some(i) if i.state == CareState::Off => format!("{name}: this car doesn’t need it, as the owner says, so nothing counts or suggests it."),
        Some(i) => care_line(i, &now.care, now.units, false),
    }
}
fn write_plan(now: &Found, pen: &mut Pen, changes: Value) -> Done<()> {
    if let Some(p) = &now.care.plan {
        pen.change(&p.clone().into(), changes)?;
    } else {
        pen.add(Kind::Plan, changes)?;
    }
    Ok(())
}
pub fn describe_car(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let named = a.get("engine");
    let since = a.get("on_the_road_since");
    let use_ = a.get("use");
    if named.is_none() && since.is_none() && use_.is_none() {
        return Err("Give at least one of engine, use and on_the_road_since.".into());
    }
    check(now, since, None, &[], &[], false, None)?;
    let engines = now.care.model.map(|m| m.engines).unwrap_or_default();
    let mut changes = json!({});
    let mut said = vec![];
    let engine = if let Some(named) = named {
        if engines.is_empty() {
            return Err("Glovebox has no choice of engines for this car, so it can’t count with this. Keep it with add_note.".into());
        }
        let matches = engines.iter().filter(|e| e.id == named || e.name.to_lowercase().contains(&named.to_lowercase())).collect::<Vec<_>>();
        let [engine] = matches.as_slice() else {
            return Err(format!(
                "This car came with {}. Say which one of these it is. get_car tells how to see it.",
                engines.iter().map(|e| format!("“{}”", e.name)).collect::<Vec<_>>().join(" or ")
            )
            .into());
        };
        changes["engine"] = engine.id.into();
        said.push(format!("Engine: {}", engine.name));
        Some(engine.id)
    } else {
        None
    };
    if let Some(u) = use_ {
        changes["use"] = u.into();
        said.push(format!("Use: {u}"));
    }
    if let Some(day) = since {
        changes["since"] = day.into();
        said.push(format!("On the road since {}", format_on(day)));
    }
    write_plan(now, pen, changes)?;
    Ok(Box::new(move |before, after| {
        let oil = engine.into_iter().flat_map(|id| facts_of(after.care.model, "oil", Some(id))).map(|f| format!("{}: {}", f.name, f.value));
        Ok(paragraphs!(
            format!("{}\n{PLAN_KEY}", bullets("Saved about this car:", said)),
            bullets("For an oil change on this engine:", oil),
            effect_text(before, after, after.units, &[])
        ))
    }))
}
