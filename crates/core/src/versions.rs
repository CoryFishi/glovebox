//! One record can be changed in two places at once: by the owner in a form, by Claude through its connector, or on another
//! device. Then a change goes on top of what is there by now, field by field. If the newer record simply won, what the other
//! one had changed would be gone.

use crate::{
    bridge::{self, Given},
    js::Date,
    records::{Entry, GloveboxRecord, Kind, happened_on},
    same::kept,
};
use indexmap::IndexSet;
use serde::Deserialize;
use serde_json::{Map, Value};

/// A record as somebody found it, and what they made of it. Without `before` it is new.
#[derive(Clone, PartialEq, Debug, serde::Serialize, serde::Deserialize)]
pub struct Change {
    pub before: Option<GloveboxRecord>,
    pub after: GloveboxRecord,
}

/// What is there by now, with the change. Where both changed the same field, the change wins, unless it `is_undo`.
pub fn on_top(there: &GloveboxRecord, change: &Change, is_undo: bool) -> GloveboxRecord {
    record(on_top_of(&json(there), change.before.as_ref().map(json).as_ref(), &json(&change.after), is_undo))
}
fn json(record: &GloveboxRecord) -> Value {
    serde_json::to_value(record).unwrap_or_default()
}
fn record(json: Value) -> GloveboxRecord {
    GloveboxRecord::deserialize(&json).expect("two records of one kind make a third one")
}
fn at(json: &Value) -> &str {
    json["at"].as_str().unwrap_or_default()
}

fn on_top_of(there: &Value, before: Option<&Value>, after: &Value, is_undo: bool) -> Value {
    // Not by their times. After a clock ran ahead, two changes to one record can both be a millisecond newer than it.
    if is_same(Some(there), Some(after)) || before.is_some_and(|before| at(there) <= at(before)) {
        return after.clone();
    }
    let newest = if at(there) > at(after) { there } else { after };
    let mut both = joined(Some(there), Some(before.unwrap_or(&Value::Object(Map::new()))), Some(after), is_undo, "").unwrap_or_default();
    both["at"] = at(newest).into();
    if is_same(Some(&both), Some(newest)) {
        return newest.clone();
    }
    // Later than both, so that nobody takes it for one of them.
    both["at"] = later(at(newest)).into();
    both
}
fn later(at: &str) -> String {
    Date::parse(at).map_or_else(|| at.to_owned(), |at| Date(at.0 + 1).iso())
}

/// One record from two, if nobody knows what it was before they went apart.
pub fn together(one: &GloveboxRecord, other: &GloveboxRecord) -> GloveboxRecord {
    let (older, newer) = if one.at() > other.at() { (other, one) } else { (one, other) };
    // Every device fills these in. Anything else is written once and only gets copied.
    if matches!(newer.kind(), Kind::Car | Kind::Plan) { on_top(older, &Change { before: None, after: newer.clone() }, false) } else { newer.clone() }
}

/// Takes a change back, and nothing else that has happened to the record since.
pub fn taken_back(there: &GloveboxRecord, before: &GloveboxRecord, after: &GloveboxRecord) -> GloveboxRecord {
    record(taken_back_of(&json(there), &json(before), &json(after)))
}
fn taken_back_of(there: &Value, before: &Value, after: &Value) -> Value {
    let mut back = before.clone();
    // A note without a day is from when it was written, and it gets a new time here.
    if let Ok(note @ Entry::Note(_)) = Entry::deserialize(before) {
        back["on"] = happened_on(&note).into();
    }
    back["at"] = Date::now().iso().max(later(at(after))).into();
    on_top_of(there, Some(after), &back, true)
}

