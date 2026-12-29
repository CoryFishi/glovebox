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
            "gallons": described(json!({"type":"number","exclusiveMinimum":0,"maximum":200}), "US gallons"),
            "liters": described(json!({"type":"number","exclusiveMinimum":0,"maximum":700}), "The same in liters, instead of gallons"),
            "full": described(json!({"type":"boolean"}), "Whether the tank was filled to the top. No receipt says that, so ask, once for all of them. false if nobody knows."),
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
