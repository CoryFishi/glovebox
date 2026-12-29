//! The tools for what comes from the pump and from the odometer.
use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![
        tool(
            "log_fuel",
            "Log a fill-up",
            "Writes down that the car got fuel, from what the owner or a receipt says. With the mileage and a full tank, Glovebox can tell the fuel economy from one full tank to the next. Returns the entry, its key and the fuel economy, or why it can’t be told.",
            Adds,
            &["full"],
            json!({
                "car": car(),
                "on": described(day(), "The day, as 2026-12-27. Without it, today counts."),
                "gallons": described(json!({"type": "number", "exclusiveMinimum": 0, "maximum": 200}), "US gallons"),
                "liters": described(json!({"type": "number", "exclusiveMinimum": 0, "maximum": 700}), "The same in liters, instead of gallons"),
                "full": described(json!({"type": "boolean"}), "Whether the tank was filled to the top. No receipt says that, so ask, once for all of them. false if nobody knows."),
                "miles": miles(),
                "km": km(),
                "cost": described(cost(), "The total, not the price of one gallon or liter"),
                "text": described(words(500), "Anything else, such as the station or the kind of fuel"),
                "papers": papers(),
                "owner_confirmed": owner_confirmed()
            }),
        ),
        tool(
            "log_mileage",
            "Log the mileage",
            "Writes down what the odometer shows. Use it when the owner mentions the mileage by itself, because most of the care plan goes by it. Work, problems and fill-ups take the mileage along, so it isn’t needed in addition to those.",
            Adds,
            &[],
            json!({
                "car": car(),
                "miles": miles(),
                "km": km(),
                "on": described(day(), "The day it was read, as 2026-12-27. Without it, today counts."),
                "papers": papers(),
                "owner_confirmed": owner_confirmed()
            }),
        ),
    ]
}

use crate::{
    answers::*,
    garage::{Found, Tell, say},
    papers::{attach_text, keep_all, papers_for, twin_from},
    pen::Pen,
};
use glovebox_core::{
    days::format_on,
    format::{Units, format_distance, format_economy},
    fuel::{Economy, economy_of},
    now::CarNow,
    records::{Entry, Fuel, Kind, only},
};
use glovebox_files::Done;
/// Liters. Two fill-ups of one day this close together are the same one.
pub fn same_fill(on: &str, liters: f64, now: &CarNow) -> Option<Entry> {
    only::<Fuel>(&now.entries).into_iter().find(|f| f.on == on && (f.liters - liters).abs() < 0.5).map(Entry::from)
}
pub fn log_fuel(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let on = a.get("on").unwrap_or(&now.care.today);
    let km = a.km_of("")?;
    let liters = a.liters_of()?.ok_or("Give how much fuel it was, in gallons or in liters.")?;
    let confirmed = a.yes("owner_confirmed");
    check(now, Some(on), km, &[], &[], confirmed, None)?;
    let behind = papers_for(a, &json!({"kind": "fuel", "on": on, "odometer": km, "cost": a.0["cost"]}), now)?;
    if !confirmed {
        if let Some(e) = twin_from(&behind, on, now, Kind::Fuel) {
            return Err(same_paper(&e, now));
        }
        if let Some(e) = same_fill(on, liters, now) {
            return Err(there_already(
                "the log already has this fill-up",
                &e,
                now,
                &join([attach_text(&behind), "If the owner says that there were two, call this again with owner_confirmed.".into()], " "),
            ));
        }
    }
    let papers = keep_all(&behind, pen)?;
    let entry = pen.add(
        Kind::Fuel,
        json!({"on": on, "odometer": km, "liters": liters, "full": a.yes("full"), "cost": a.0["cost"], "text": a.get("text"), "papers": papers}),
    )?;
    Ok(Box::new(move |before, after| {
        Ok(paragraphs!(saved_text(&entry, after, &behind), economy_text(before, &entry, after.units), effect_text(before, after, after.units, &[])))
    }))
}
fn economy_text(now: &CarNow, e: &Entry, units: Units) -> String {
    let Entry::Fuel(fill) = e else { return String::new() };
    if !fill.full {
        return "The fuel economy can only be told from one full tank to the next, so this counts along with the next full one.".into();
    }
    if fill.odometer.is_none() {
        return "Without the mileage, the fuel economy can’t be told from this one.".into();
    }
    match economy_of(&now.entries, fill) {
        Economy::Told { leg, before, is_far } => join(
            [
                format!("Fuel economy since the last full tank: {} over {}.", format_economy(leg.r#use, units), format_distance(leg.km, units)),
                before.map(|b| format!("On average, it was {} before.", format_economy(b, units))).unwrap_or_default(),
                when!(is_far, "That is far apart, so a number may be wrong. Ask the owner to look again."),
            ],
            " ",
        ),
        Economy::First => "This is the first full tank with a mileage, so the fuel economy can be told from the next one on.".into(),
        Economy::Short { km } => format!("It is only {} since the last full tank, too little to tell the fuel economy.", format_distance(km, units)),
        Economy::Backwards => "The mileage is lower than at the last full tank, so the fuel economy can’t be told.".into(),
        other => format!(
            "The fuel economy can’t be told, because a number may be wrong or a fill-up is missing{}. Ask the owner.",
            if let Economy::Odd { r#use } = other {
                format!(": it would be {} since the last full tank, which no car does", format_economy(r#use, units))
            } else {
                String::new()
            }
        ),
    }
}
pub fn log_mileage(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let on = a.get("on").unwrap_or(&now.care.today);
    let km = a.km_of("")?.ok_or("Give what the odometer shows, in miles or in km.")?;
    check(now, Some(on), Some(km), &[], &[], a.yes("owner_confirmed"), None)?;
    let behind = papers_for(a, &json!({"kind": "mileage", "on": on, "odometer": km}), now)?;
    if behind.is_empty() && now.care.mileage.stands.iter().any(|s| s.on == on && (s.km - km).abs() < 1.) {
        return say(format!("The log already has {} on {}, so nothing was saved.", format_distance(km, now.units), format_on(on)));
    }
    let papers = keep_all(&behind, pen)?;
    let entry = pen.add(Kind::Mileage, json!({"on": on, "odometer": km, "papers": papers}))?;
    Ok(Box::new(move |before, after| Ok(paragraphs!(saved_text(&entry, after, &behind), effect_text(before, after, after.units, &[])))))
}
