//! What a file has to look like to be a record. Fields it doesn't know are no reason to turn one down.

use serde_json::Value;

enum Is {
    Text,
    /// So many letters at least and at most
    Words(usize, usize),
    /// '2026-12-27', or only '2026-12' or '2026'
    Day,
    Number,
    /// 0 or more
    AtLeastZero,
    AboveZero,
    Bool,
    OneOf(&'static [&'static str]),
    /// `null` or this
    OrNull(&'static Is),
    List(&'static Is),
    /// With at least one in it
    SomeOf(&'static Is),
    /// Any names, and this for each
    By(&'static Is),
    Fields(&'static [Field]),
}
use Is::*;

struct Field(&'static str, Is, bool);
const fn must(name: &'static str, is: Is) -> Field {
    Field(name, is, true)
}
/// It can be missing, but not `null`.
const fn may(name: &'static str, is: Is) -> Field {
    Field(name, is, false)
}

const CODES: Is = OrNull(&List(&Fields(&[must("code", Text), must("computer", Text)])));
const MONEY: Is = Fields(&[must("amount", Number), must("currency", Words(3, 3))]);
const BY: Field = must("by", OneOf(&["owner", "claude"]));
const PAPERS: Field = may("papers", List(&Text));
const AUTO: Field = may("auto", Fields(&[may("unsure", List(&Text)), may("touched", Bool)]));
const DUE: Is = Fields(&[may("on", Day), may("odometer", AtLeastZero)]);
const EVERY: Is = Fields(&[may("km", AboveZero), may("months", AboveZero)]);

const ALL: &[Field] = &[must("id", Text), must("at", Text)];
const LOGGED: &[Field] = &[must("car", Text), BY, must("on", Day), may("odometer", AtLeastZero), PAPERS, AUTO];
const CAR: &[Field] = &[
    must("name", Words(1, 80)),
    may("nickname", Words(1, 40)),
    must("vinEnd", OrNull(&Words(0, 4))),
    may("pretend", Bool),
    may("looks", Fields(&[must("body", Text), must("engine", Text), must("paint", Text), may("electric", Bool), may("power", Text)])),
];
const CHECK_UP: &[Field] = &[
    must("car", Text),
    must("pretend", Bool),
    must("vinEnd", OrNull(&Words(0, 4))),
    must("adapter", Text),
    must("protocol", Text),
    must("standard", OneOf(&["classic", "newer"])),
    must("software", List(&Text)),
    must("warningLight", OrNull(&Bool)),
    must("codeCount", OrNull(&Number)),
    must("codes", Fields(&[must("stored", CODES), must("pending", CODES), must("permanent", CODES)])),
    must("freezeFrame", OrNull(&Fields(&[must("code", Text), must("readings", By(&Number))]))),
    must("selfTests", OrNull(&By(&Bool))),
    must("engine", OneOf(&["off", "idling", "running", "driving", "on and off", "unknown"])),
    must("warm", OrNull(&Bool)),
    must("readings", By(&Fields(&[must("average", Number), must("low", Number), must("high", Number)]))),
    must("log", List(&Text)),
];
const NOTE: &[Field] = &[must("car", Text), must("text", Words(1, 2000)), BY, may("on", Day), PAPERS, AUTO];
const WORK: &[Field] = &[
    must("jobs", List(&Text)),
    may("title", Words(1, 120)),
    may("places", List(&Text)),
    may("doneBy", OneOf(&["owner", "shop"])),
    may("shop", Words(1, 120)),
    may("cost", MONEY),
    may("parts", Words(1, 500)),
    may("text", Words(1, 2000)),
    may("fixes", List(&Text)),
];
const NOTICED: &[Field] = &[
    may("symptom", Text),
    may("places", List(&Text)),
    may("text", Words(1, 2000)),
    may("ruledOut", List(&Words(1, 200))),
    may("over", Fields(&[must("on", Day), must("how", OneOf(&["fixed", "went away"])), may("text", Words(1, 500))])),
];
const ASKED: &[Field] = &[must("codes", SomeOf(&Text)), may("over", Day)];
const FUEL: &[Field] = &[must("liters", AboveZero), must("full", Bool), may("cost", MONEY), may("text", Words(1, 500))];
const MILEAGE: &[Field] = &[must("odometer", AtLeastZero)];
const TODO: &[Field] = &[
    must("car", Text),
    BY,
    must("text", Words(1, 500)),
    may("job", Text),
    may("due", DUE),
    may("done", Day),
    may("buy", Fields(&[may("supply", Text), may("fits", Words(1, 200))])),
    PAPERS,
    AUTO,
];
const PLAN: &[Field] = &[
    must("car", Text),
    may("engine", Text),
    may("use", OneOf(&["normal", "hard"])),
    may("since", Day),
    may("jobs", By(&Fields(&[may("off", Bool), may("unknown", Bool), may("every", EVERY)]))),
    may("later", By(&DUE)),
    may("checked", By(&Fields(&[must("on", Day), must("fine", List(&Words(1, 200)))]))),
];
const PAPER: &[Field] = &[
    must("car", Text),
    BY,
    may("name", Words(1, 200)),
    must("type", Words(1, 100)),
    must("hash", Words(1, 64)),
    may("pages", Number),
    may("turned", List(&Number)),
    may("read", List(&Text)),
    may("preview", Text),
    may("kept", Bool),
    may("with", Text),
    may("apart", Bool),
    may("open", List(&Number)),
];

pub fn is_record(json: &Value) -> bool {
    let parts: &[&[Field]] = match json.get("kind").and_then(Value::as_str) {
        Some("car") => &[CAR],
        Some("check-up") => &[CHECK_UP],
        Some("note") => &[NOTE],
        Some("work") => &[LOGGED, WORK],
        Some("noticed") => &[LOGGED, NOTICED],
        Some("asked") => &[LOGGED, ASKED],
        Some("fuel") => &[LOGGED, FUEL],
        Some("mileage") => &[LOGGED, MILEAGE],
        Some("to-do") => &[TODO],
        Some("plan") => &[PLAN],
        Some("paper") => &[PAPER],
        _ => return false,
    };
    json["version"].as_f64() == Some(1.0) && has(json, ALL) && parts.iter().all(|fields| has(json, fields))
}

fn has(json: &Value, fields: &[Field]) -> bool {
    json.is_object() && fields.iter().all(|Field(name, is, needed)| json.get(name).map_or(!needed, |value| fits(value, is)))
}

fn fits(value: &Value, is: &Is) -> bool {
    match is {
        Text => value.is_string(),
        Words(least, most) => value.as_str().is_some_and(|words| (*least..=*most).contains(&words.chars().count())),
        Day => value.as_str().is_some_and(|day| re!(r"^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$").test(day)),
        Number => value.is_number(),
        AtLeastZero => value.as_f64().is_some_and(|number| number >= 0.0),
        AboveZero => value.as_f64().is_some_and(|number| number > 0.0),
        Bool => value.is_boolean(),
        OneOf(words) => value.as_str().is_some_and(|word| words.contains(&word)),
        OrNull(is) => value.is_null() || fits(value, is),
        List(is) => value.as_array().is_some_and(|all| all.iter().all(|one| fits(one, is))),
        SomeOf(is) => value.as_array().is_some_and(|all| !all.is_empty() && all.iter().all(|one| fits(one, is))),
        By(is) => value.as_object().is_some_and(|all| all.values().all(|one| fits(one, is))),
        Fields(fields) => has(value, fields),
    }
}

#[test]
fn record_limits_count_letters() {
    let car = |name: &str| serde_json::json!({"kind":"car", "id":"blue", "version":1, "at":"2026-01-01T00:00:00Z", "vinEnd":null, "name":name});
    assert!(is_record(&car(&"🚗".repeat(80))));
    assert!(!is_record(&car(&"🚗".repeat(81))));
    assert!(!is_record(&car(&"e\u{301}".repeat(41))));
    assert!(fits(&Value::from("🚗US"), &Words(3, 3)));
}
