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
        "jobs": described(json!({"maxItems":30,"type":"array","items":{"type":"string","minLength":1,"maxLength":60}}), "Work only. All ids that count from now on, because they replace the ones it had."),
        "title": words(120),
        "places": described(json!({"maxItems":20,"type":"array","items":{"type":"string","minLength":1,"maxLength":60}}), "Work and problems. They replace the ones it had."),
        "done_by": json!({"type":"string","enum":["owner","shop"]}),
        "shop": words(120),
        "cost": cost(),
        "parts": words(500),
        "text": words(2000),
        "fixes": described(json!({"maxItems":20,"type":"array","items":{"type":"string","minLength":1,"maxLength":200}}), "Work only. They replace the ones it had, and a problem that is no longer among them is open again."),
        "symptom": described(words(60), "Problems only, an id from find_symptoms"),
        "gallons": json!({"type":"number","exclusiveMinimum":0,"maximum":200}),
        "liters": json!({"type":"number","exclusiveMinimum":0,"maximum":700}),
        "full": json!({"type":"boolean"}),
        "job": described(words(60), "To-dos only"),
        "due_on": described(day(), "To-dos only"),
        "due_miles": described(json!({"type":"number","minimum":0,"maximum":2000000}), "To-dos only: what the odometer will show when it is due, in miles"),
        "due_km": described(json!({"type":"number","minimum":0,"maximum":2000000}), "The same in kilometers, instead of miles"),
        "papers": described(json!({"maxItems":20,"type":"array","items":{"type":"string","minLength":1,"maxLength":1000}}), "Papers to add, named as in log_work"),
        "clear": described(json!({"type":"array","items":{"type":"string","enum":["mileage","title","places","done_by","shop","cost","parts","text","symptom","job","due","papers"]}}), "What to empty because it is wrong and nobody knows better. papers: it was made from another one."),
        "looked_over": described(json!({"type":"boolean"}), "true if you or the owner compared the entry with its paper and the rest of it is right"),
        "owner_confirmed": owner_confirmed()
        }),
    )]
}
