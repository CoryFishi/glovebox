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
            "causes": described(json!({"minItems":1,"maxItems":20,"type":"array","items":{"type":"string","minLength":1,"maxLength":200}}), "The causes that are fine, as the problem’s list of usual causes names them. If the owner’s words fit several, such as “the pads” for front and rear, ask which ones were checked.")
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
            "how": described(json!({"type":"string","enum":["fixed","went_away"]}), "went_away if nobody did anything about it. Then it may come back."),
            "on": described(day(), "Since when it is over, as 2026-12-27. The owner’s rough idea is good enough: for “since last week”, take the day a week ago."),
            "text": described(words(500), "How it ended, in the owner’s words, if they said more than that")
            }),
        ),
    ]
}
