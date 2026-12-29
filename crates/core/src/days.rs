//! Days as owners remember them: '2026-12-27', or only '2026-12' or '2026'. They are about the calendar on the wall, so no
//! time zone may move them.

use crate::js::{Date, num::round, text::len};

const INVALID: &str = "NaN-NaN-NaN";
const DAY: i64 = 86_400_000;
// A calendar repeats every 400 years, even at the ends of the range of a date.
const CYCLE: i64 = 146_097;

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
    Date::parse(at).map_or_else(|| INVALID.into(), day_of)
}

fn parts(day: &str) -> Option<(i32, i32, i32)> {
    let mut parts = day.split('-').zip([4, 2, 2]).map(
        |(part, width)| {
            if part.len() == width && part.bytes().all(|c| c.is_ascii_digit()) { part.parse().ok() } else { None }
        },
    );
    let year = parts.next()??;
    let month = parts.next().unwrap_or(Some(1))?;
    let date = parts.next().unwrap_or(Some(1))?;
    ((1..=12).contains(&month) && (1..=31).contains(&date)).then_some((year, month, date))
}

/// The first day it could have been. Midnight in UTC, only for counting days. February 31 runs over into March.
fn start(day: &str) -> Option<Date> {
    let (year, month, date) = parts(day)?;
    Some(Date::utc(year, month, date))
}

pub fn add_days(day: &str, days: f64) -> String {
    let Some(start) = start(day) else { return INVALID.into() };
    let days = (start.0 / DAY) as f64 + round(days);
    if !(-100_000_000.0..=100_000_000.0).contains(&days) {
        return INVALID.into();
    }
    let days = days as i64;
    let (year, month, day) = Date(days % CYCLE * DAY).utc_day();
    written((year + (days / CYCLE) as i32 * 400, month, day))
}

/// January 31 and one month is the last day of February.
pub fn add_months(day: &str, months: f64) -> String {
    let Some(start) = start(day) else { return INVALID.into() };
    let (year, month, wanted) = start.utc_day();
    let there = f64::from(year * 12) + (f64::from(month - 1) + months).trunc();
    if !(-271_821.0 * 12.0..276_000.0 * 12.0).contains(&there) {
        return INVALID.into();
    }
    let year = (there as i32).div_euclid(12);
    let month = (there as i32).rem_euclid(12) + 1;
    // Date.UTC reads the years 0 through 99 as 1900 through 1999.
    let last_year = if (0..100).contains(&year) { year + 1900 } else { year % 400 };
    let (_, _, last) = Date::utc(last_year, month + 1, 0).utc_day();
    let first = Date::utc(year % 400, month, 1).0 / DAY + i64::from(year / 400) * CYCLE;
    if first < -100_000_000 || first + i64::from(last) - 1 > 100_000_000 {
        return INVALID.into();
    }
    written((year, month as u32, wanted.min(last)))
}

/// Whether the calendar has it. `add_days` would quietly turn February 31 into a day in March.
pub fn is_day(day: &str) -> bool {
    re!(r"^\d{4}(-\d\d){0,2}$").test(day)
        && parts(day).is_some()
        && if day.len() < 10 { add_months(day, 0.0).starts_with(day) } else { add_days(day, 0.0) == day }
}

/// The last day it could have been: '2026-08' becomes '2026-08-31'.
pub fn last_day_of(day: &str) -> String {
    if len(day) == 10 { day.to_owned() } else { add_days(&add_months(day, if len(day) == 7 { 1.0 } else { 12.0 }), -1.0) }
}

/// Whether both can be the same day, although one may only name the month or the year.
pub fn may_be_same(a: &str, b: &str) -> bool {
    a.starts_with(b) || b.starts_with(a)
}

/// Negative if `to` is the earlier one.
pub fn days_between(from: &str, to: &str) -> f64 {
    let (Some(to), Some(from)) = (start(to), start(from)) else { return f64::NAN };
    round((to.0 - from.0) as f64 / DAY as f64)
}

/// 'Dec 27, 2026', 'Dec 2026' or '2026'
pub fn format_on(day: &str) -> String {
    let parts = day.split('-').count();
    if parts == 1 {
        return day.into();
    }
    let Some(start) = start(day) else { return "Invalid Date".into() };
    let (year, month, date) = start.utc_day();
    let year = year.max(1);
    if parts == 3 { format!("{} {date}, {year}", month_name(month)) } else { format!("{} {year}", month_name(month)) }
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
    "daysBetween" => |given| say_number(days_between(&given.get::<String>(0)?, &given.get::<String>(1)?)),
    "formatOn" => |given| say(format_on(&given.get::<String>(0)?)),
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bad_calendar_days_stay_invalid() {
        assert_eq!(format_on("2026-13"), "Invalid Date");
        assert_eq!(add_days("2026-1-1", 0.), "NaN-NaN-NaN");
        assert_eq!(add_months("2026-02-32", 1.), "NaN-NaN-NaN");
        assert_eq!(last_day_of("9999-12"), "NaN-NaN-NaN");
        assert!(days_between("2026", "x").is_nan());
        assert_eq!(add_days("2026-02-31", 0.), "2026-03-03");
    }

    #[test]
    fn adds_to_the_month_before_dropping_the_fraction() {
        assert_eq!(add_months("2026-02-28", -0.1), "2026-01-28");
        assert_eq!(add_months("2026-01-31", -0.1), "2026-01-31");
        assert_eq!(add_months("0000-02-29", 0.), "0-02-28");
        assert_eq!(format_on("0000-02-29"), "Feb 29, 1");
    }

    #[test]
    fn calendar_has_a_limit() {
        assert_eq!(add_days("2026-02-28", 1e50), "NaN-NaN-NaN");
        assert_eq!(add_months("2026-02-28", 2147483647.), "NaN-NaN-NaN");
        assert_eq!(add_days("2026-01-01", -100_000_000.), "-271765-04-21");
        assert_eq!(add_days("2026-01-01", 100_000_000.), "NaN-NaN-NaN");
    }
}
