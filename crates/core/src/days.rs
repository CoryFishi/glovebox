//! Days as owners remember them: '2026-12-27', or only '2026-12' or '2026'. They are about the calendar on the wall, so no
//! time zone may move them.

use crate::js::{Date, num::round};

const MONTHS: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/// 'Dec', for a month counted from 1
pub(crate) fn month_name(month: u32) -> &'static str {
    MONTHS[month as usize - 1]
}

fn written((year, month, day): (i32, u32, u32)) -> String {
    format!("{year}-{month:02}-{day:02}")
}

/// The day of a moment, where the owner is.
pub fn day_of(at: Date) -> String {
    written(at.local_day())
}
/// The same for a moment as a record has it. One that doesn't exist looks as in JavaScript.
pub fn day_of_text(at: &str) -> String {
    Date::parse(at).map_or_else(|| "NaN-NaN-NaN".into(), day_of)
}

fn parts(day: &str) -> Option<(i32, i32, i32)> {
    let mut parts = day.split('-').map(|part| part.parse().ok());
    let year = parts.next()??;
    let month = parts.next().unwrap_or(Some(1))?;
    let date = parts.next().unwrap_or(Some(1))?;
    ((1..=12).contains(&month) && (1..=31).contains(&date)).then_some((year, month, date))
}

/// The first day it could have been. Midnight in UTC, only for counting days. February 31 runs over into March.
fn start(day: &str) -> Date {
    let (year, month, date) = parts(day).unwrap_or((1970, 1, 1));
    Date::utc(year, month, date)
}

pub fn add_days(day: &str, days: f64) -> String {
    written(Date(start(day).0 + round(days) as i64 * 86_400_000).utc_day())
}

/// January 31 and one month is the last day of February.
pub fn add_months(day: &str, months: f64) -> String {
    let (year, month, wanted) = start(day).utc_day();
    let there = month as i32 + months.trunc() as i32;
    let (_, _, last) = Date::utc(year, there + 1, 0).utc_day();
    written(Date::utc(year, there, wanted.min(last) as i32).utc_day())
}

/// Whether the calendar has it. `add_days` would quietly turn February 31 into a day in March.
pub fn is_day(day: &str) -> bool {
    re!(r"^\d{4}(-\d\d){0,2}$").test(day)
        && parts(day).is_some()
        && if day.len() < 10 { add_months(day, 0.0).starts_with(day) } else { add_days(day, 0.0) == day }
}

/// The last day it could have been: '2026-08' becomes '2026-08-31'.
pub fn last_day_of(day: &str) -> String {
    if day.len() == 10 { day.to_owned() } else { add_days(&add_months(day, if day.len() == 7 { 1.0 } else { 12.0 }), -1.0) }
}

/// Whether both can be the same day, although one may only name the month or the year.
pub fn may_be_same(a: &str, b: &str) -> bool {
    a.starts_with(b) || b.starts_with(a)
}

/// Negative if `to` is the earlier one.
pub fn days_between(from: &str, to: &str) -> f64 {
    round((start(to).0 - start(from).0) as f64 / 86_400_000.0)
}

/// 'Dec 27, 2026', 'Dec 2026' or '2026'
pub fn format_on(day: &str) -> String {
    let (year, month, date) = start(day).utc_day();
    match day.split('-').count() {
        1 => day.to_owned(),
        3 => format!("{} {date}, {year}", month_name(month)),
        _ => format!("{} {year}", month_name(month)),
    }
}

/// A moment, or the text of one.
#[derive(serde::Deserialize)]
#[serde(untagged)]
enum Moment {
    At(Date),
    Text(String),
}

bridge! {
    "dayOf" => |given| say(match given.get::<Moment>(0)? { Moment::At(at) => day_of(at), Moment::Text(at) => day_of_text(&at) }),
    "addDays" => |given| say(add_days(&given.get::<String>(0)?, given.get(1)?)),
    "addMonths" => |given| say(add_months(&given.get::<String>(0)?, given.get(1)?)),
    "isDay" => |given| say(is_day(&given.get::<String>(0)?)),
    "lastDayOf" => |given| say(last_day_of(&given.get::<String>(0)?)),
    "mayBeSame" => |given| say(may_be_same(&given.get::<String>(0)?, &given.get::<String>(1)?)),
    "daysBetween" => |given| say(days_between(&given.get::<String>(0)?, &given.get::<String>(1)?)),
    "formatOn" => |given| say(format_on(&given.get::<String>(0)?)),
}