/// Whether two values say the same, where `None` is `undefined`. The order of their fields says nothing.
pub fn is_same(one: Option<&Value>, other: Option<&Value>) -> bool {
    match (one, other) {
        (Some(Value::Number(a)), Some(Value::Number(b))) => a.as_f64() == b.as_f64(),
        (Some(Value::Array(a)), Some(Value::Array(b))) => a.len() == b.len() && a.iter().zip(b).all(|(a, b)| is_same(Some(a), Some(b))),
        (Some(Value::Object(a)), Some(Value::Object(b))) => {
            a.len() == b.len() && a.iter().all(|(name, value)| b.get(name).is_some_and(|other| is_same(Some(value), Some(other))))
        }
        _ => one == other,
    }
}
/// The same for two records.
pub fn same_records(one: &GloveboxRecord, other: &GloveboxRecord) -> bool {
    is_same(Some(&json(one)), Some(&json(other)))
}
/// The same with `undefined` taken for `null`
fn is_same_or_nothing(one: Option<&Value>, other: Option<&Value>) -> bool {
    is_same(Some(one.unwrap_or(&Value::Null)), Some(other.unwrap_or(&Value::Null)))
}

/// Fields that only make sense as a whole. Half of one price and half of another would be a third one.
const WHOLE: &[&str] = &["cost", "over", "due", "every", "looks", "codes", "auto", "read", "turned", "open", "buy"];

fn joined(there: Option<&Value>, before: Option<&Value>, after: Option<&Value>, is_undo: bool, name: &str) -> Option<Value> {
    // A new car says `vinEnd: null`, which takes nothing away from what is known about it.
    if is_same_or_nothing(before, after) {
        return there.cloned();
    }
    let winner = if is_undo && !is_same_or_nothing(there, before) { there } else { after };
    if WHOLE.contains(&name) {
        return winner.cloned();
    }
    let all = || [there, before, after].into_iter().flatten();
    if all().all(Value::is_array) {
        let list = |value: Option<&Value>| value.and_then(Value::as_array).cloned().unwrap_or_default();
        let (theirs, known, mine) = (list(there), list(before), list(after));
        // Lists of texts and numbers. Two objects are never the same one.
        let has = |list: &[Value], one: &Value| !one.is_object() && !one.is_array() && list.iter().any(|other| is_same(Some(one), Some(other)));
        let mut kept: Vec<Value> = theirs.into_iter().filter(|one| has(&mine, one) || !has(&known, one)).collect();
        let more: Vec<Value> = mine.into_iter().filter(|one| !has(&known, one) && !has(&kept, one)).collect();
        kept.extend(more);
        return if after.is_none() && kept.is_empty() { None } else { Some(kept.into()) };
    }
    if all().all(Value::is_object) {
        let fields = |value: Option<&Value>| value.and_then(Value::as_object).cloned().unwrap_or_default();
        let (theirs, known, mine) = (fields(there), fields(before), fields(after));
        let names: IndexSet<&String> = [&theirs, &known, &mine].into_iter().flat_map(Map::keys).collect();
        let fields: Map<String, Value> =
            names.into_iter().filter_map(|name| Some((name.clone(), joined(theirs.get(name), known.get(name), mine.get(name), is_undo, name)?))).collect();
        return if after.is_none() && fields.is_empty() { None } else { Some(fields.into()) };
    }
    winner.cloned()
}

/// The page wants the very record back that it gave, if that is the answer, and the fields of others in the order they had.
fn on_page(given: &mut Given, answer: impl FnOnce(&Value, Option<&Value>, &Value) -> Value) -> bridge::Answer {
    let (there, mut change) = (given.raw(0), given.raw(1));
    let (before, after) = (change["before"].take(), change["after"].take());
    let [first, second, third] = [&there, &before, &after].map(|record| kept::written_out(record.clone()));
    let answer = answer(&first, Some(&second).filter(|before| !before.is_null()), &third);
    let known = [(&third, after), (&first, there)].into_iter().find(|(record, _)| **record == answer);
    Ok(known.map_or(answer, |(_, record)| record))
}

bridge! {
    "onTop" => |given| {
        let is_undo = given.get::<Option<bool>>(2)?.unwrap_or(false);
        on_page(given, |there, before, after| on_top_of(there, before, after, is_undo))
    },
    "together" => |given| say(together(&given.get(0)?, &given.get(1)?)),
    "takenBack" => |given| on_page(given, |there, before, after| taken_back_of(there, before.unwrap_or(&Value::Null), after)),
    "isSame" => |given| say(is_same(given.maybe::<Value>(0)?.as_ref(), given.maybe::<Value>(1)?.as_ref())),
}
