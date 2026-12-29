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
        Effect::Looks => json!({"readOnlyHint":true,"openWorldHint":false}),
        Effect::Adds | Effect::Changes => {
            json!({"readOnlyHint":false,"destructiveHint":false,"idempotentHint":matches!(effect,Effect::Changes),"openWorldHint":false})
        }
        Effect::Replaces => json!({"readOnlyHint":false,"destructiveHint":true,"openWorldHint":false}),
    };
    let mut input = json!({"type":"object","properties":properties});
    if name != "list_cars" {
        input["$schema"] = "http://json-schema.org/draft-07/schema#".into();
    }
    if !required.is_empty() {
        input["required"] = json!(required);
    }
    json!({"name":name,"title":title,"description":description,"inputSchema":input,"annotations":annotations,"execution":{"taskSupport":"forbidden"}})
}
pub fn described(mut schema: Value, description: &str) -> Value {
    schema["description"] = description.into();
    schema
}
pub fn job() -> Value {
    json!({"type":"string","enum":JOBS.iter().map(|j|j.id).collect::<Vec<_>>()})
}
pub fn symptom() -> Value {
    json!({"type":"string","enum":SYMPTOMS.iter().map(|s|s.id).collect::<Vec<_>>()})
}
pub fn jobs() -> Value {
    json!({"default":[],"maxItems":30,"type":"array","items":job()})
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
    json!({"maxItems":20,"type":"array","items":{"type":"string","enum":ids}})
}
const DAY: &str = r"^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$";
pub fn day() -> Value {
    json!({"type":"string","pattern":DAY})
}
pub fn words(most: usize) -> Value {
    json!({"type":"string","minLength":1,"maxLength":most})
}
pub fn car() -> Value {
    json!({"description":"The car’s name or a part of it, such as “Torrent”, or what its owner calls it. Only needed if there are several cars.","type":"string"})
}
pub fn miles() -> Value {
    json!({"description":"What the odometer showed then, in miles. Leave it out if the owner doesn’t know. Never estimate it.","type":"number","minimum":0,"maximum":2000000})
}
pub fn km() -> Value {
    json!({"description":"The same in kilometers, instead of miles","type":"number","minimum":0,"maximum":2000000})
}
pub fn papers() -> Value {
    json!({"description":"The papers behind it, each by its key, its name in the inbox, or the path of any other file","maxItems":20,"type":"array","items":{"type":"string","minLength":1,"maxLength":1000}})
}
pub fn owner_confirmed() -> Value {
    json!({"default":false,"description":"Saves it although it doesn’t fit the rest of the log. Only after this tool has refused it and the owner said that it is right as it is.","type":"boolean"})
}
pub fn cost() -> Value {
    json!({"type":"object","properties":{"amount":{"type":"number","minimum":0,"maximum":10000000},"currency":{"type":"string","pattern":"^[A-Z]{3}$","description":"Three letters, such as USD"}},"required":["amount","currency"]})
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
                let out = a.iter().enumerate().map(|(i, one)| checked(&schema["items"], Some(one), &format!("{path}[{i}]"), errors)).collect();
                length(schema, path, errors, a.len(), "array", "Items", "items");
                return Value::Array(out);
            }
            Value::String(s) => {
                if schema["minLength"] == 1 {
                    let s = text::trim(s);
                    length(schema, path, errors, text::len(s), "string", "Length", "characters");
                    return s.into();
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
fn length(schema: &Value, path: &str, errors: &mut Vec<String>, len: usize, what: &str, key: &str, unit: &str) {
    if let Some(min) = schema[format!("min{key}")].as_u64()
        && (len as u64) < min
    {
        errors.push(format!("Too small: expected {what} to have >={min} {unit} at {path}"));
    }
    if let Some(max) = schema[format!("max{key}")].as_u64()
        && len as u64 > max
    {
        errors.push(format!("Too big: expected {what} to have <={max} {unit} at {path}"));
    }
}
