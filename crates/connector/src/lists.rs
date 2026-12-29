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
            "due_miles": described(json!({"type":"number","minimum":0,"maximum":2000000}), "What the odometer will show when it is due, in miles. Not how many miles from now."),
            "due_km": described(json!({"type":"number","minimum":0,"maximum":2000000}), "The same in kilometers, instead of miles"),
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
