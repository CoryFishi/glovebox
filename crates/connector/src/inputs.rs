//! What the tools share: what they do to the folder, what they ask for in the same words, and what has to be right about it before anything is saved.
use glovebox_core::{
    job_list::JOBS,
    js::text,
    looks::{BODIES, Looks, engines},
    places::places_of,
    re,
    symptom_list::SYMPTOMS,
};
use serde_json::{Value, json};

pub enum Effect {
    Looks,
    Adds,
    Changes,
    Replaces,
}
pub fn tool(name: &str, title: &str, description: &str, effect: Effect, required: &[&str], properties: Value) -> Value {
    let annotations = match effect {
        Effect::Looks => json!({"readOnlyHint": true, "openWorldHint": false}),
        Effect::Adds | Effect::Changes => {
            json!({"readOnlyHint": false, "destructiveHint": false, "idempotentHint": matches!(effect, Effect::Changes), "openWorldHint": false})
        }
        Effect::Replaces => json!({"readOnlyHint": false, "destructiveHint": true, "openWorldHint": false}),
    };
    let mut properties = properties;
    // Zod puts the description of an optional field before its type, after any default.
    for (name, field) in properties.as_object_mut().unwrap() {
        if !required.contains(&name.as_str())
            && let Some(fields) = field.as_object_mut()
            && let Some(description) = fields.shift_remove("description")
        {
            fields.shift_insert(usize::from(fields.contains_key("default")), "description".into(), description);
        }
    }
    let mut input = json!({});
    if name != "list_cars" {
        input["$schema"] = "http://json-schema.org/draft-07/schema#".into();
    }
    input["type"] = "object".into();
    input["properties"] = properties;
    if !required.is_empty() {
        input["required"] = json!(required);
    }
    json!({"name": name, "title": title, "description": description, "inputSchema": input, "annotations": annotations, "execution": {"taskSupport": "forbidden"}})
}
#[test]
fn descriptions_keep_their_place_in_the_tool_schema() {
    let schema = &crate::work::tools()[0]["inputSchema"];
    let keys = |v: &Value| v.as_object().unwrap().keys().cloned().collect::<Vec<_>>();
    assert_eq!(keys(schema), ["$schema", "type", "properties", "required"]);
    let fields = &schema["properties"];
    assert_eq!(keys(&fields["on"]), ["type", "pattern", "description"]);
    assert_eq!(keys(&fields["title"]), ["description", "type", "minLength", "maxLength"]);
    assert_eq!(keys(&fields["jobs"]), ["default", "description", "maxItems", "type", "items"]);
}
pub fn described(mut schema: Value, description: &str) -> Value {
    schema["description"] = description.into();
    schema
}
pub fn job() -> Value {
    json!({"type": "string", "enum": JOBS.iter().map(|j|j.id).collect::<Vec<_>>()})
}
pub fn symptom() -> Value {
    json!({"type": "string", "enum": SYMPTOMS.iter().map(|s|s.id).collect::<Vec<_>>()})
}
pub fn jobs() -> Value {
    json!({"default": [], "maxItems": 30, "type": "array", "items": job()})
}
pub fn places() -> Value {
    let mut ids = vec![];
    for &body in BODIES {
        for &engine in engines(body) {
            for p in places_of(&Looks { body, engine, power: None, paint: String::new(), electric: None }) {
                if !ids.contains(&p.id) {
                    ids.push(p.id);
                }
            }
        }
    }
    json!({"maxItems": 20, "type": "array", "items": {"type": "string", "enum": ids}})
}
const DAY: &str = r"^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$";
pub fn day() -> Value {
    json!({"type": "string", "pattern": DAY})
}
pub fn words(most: usize) -> Value {
    json!({"type": "string", "minLength": 1, "maxLength": most})
}
pub fn car() -> Value {
    json!({"description": "The car’s name or a part of it, such as “Torrent”, or what its owner calls it. Only needed if there are several cars.", "type": "string"})
}
pub fn miles() -> Value {
    json!({"description": "What the odometer showed then, in miles. Leave it out if the owner doesn’t know. Never estimate it.", "type": "number", "minimum": 0, "maximum": 2000000})
}
pub fn km() -> Value {
    json!({"description": "The same in kilometers, instead of miles", "type": "number", "minimum": 0, "maximum": 2000000})
}
pub fn papers() -> Value {
    json!({"description": "The papers behind it, each by its key, its name in the inbox, or the path of any other file", "maxItems": 20, "type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 1000}})
}
pub fn owner_confirmed() -> Value {
    json!({"default": false, "description": "Saves it although it doesn’t fit the rest of the log. Only after this tool has refused it and the owner said that it is right as it is.", "type": "boolean"})
}
pub fn cost() -> Value {
    json!({"type": "object", "properties": {"amount": {"type": "number", "minimum": 0, "maximum": 10000000}, "currency": {"type": "string", "pattern": "^[A-Z]{3}$", "description": "Three letters, such as USD"}}, "required": ["amount", "currency"]})
}

pub fn kind(v: Option<&Value>) -> &'static str {
    match v {
        None => "undefined",
        Some(Value::Null) => "null",
        Some(Value::Bool(_)) => "boolean",
        Some(Value::Array(_)) => "array",
        Some(Value::Object(_)) => "object",
        Some(Value::Number(_)) => "number",
        Some(Value::String(_)) => "string",
    }
}

pub fn validate(tool: &Value, input: &Value) -> Result<Value, String> {
    let mut errors = vec![];
    let result = checked(&tool["inputSchema"], Some(input), "", &mut errors);
    if errors.is_empty() {
        Ok(result)
    } else {
        Err(format!(
            "MCP error -32602: Input validation error: Invalid arguments for tool {}: {}",
            tool["name"].as_str().unwrap_or_default(),
            errors.join("\n")
        ))
    }
}
fn checked(schema: &Value, input: Option<&Value>, path: &str, errors: &mut Vec<String>) -> Value {
    let v = input.unwrap_or(&Value::Null);
    let expected = schema["type"].as_str().unwrap_or_default();
    let mut issue = |msg: String| errors.push(format!("{msg} at {path}"));
    if let Some(choices) = schema["enum"].as_array() {
        if !choices.contains(v) {
            issue(format!("Invalid option: expected one of {}", choices.iter().map(Value::to_string).collect::<Vec<_>>().join("|")));
        }
    } else if kind(input) != if expected == "integer" { "number" } else { expected } {
        issue(format!("Invalid input: expected {}, received {}", if expected == "integer" { "number" } else { expected }, kind(input)));
        // Zod still checks length when the wrong kind of value has one.
        if matches!(expected, "string" | "array") {
            length(schema, path, errors, v);
        }
    } else {
        match v {
            Value::Object(_) => {
                let mut out = json!({});
                for (k, rule) in schema["properties"].as_object().into_iter().flatten() {
                    if v.get(k).is_none() && !schema["required"].as_array().is_some_and(|r| r.iter().any(|s| s == k)) {
                        if let Some(default) = rule.get("default") {
                            out[k] = default.clone();
                        }
                        continue;
                    }
                    let field = if path.is_empty() { k.clone() } else { format!("{path}.{k}") };
                    out[k] = checked(rule, v.get(k), &field, errors);
                }
                return out;
            }
            Value::Array(a) => {
                let before = errors.len();
                length(schema, path, errors, v);
                if errors.len() != before {
                    return Value::Null;
                }
                let out = a.iter().enumerate().map(|(i, one)| checked(&schema["items"], Some(one), &format!("{path}[{i}]"), errors)).collect();
                return Value::Array(out);
            }
            Value::String(s) => {
                if schema["minLength"] == 1 {
                    let trimmed = Value::from(text::trim(s));
                    length(schema, path, errors, &trimmed);
                    return trimmed;
                }
                if schema["pattern"] == DAY && !re!(DAY).test(s) {
                    issue("Write a day as 2026-12-27, or as 2026-12 or 2026 if nobody knows it better".into());
                }
                if schema["pattern"] == "^[A-Z]{3}$" && !re!(r"^[A-Z]{3}$").test(s) {
                    issue("Three capital letters, such as USD".into());
                }
            }
            Value::Number(n) => {
                let n = n.as_f64().unwrap_or_default();
                if expected == "integer" {
                    if n.fract() != 0. {
                        issue("Invalid input: expected int, received number".into());
                        return v.clone();
                    }
                    if n > 9007199254740991. {
                        issue("Too big: expected int to be <=9007199254740991".into());
                    }
                    if n < -9007199254740991. {
                        issue("Too small: expected int to be >=-9007199254740991".into());
                    }
                }
                if let Some(min) = schema["minimum"].as_f64()
                    && n < min
                {
                    issue(format!("Too small: expected number to be >={min}"));
                }
                if schema["exclusiveMinimum"] == 0 && n <= 0. {
                    issue("Too small: expected number to be >0".into());
                }
                if let Some(max) = schema["maximum"].as_f64()
                    && max != 9007199254740991.
                    && n > max
                {
                    issue(format!("Too big: expected number to be <={max}"));
                }
            }
            _ => {}
        }
    }
    v.clone()
}
fn length(schema: &Value, path: &str, errors: &mut Vec<String>, value: &Value) {
    let key = if schema["type"] == "array" { "Items" } else { "Length" };
    let (len, what, unit) = match value {
        // The schema counts Unicode code points, even where the log counts UTF-16 units.
        Value::String(s) => (s.chars().count() as f64, "string to have", " characters"),
        Value::Array(a) => (a.len() as f64, "array to have", " items"),
        _ => match value["length"].as_f64() {
            Some(n) => (n, "unknown to be", ""),
            None => return,
        },
    };
    if let Some(min) = schema[format!("min{key}")].as_f64()
        && len < min
    {
        errors.push(format!("Too small: expected {what} >={min}{unit} at {path}"));
    }
    if let Some(max) = schema[format!("max{key}")].as_f64()
        && len > max
    {
        errors.push(format!("Too big: expected {what} <={max}{unit} at {path}"));
    }
}

#[test]
fn wrong_types_can_have_length_errors_too() {
    let error = validate(&crate::lists::tools()[2], &json!({"text": [], "papers": "x".repeat(21)})).unwrap_err();
    assert_eq!(
        error,
        "MCP error -32602: Input validation error: Invalid arguments for tool add_note: Invalid input: expected string, received array at text\nToo small: expected array to have >=1 items at text\nInvalid input: expected array, received string at papers\nToo big: expected string to have <=20 characters at papers"
    );
}

use crate::garage::Found;
use glovebox_core::{
    days::{add_days, format_on, last_day_of, may_be_same},
    format::{Units, format_distance, format_guess, to_km, to_liters},
    jobs::{job_of, jobs_for},
    js::num::number,
    logbook::on_day,
    mileage::{Stand, contradicts, km_on, mileage_of},
    name::read_name,
    records::Entry,
    words::lower,
};
use glovebox_files::Done;

/// Only the fields the tool asked for, with defaults filled in.
pub struct Args(pub Value);
impl Args {
    pub fn get(&self, k: &str) -> Option<&str> {
        self.0[k].as_str()
    }
    pub fn s(&self, k: &str) -> &str {
        self.get(k).unwrap_or_default()
    }
    pub fn num(&self, k: &str) -> Option<f64> {
        self.0[k].as_f64()
    }
    pub fn yes(&self, k: &str) -> bool {
        self.0[k] == true
    }
    pub fn list(&self, k: &str) -> Vec<String> {
        self.0[k].as_array().into_iter().flatten().filter_map(|x| x.as_str().map(str::to_owned)).collect()
    }
    /// `None` if nobody knows it.
    pub fn km_of(&self, prefix: &str) -> Done<Option<f64>> {
        match (self.num(&format!("{prefix}miles")), self.num(&format!("{prefix}km"))) {
            (Some(_), Some(_)) => Err("Give the distance in miles or in km, but not both.".into()),
            (Some(miles), None) => Ok(Some(to_km(miles, Units::Us))),
            (_, km) => Ok(km.map(|km| to_km(km, Units::Metric))),
        }
    }
    pub fn liters_of(&self) -> Done<Option<f64>> {
        match (self.num("gallons"), self.num("liters")) {
            (Some(_), Some(_)) => Err("Give the amount in gallons or in liters, but not both.".into()),
            (Some(g), None) => Ok(Some(to_liters(g, Units::Us))),
            (_, l) => Ok(l.map(|l| to_liters(l, Units::Metric))),
        }
    }
    /// Refuses a reminder for a day or a mileage that is over already.
    pub fn due(&self, now: &Found) -> Done<Value> {
        let mut due = json!({});
        let on = self.get("due_on");
        let km = self.km_of("due_")?;
        if let Some(on) = on {
            check_day(on, now)?;
            if last_day_of(on) < now.care.today {
                return Err(format!("{} is over already, because today is {}. Check the year.", format_on(on), format_on(&now.care.today)).into());
            }
            due["on"] = on.into();
        }
        if let Some(km) = km {
            if let Some(current) = now.care.mileage.now
                && km <= current
            {
                return Err(format!(
                    "The car already has about {}. Give what the odometer will show when it is due, not how far away that is.",
                    format_guess(current, now.units)
                )
                .into());
            }
            due["odometer"] = km.into();
        }
        Ok(if due == json!({}) { Value::Null } else { due })
    }
}
/// A record has no empty lists.
pub fn some<T>(list: Vec<T>) -> Option<Vec<T>> {
    (!list.is_empty()).then_some(list)
}

/// Refuses what can't be right about an entry. without is the one that is being changed.
pub fn check(now: &Found, on: Option<&str>, km: Option<f64>, jobs: &[String], places: &[String], confirmed: bool, without: Option<&Entry>) -> Done<()> {
    if !jobs.is_empty() {
        let known = jobs_for(&now.looks);
        let missing = jobs
            .iter()
            .filter(|id| !known.iter().any(|job| job.id == *id))
            .map(|id| format!("{} ({id})", job_of(id).map_or(id.as_str(), |j| j.name)))
            .collect::<Vec<_>>();
        if !missing.is_empty() {
            return Err(format!("Glovebox has no such job for this car: {}. If it was really done, say so in the title instead.", missing.join(", ")).into());
        }
    }
    if !places.is_empty() {
        let known = places_of(&now.looks);
        let missing = places.iter().filter(|id| !known.iter().any(|p| p.id == **id)).cloned().collect::<Vec<_>>();
        if !missing.is_empty() {
            return Err(format!(
                "This car has no {}. Its places are: {}.",
                missing.join(" and no "),
                known.iter().map(|p| format!("{} ({})", p.id, lower(&p.name))).collect::<Vec<_>>().join(", ")
            )
            .into());
        }
    }
    let Some(on) = on else { return Ok(()) };
    check_day(on, now)?;
    let today = &now.care.today;
    if on > text::slice(today, 0, Some(text::len(on) as isize)) {
        return Err(format!(
            "{} is still to come, because today is {}. The log is for what has happened, and add_to_do is for what is planned.",
            format_on(on),
            format_on(today)
        )
        .into());
    }
    if let Some(km) = km
        && !confirmed
    {
        check_mileage(on, km, now, without)?;
    }
    Ok(())
}
fn check_day(on: &str, now: &Found) -> Done<()> {
    // Without this, February 31 would quietly become a day in March.
    if on.len() == 10 && add_days(on, 0.) != on {
        return Err(format!("There is no {on} in the calendar. Ask the owner which day is right.").into());
    }
    // Next year's cars are sold from summer on.
    if let Some(year) = read_name(&now.car.name).year
        && number(text::slice(on, 0, Some(4))) < number(&year) - 1.
    {
        return Err(format!("This car is from {year}, so {} can’t be right. Ask the owner which day it was.", format_on(on)).into());
    }
    Ok(())
}
/// The plan would leave such a mileage out without a word and count from its own estimate instead.
fn check_mileage(on: &str, km: f64, now: &Found, without: Option<&Entry>) -> Done<()> {
    let other_mileage = without.map(|e| mileage_of(&now.entries.iter().filter(|one| one.id() != e.id()).cloned().collect::<Vec<_>>(), &now.care.today));
    let mileage = other_mileage.as_ref().unwrap_or(&now.care.mileage);
    // Of two readings from one day, nobody knows which came first.
    let stands = mileage.stands.iter().filter(|s| !may_be_same(&s.on, on)).cloned().collect::<Vec<_>>();
    if let Some(other) = contradicts(&stands, &Stand { on: last_day_of(on), km }) {
        let units = now.units;
        let guess = km_on(mileage, on)
            .map(|g| format!(", and going by all its readings, the car had about {} {}", format_guess(g, units), on_day(on)))
            .unwrap_or_default();
        return Err(format!("Nothing was saved, because {} {} doesn’t fit the log. It has {} {}{guess}. Tell the owner and ask them to look again, because the day or one of the two readings must be wrong. If nobody can tell the mileage, leave it out. If the owner says that it is right, call this again with owner_confirmed.",format_distance(km,units),on_day(on),format_distance(other.km,units),on_day(&other.on)).into());
    }
    Ok(())
}
