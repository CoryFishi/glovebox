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
            "shows": described(json!({"minItems":1,"maxItems":8,"type":"array","items":{"type":"string","minLength":1,"maxLength":80}}), "What the display shows, exactly. Every code by itself: “B”, “1”"),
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
            "decision": described(json!({"type":"string","enum":["own_interval","not_needed","last_time_unknown","reset"]}), "own_interval: count with every_… below. not_needed: this car doesn’t need the job, so never suggest it. last_time_unknown: the owner can’t say when it was last done, so it counts as due until it is logged. reset: back to what the manual says."),
            "every_miles": json!({"type":"number","exclusiveMinimum":0,"maximum":300000}),
            "every_km": json!({"type":"number","exclusiveMinimum":0,"maximum":500000}),
            "every_months": described(json!({"type":"integer","exclusiveMinimum":0,"maximum":240}), "Together with a distance, whichever comes first counts")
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
            "use": described(json!({"type":"string","enum":["normal","hard"]}), "hard: mostly short trips, towing, dust, mountains or heavy city traffic. get_car has what the manual of this car counts."),
            "on_the_road_since": described(day(), "When it was sold new, as 2026-12-27, 2026-12 or 2026")
            }),
        ),
    ]
}
