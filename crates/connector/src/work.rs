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
        "done_by": described(json!({"type":"string","enum":["owner","shop"]}), "Leave it out if nobody said"),
        "shop": described(words(120), "The name of the shop"),
        "cost": described(cost(), "What the whole visit cost, with tax"),
        "parts": described(words(500), "Brands, part numbers and amounts, with semicolons between them, such as “Mobil 1 5W-30, 5 qt; filter PF47”"),
        "text": described(words(2000), "Anything else worth knowing later, in the owner’s words or from the receipt: what was found, what the shop advised"),
        "fixes": described(json!({"default":[],"maxItems":20,"type":"array","items":{"type":"string","minLength":1,"maxLength":200}}), "Open problems from the log that this took care of, by key or name. It closes them. Only if the owner said that they are gone or that this was the repair for them."),
        "papers": papers(),
        "owner_confirmed": owner_confirmed()
        }),
    )]
}
