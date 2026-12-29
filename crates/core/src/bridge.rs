//! Lets TypeScript call this crate by name: the page through WebAssembly, and the tests that compare every answer with the
//! one TypeScript gave. Values travel as JSON. What JSON has no word for is an object with one field, see
//! `tools/oracle/value.mjs`.

use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Value, json};

/// The arguments of a call.
pub struct Given(Vec<Value>);

impl Given {
    pub fn new(all: Vec<Value>) -> Self {
        Self(all)
    }
    /// Argument `at`. One that is missing or `undefined` counts as `null`, so an `Option` takes it.
    pub fn get<T: DeserializeOwned>(&mut self, at: usize) -> Result<T, String> {
        let value = self.0.get_mut(at).map(Value::take).filter(|value| value.get("$undef").is_none()).unwrap_or(Value::Null);
        serde_json::from_value(value).map_err(|error| format!("argument {at}: {error}"))
    }
    /// The same where `undefined` and `null` are two different things: `None` is `undefined`.
    pub fn maybe<T: DeserializeOwned>(&mut self, at: usize) -> Result<Option<T>, String> {
        if self.0.get(at).is_none_or(|value| value.get("$undef").is_some()) { Ok(None) } else { self.get(at).map(Some) }
    }
    /// A `Set`, or the keys and values of a `Map` as pairs.
    pub fn all<T: DeserializeOwned>(&mut self, at: usize) -> Result<Vec<T>, String> {
        let mut value = self.0.get_mut(at).map(Value::take).unwrap_or(Value::Null);
        let inside = ["$set", "$map"].iter().find_map(|name| value.get_mut(*name).map(Value::take)).unwrap_or(value);
        serde_json::from_value(inside).map_err(|error| format!("argument {at}: {error}"))
    }
    pub fn bytes(&mut self, at: usize) -> Result<Vec<u8>, String> {
        use base64::Engine;
        let text = self.0.get(at).and_then(|value| value.get("$bytes")).and_then(Value::as_str).ok_or_else(|| format!("argument {at}: bytes were expected"))?;
        base64::engine::general_purpose::STANDARD.decode(text).map_err(|error| error.to_string())
    }
    pub fn len(&self) -> usize {
        self.0.len()
    }
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

pub type Answer = Result<Value, String>;

/// What a function gives back, `null` for `None`.
pub fn say(value: impl Serialize) -> Answer {
    serde_json::to_value(value).map_err(|error| error.to_string())
}
/// The same for a function that gives back `undefined` where it has nothing.
pub fn or_undefined(value: Option<impl Serialize>) -> Answer {
    value.map_or_else(|| Ok(json!({ "$undef": true })), say)
}
/// A number that can be NaN or endless.
pub fn say_number(value: f64) -> Answer {
    if value.is_finite() { say(value) } else { Ok(json!({ "$num": if value.is_nan() { "NaN" } else if value > 0.0 { "Infinity" } else { "-Infinity" } })) }
}
pub fn say_set(all: impl IntoIterator<Item = impl Serialize>) -> Answer {
    Ok(json!({ "$set": say(all.into_iter().collect::<Vec<_>>())? }))
}
pub fn say_map(all: impl IntoIterator<Item = (impl Serialize, impl Serialize)>) -> Answer {
    Ok(json!({ "$map": say(all.into_iter().collect::<Vec<_>>())? }))
}
pub fn say_bytes(bytes: &[u8]) -> Answer {
    use base64::Engine;
    Ok(json!({ "$bytes": base64::engine::general_purpose::STANDARD.encode(bytes) }))
}

/// Names what TypeScript can call in a module. `None` if it has no function of that name.
///
/// ```ignore
/// bridge! {
///     "addDays" => |given| say(add_days(&given.get::<String>(0)?, given.get(1)?)),
/// }
/// ```
#[macro_export]
macro_rules! bridge {
    ($($name:literal => |$given:ident| $answer:expr),* $(,)?) => {
        pub fn call(name: &str, #[allow(unused)] given: &mut $crate::bridge::Given) -> Option<$crate::bridge::Answer> {
            #[allow(unused_imports)]
            use $crate::bridge::{say, or_undefined, say_number, say_set, say_map, say_bytes};
            match name {
                $($name => Some((|#[allow(unused)] $given: &mut $crate::bridge::Given| -> $crate::bridge::Answer { $answer })(given)),)*
                _ => None,
            }
        }
        /// What `call` answers to.
        pub const NAMES: &[&str] = &[$($name),*];
    };
}

macro_rules! modules {
    ($($path:literal => $($module:ident)::+),* $(,)?) => {
        /// Calls a function by the name of its file and its own: `call("papers/visit", "visitsIn", …)`.
        pub fn call(module: &str, name: &str, given: &mut Given) -> Option<Answer> {
            match module {
                $($path => $crate::$($module)::+::call(name, given),)*
                _ => None,
            }
        }
        /// Every module TypeScript can call, with its functions.
        pub const MODULES: &[(&str, &[&str])] = &[$(($path, $crate::$($module)::+::NAMES)),*];
    };
}

modules! {
    "days" => days,
    "format" => format,
    "guard" => guard,
    "name" => name,
    "papers/pieces" => papers::pieces,
    "records" => records,
    "versions" => versions,
    "vin" => vin,
    "words" => words,
}
