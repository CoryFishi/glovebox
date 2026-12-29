//! Lets TypeScript call this crate by name: the page through WebAssembly, and the tests that compare every answer with the
//! one TypeScript gave. Values travel as JSON. What JSON has no word for is an object with one field, see
//! `tools/oracle/value.mjs`.

use crate::same::kept;
use base64::Engine;
use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::cell::RefCell;

/// The arguments of a call.
pub struct Given(Vec<Value>);

impl Given {
    pub fn new(all: Vec<Value>) -> Self {
        Self(all)
    }
    /// Argument `at`. One that is missing or `undefined` counts as `null`, so an `Option` takes it.
    pub fn get<T: DeserializeOwned + 'static>(&mut self, at: usize) -> Result<T, String> {
        let value = self.taken(at);
        if std::any::TypeId::of::<T>() == std::any::TypeId::of::<f64>()
            && let Some(name @ ("NaN" | "Infinity" | "-Infinity")) = value.get("$num").and_then(Value::as_str)
        {
            let number = serde::de::value::F64Deserializer::<serde_json::Error>::new(crate::js::num::number(name));
            return T::deserialize(number).map_err(|error| wrong(at, &error));
        }
        read(value).map_err(|error| wrong(at, &error))
    }
    fn taken(&mut self, at: usize) -> Value {
        self.0.get_mut(at).map(Value::take).filter(|value| value.get("$undef").is_none()).unwrap_or(Value::Null)
    }
    /// The same where `undefined` and `null` are two different things: `None` is `undefined`.
    pub fn maybe<T: DeserializeOwned + 'static>(&mut self, at: usize) -> Result<Option<T>, String> {
        if self.0.get(at).is_none_or(|value| value.get("$undef").is_some()) { Ok(None) } else { self.get(at).map(Some) }
    }
    /// A `Set`, or the keys and values of a `Map` as pairs.
    pub fn all<T: DeserializeOwned + 'static>(&mut self, at: usize) -> Result<Vec<T>, String> {
        let mut value = self.raw(at);
        let inside = ["$set", "$map"].iter().find_map(|name| value.get_mut(*name).map(Value::take)).unwrap_or(value);
        read(inside).map_err(|error| wrong(at, &error))
    }
    pub fn bytes(&mut self, at: usize) -> Result<Vec<u8>, String> {
        let bytes = self.0.get(at).and_then(|value| value.get("$bytes"));
        match bytes {
            Some(Value::String(text)) => base64::engine::general_purpose::STANDARD.decode(text).map_err(|error| error.to_string()),
            // The page puts them into the memory as they are.
            Some(Value::Number(number)) => Ok(HANDED.with_borrow_mut(|all| std::mem::take(&mut all[number.as_u64().unwrap_or_default() as usize]))),
            _ => Err(format!("argument {at}: bytes were expected")),
        }
    }
    /// As it came, so with a number where the page has handed the record over before.
    pub fn raw(&mut self, at: usize) -> Value {
        self.0.get_mut(at).map(Value::take).unwrap_or_default()
    }
    pub fn len(&self) -> usize {
        self.0.len()
    }
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

/// Numbers of kept records go to types that share them. A type that doesn't gets everything written out.
fn read<T: DeserializeOwned + 'static>(value: Value) -> Result<T, serde_json::Error> {
    let mut numbers = if kept::in_use() { numbers_in(&value) } else { 0 };
    let mut value = value;
    loop {
        let before = kept::looked_up();
        // Always from a reference, because every other way would be all of this code once more.
        let read = T::deserialize(&value);
        // One that nobody looked up was taken for an object with nothing in it, or for a plain value.
        if numbers == 0 || read.is_ok() && kept::looked_up() - before >= numbers {
            return read;
        }
        numbers = 0;
        value = kept::written_out(value);
    }
}
#[cold]
fn wrong(at: usize, error: &serde_json::Error) -> String {
    format!("argument {at}: {error}")
}
fn numbers_in(value: &Value) -> usize {
    match value {
        Value::Array(all) => all.iter().map(numbers_in).sum(),
        Value::Object(fields) if fields.contains_key("$ref") => 1,
        Value::Object(fields) => fields.values().map(numbers_in).sum(),
        _ => 0,
    }
}

pub type Answer = Result<Value, String>;

#[test]
fn numbers_can_be_outside_json() {
    let infinite = json!({"$num": "Infinity"});
    let nan = json!({"$num": "NaN"});
    let mut dates = Given::new(vec![json!("2026-01-01"), nan.clone()]);
    assert_eq!(call("days", "addDays", &mut dates), Some(Ok(json!("NaN-NaN-NaN"))));
    let mut economy = Given::new(vec![infinite, json!("us")]);
    assert_eq!(call("format", "formatEconomy", &mut economy), Some(Ok(json!("0.0 mpg"))));
    let mut distance = Given::new(vec![nan.clone(), json!("metric")]);
    assert_eq!(call("format", "fromKm", &mut distance), Some(Ok(nan)));
    let mut typed = Given::new(vec![json!("5".repeat(320))]);
    assert_eq!(call("format", "parseNumber", &mut typed), Some(Ok(json!({"$num":"Infinity"}))));
    let mut distance = Given::new(vec![json!(1e308), json!("us")]);
    assert_eq!(call("format", "toKm", &mut distance), Some(Ok(json!({"$num":"Infinity"}))));
}

