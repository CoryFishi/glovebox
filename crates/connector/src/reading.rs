use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![
        tool(
            "list_cars",
            "List the cars",
            "Lists the owner’s cars, each with how it is today in one line: check-ups, mileage, what needs a look, what is due and which problems are still open. Use it when it isn’t clear which car is meant, or for a question about all of them. For one car, get_car tells far more and doesn’t need this first.",
            Looks,
            &[],
            json!({}),
        ),
        tool(
            "get_car",
            "Get everything about a car",
            "The best place to begin with any question about a car. Returns the whole report: the car itself, what Glovebox suggests today and why, the problems the owner noticed, the newest check-up with its codes, the log (the newest 40 entries), the care plan, fuel economy, costs and the readings over time. It ends with the keys of open problems and to-dos, which other tools take. It is long, so once in a conversation is usually enough: after a change, the answer of the tool that made it says what is different.",
            Looks,
            &[],
            json!({
            "car": car()
            }),
        ),
        tool(
            "get_log",
            "Search the log of a car",
            "Searches the log of one car and returns the entries that fit, newest first, each with its key. Use it for what get_car leaves out (older entries, fill-ups, mileage readings, check-ups) and to find the key of an entry. Without any filter, it returns the newest entries of every kind. If nothing fits, nobody logged it, which doesn’t mean that it was never done: ask the owner.",
            Looks,
            &[],
            json!({
            "car": car(),
            "kind": described(json!({"type":"string","enum":["work","problem","service_message","fuel","mileage","to_do","note","check_up"]}), "Only this kind. work: service and repairs. problem: what the owner noticed. service_message: the car’s own display asked for service. to_do: reminders, open and done."),
            "search": described(words(200), "One or a few words that the entry has to have, such as a part, a job, a shop or a noise. Endings and small typos don’t matter."),
            "since": described(day(), "Only from this day on, as 2026-12-27, 2026-12 or 2026."),
            "limit": json!({"default":30,"type":"integer","minimum":1,"maximum":200})
            }),
        ),
        tool(
            "get_care_plan",
            "Get the care plan",
            "Tells what a car needs and when, going by its owner’s manual, its log and what the owner decided. Without job, it returns every job in the plan with its state (asked for by the car, due, soon, later, not in the log), its interval, the source of that, and the ids of all other jobs. With job, it returns that one in full: the steps, parts and tools, the amounts and part numbers known for this car, what to be careful about, the signs that it is time, and when it was done before. Use it with job when the owner asks how to do something, because amounts and parts differ by car and engine. For what to buy and where, get_parts has more. What it doesn’t list, Glovebox doesn’t know: say so if you add something from elsewhere.",
            Looks,
            &[],
            json!({
            "car": car(),
            "job": described(job(), "Only this job, in full")
            }),
        ),
        tool(
            "find_symptoms",
            "Find what a noise, light or smell can mean",
            "Finds what an owner’s words can mean, such as “squeaks when I brake” or “battery light”. For the best match, it returns what it usually means, whether the car can still be driven, the usual causes with the easiest check first, and what this car’s log and its newest check-up say about the same parts. Others that may be meant follow in short, so that you can ask the owner what tells them apart. Use it before you answer from general knowledge, because it leaves out what this car doesn’t have and what was already ruled out. These are common causes, never a finding about this car. It saves nothing: once the owner agrees, log_problem takes the id of the symptom from here.",
            Looks,
            &["words"],
            json!({
            "car": car(),
            "words": described(words(300), "What the owner hears, sees, smells or feels, in a few of their own words. Or the id of a symptom, for that one in full.")
            }),
        ),
        tool(
            "get_check_up",
            "Get one check-up",
            "Returns one check-up in full, judged by the ones before it: codes, what stands out, what the car didn’t answer and all readings. get_car already has the newest one, so use this for an older one. The raw conversation with the car is long and only helps to look at something Glovebox doesn’t decode or to find a bug in it.",
            Looks,
            &[],
            json!({
            "car": car(),
            "number": described(json!({"default":1,"type":"integer","minimum":1,"maximum":9007199254740991_i64}), "1 is the newest, 2 the one before it, and so on, as numbered in the table of get_car"),
            "include_raw": described(json!({"default":false,"type":"boolean"}), "Adds the raw conversation with the car")
            }),
        ),
        tool(
            "compare_check_ups",
            "Compare two check-ups",
            "Returns what changed between any two check-ups of a car, what was logged in between, and their readings side by side. Use it to see whether a repair helped or since when something is different. The order of the two doesn’t matter.",
            Looks,
            &["newer", "older"],
            json!({
            "car": car(),
            "newer": described(json!({"type":"integer","minimum":1,"maximum":9007199254740991_i64}), "Its number, with 1 for the newest"),
            "older": described(json!({"type":"integer","minimum":1,"maximum":9007199254740991_i64}), "The number of the one to compare it with")
            }),
        ),
    ]
}