/// What a function gives back, `null` for `None`.
pub fn say(value: impl Serialize) -> Answer {
    let before = kept::answers(true);
    let value = serde_json::to_value(value);
    kept::answers(before);
    said(value)
}
fn said(value: Result<Value, serde_json::Error>) -> Answer {
    value.map_err(|error| error.to_string())
}
/// The same for a function that gives back `undefined` where it has nothing.
pub fn or_undefined(value: Option<impl Serialize>) -> Answer {
    match value {
        Some(value) => say(value),
        None => Ok(json!({ "$undef": true })),
    }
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
pub fn say_bytes(bytes: Vec<u8>) -> Answer {
    if !cfg!(target_arch = "wasm32") {
        return Ok(json!({ "$bytes": base64::engine::general_purpose::STANDARD.encode(bytes) }));
    }
    SAID.with_borrow_mut(|all| {
        let place = json!({ "$bytes": [bytes.as_ptr() as usize, bytes.len()] });
        all.push(bytes);
        Ok(place)
    })
}

thread_local! {
    static HANDED: RefCell<Vec<Vec<u8>>> = const { RefCell::new(vec![]) };
    static SAID: RefCell<Vec<Vec<u8>>> = const { RefCell::new(vec![]) };
}
/// Makes room for bytes that come with the next question and says where they go.
pub fn hand(length: usize) -> *mut u8 {
    HANDED.with_borrow_mut(|all| {
        all.push(vec![0; length]);
        all.last_mut().map_or(std::ptr::null_mut(), Vec::as_mut_ptr)
    })
}
/// Before a question is answered: nobody needs the bytes of the last answer any more.
pub fn forget_said() {
    SAID.take();
}
/// After it: what was handed over for it can go.
pub fn forget_handed() {
    HANDED.take();
}

/// Whether this build answers to a function. The page says which ones it calls in `GLOVEBOX_ASKED`, such as
/// `days::addDays,` with the module as Rust calls it and the function as TypeScript does, and nothing else goes into its file.
pub const fn is_asked(module: &str, name: &str) -> bool {
    let Some(asked) = option_env!("GLOVEBOX_ASKED") else { return true };
    const fn is_at(all: &[u8], at: usize, part: &[u8], from: usize) -> bool {
        let length = part.len() - from;
        if at + length > all.len() {
            return false;
        }
        let mut i = 0;
        while i < length {
            if all[at + i] != part[from + i] {
                return false;
            }
            i += 1;
        }
        true
    }
    let (asked, module, name) = (asked.as_bytes(), module.as_bytes(), name.as_bytes());
    let from = "glovebox_core::".len();
    let mut at = 0;
    while at < asked.len() {
        let colon = at + module.len() - from;
        if is_at(asked, at, module, from) && is_at(asked, colon, b"::", 0) && is_at(asked, colon + 2, name, 0) && is_at(asked, colon + 2 + name.len(), b",", 0)
        {
            return true;
        }
        while asked[at] != b',' {
            at += 1;
        }
        at += 1;
    }
    false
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
        #[allow(clippy::match_single_binding)]
        pub fn call(name: &str, #[allow(unused)] given: &mut $crate::bridge::Given) -> Option<$crate::bridge::Answer> {
            #[allow(unused_imports)]
            use $crate::bridge::{say, or_undefined, say_number, say_set, say_map, say_bytes};
            match name {
                $($name if const { $crate::bridge::is_asked(module_path!(), $name) } => Some((|#[allow(unused)] $given: &mut $crate::bridge::Given| -> $crate::bridge::Answer { $answer })(given)),)*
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
    "car" => car,
    "care" => care,
    "checks" => checks,
    "checkup" => checkup,
    "clues" => clues,
    "codes" => codes,
    "compare" => compare,
    "copy" => copy,
    "costs" => costs,
    "days" => days,
    "demo" => demo,
    "demo-logs" => demo_logs,
    "elm" => elm,
    "find" => find,
    "finder/bought" => finder::bought,
    "finder/fits" => finder::fits,
    "finder/for-claude" => finder::for_claude,
    "finder/last" => finder::last,
    "finder/list" => finder::list,
    "finder/naming" => finder::naming,
    "finder/numbers" => finder::numbers,
    "finder/stores" => finder::stores,
    "finder/supplies" => finder::supplies,
    "finder/supply-list" => finder::supply_list,
    "finder/suspects" => finder::suspects,
    "finder/takes" => finder::takes,
    "finder/where" => finder::offers,
    "fixes" => fixes,
    "for-claude" => for_claude,
    "format" => format,
    "frames" => frames,
    "fuel" => fuel,
    "guard" => guard,
    "job-list" => job_list,
    "jobs" => jobs,
    "logbook" => logbook,
    "looks" => looks,
    "makes" => makes,
    "mileage" => mileage,
    "models/honda-civic-hybrid-2026" => models::honda_civic_hybrid_2026,
    "models/index" => models,
    "models/model" => models::model,
    "models/pontiac-torrent-2008" => models::pontiac_torrent_2008,
    "models/value" => models::value,
    "name" => name,
    "now" => now,
    "parts" => parts,
    "places" => places,
    "pretend" => pretend,
    "qr" => qr,
    "readings" => readings,
    "records" => records,
    "report" => report,
    "stories" => stories,
    "suggestions" => suggestions,
    "symptom-list" => symptom_list,
    "symptoms" => symptoms,
    "versions" => versions,
    "vin" => vin,
    "words" => words,
    "zip" => zip,
    "papers/csv" => papers::csv,
    "papers/file-paper" => papers::file_paper,
    "papers/file-type" => papers::file_type,
    "papers/filing" => papers::filing,
    "papers/history" => papers::history,
    "papers/history-beside" => papers::history_beside,
    "papers/history-blocks" => papers::history_blocks,
    "papers/history-columns" => papers::history_columns,
    "papers/history-events" => papers::history_events,
    "papers/history-flat" => papers::history_flat,
    "papers/history-grid" => papers::history_grid,
    "papers/history-heads" => papers::history_heads,
    "papers/history-letters" => papers::history_letters,
    "papers/history-report" => papers::history_report,
    "papers/history-sides" => papers::history_sides,
    "papers/history-stacked" => papers::history_stacked,
    "papers/history-told" => papers::history_told,
    "papers/history-words" => papers::history_words,
    "papers/job-words" => papers::job_words,
    "papers/listed" => papers::listed,
    "papers/made-out" => papers::made_out,
    "papers/matters" => papers::matters,
    "papers/moving" => papers::moving,
    "papers/pages" => papers::pages,
    "papers/pieces" => papers::pieces,
    "papers/reminders" => papers::reminders,
    "papers/rows" => papers::rows,
    "papers/same-page" => papers::same_page,
    "papers/stack" => papers::stack,
    "papers/table" => papers::table,
    "papers/table-about" => papers::table_about,
    "papers/table-beside" => papers::table_beside,
    "papers/table-blocks" => papers::table_blocks,
    "papers/table-cars" => papers::table_cars,
    "papers/table-cells" => papers::table_cells,
    "papers/table-codes" => papers::table_codes,
    "papers/table-columns" => papers::table_columns,
    "papers/table-days" => papers::table_days,
    "papers/table-entries" => papers::table_entries,
    "papers/table-facts" => papers::table_facts,
    "papers/table-format" => papers::table_format,
    "papers/table-groups" => papers::table_groups,
    "papers/table-heads" => papers::table_heads,
    "papers/table-items" => papers::table_items,
    "papers/table-line" => papers::table_line,
    "papers/table-numbers" => papers::table_numbers,
    "papers/table-pairs" => papers::table_pairs,
    "papers/table-sections" => papers::table_sections,
    "papers/table-title" => papers::table_title,
    "papers/table-turned" => papers::table_turned,
    "papers/table-work" => papers::table_work,
    "papers/twins" => papers::twins,
    "papers/visit" => papers::visit,
    "papers/visit-advice" => papers::visit_advice,
    "papers/visit-car" => papers::visit_car,
    "papers/visit-clauses" => papers::visit_clauses,
    "papers/visit-day" => papers::visit_day,
    "papers/visit-fuel" => papers::visit_fuel,
    "papers/visit-halves" => papers::visit_halves,
    "papers/visit-headings" => papers::visit_headings,
    "papers/visit-items" => papers::visit_items,
    "papers/visit-jobs" => papers::visit_jobs,
    "papers/visit-kind" => papers::visit_kind,
    "papers/visit-lines" => papers::visit_lines,
    "papers/visit-mileage" => papers::visit_mileage,
    "papers/visit-money" => papers::visit_money,
    "papers/visit-moods" => papers::visit_moods,
    "papers/visit-note" => papers::visit_note,
    "papers/visit-number" => papers::visit_number,
    "papers/visit-others" => papers::visit_others,
    "papers/visit-parts" => papers::visit_parts,
    "papers/visit-past" => papers::visit_past,
    "papers/visit-private" => papers::visit_private,
    "papers/visit-same" => papers::visit_same,
    "papers/visit-shop" => papers::visit_shop,
    "papers/visit-split" => papers::visit_split,
    "papers/visit-text" => papers::visit_text,
    "papers/visit-told" => papers::visit_told,
    "papers/visit-vin" => papers::visit_vin,
    "papers/visit-words" => papers::visit_words,
    "papers/visit-zones" => papers::visit_zones,
    "papers/which-car" => papers::which_car,
    "papers/workbook" => papers::workbook,
}
