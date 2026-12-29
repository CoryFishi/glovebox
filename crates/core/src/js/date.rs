//! Moments, in milliseconds as in JavaScript.

use super::host;
use chrono::{DateTime, Datelike, NaiveDate, TimeZone, Timelike, Utc};
use serde::{Deserialize, Serialize};
use std::cell::Cell;

/// A moment. One that doesn't exist, such as `new Date('x')`, is `None` wherever it can come up.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug, Hash)]
pub struct Date(pub i64);

thread_local!(static FIXED: Cell<Option<i64>> = const { Cell::new(None) });

impl Date {
    /// `new Date()`
    pub fn now() -> Self {
        Self(FIXED.get().unwrap_or_else(host::now))
    }
    /// From now on it is this moment, on this thread. For tests.
    pub fn fix(now: Option<i64>) {
        FIXED.set(now);
    }

    /// `new Date(text)` for the forms Glovebox writes: '2026-12-27', '2026-12-27T10:30:00Z' and the same with parts of a
    /// second or another time zone. A time without a zone is local.
    pub fn parse(text: &str) -> Option<Self> {
        // A short number alone is a month or a year, at local midnight.
        if text.len() < 4 && text.bytes().all(|byte| byte.is_ascii_digit()) {
            let (year, month) = match text.parse::<i32>().ok()? {
                0 => (2000, 1),
                m @ 1..=12 => (2001, m as u32),
                13..=31 => return None,
                y @ 32..=49 => (2000 + y, 1),
                y @ 50..=99 => (1900 + y, 1),
                y => (y, 1),
            };
            return host::from_local(NaiveDate::from_ymd_opt(year, month, 1)?.and_hms_opt(0, 0, 0)?).map(Self);
        }
        if let Ok(moment) = DateTime::parse_from_rfc3339(text) {
            return (moment.nanosecond() < 1_000_000_000).then(|| Self(moment.timestamp_millis()));
        }
        let parts = re!(r"^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?(?:[Tt ](\d\d):(\d\d)(?::(\d\d)(?:\.(\d+))?)?([Zz]|([+-])(\d\d):?(\d\d))?)?$").exec(text)?;
        let field = |i, default| parts.get(i).and_then(|s| s.parse::<u32>().ok()).unwrap_or(default);
        let (year, month, day) = (field(1, 0), field(2, 1), field(3, 1));
        let (hour, minute, second) = (field(4, 0), field(5, 0), field(6, 0));
        let short = [2, 3].iter().any(|&i| parts.get(i).is_some_and(|part| part.len() < 2));
        if !(1..=31).contains(&day) || (short && parts.get(4).is_some()) {
            return None;
        }
        // The 31st of a short month and midnight written as 24:00 run into the next day.
        let fraction = parts.or(7);
        if hour > 24 || (hour == 24 && (minute != 0 || second != 0 || fraction.bytes().any(|b| b != b'0'))) {
            return None;
        }
        let millis = fraction.bytes().chain(std::iter::repeat(b'0')).take(3).fold(0, |n, b| 10 * n + u32::from(b - b'0'));
        let first = NaiveDate::from_ymd_opt(year as i32, month, 1)?;
        let date = first.checked_add_days(chrono::Days::new(u64::from(day - 1 + hour / 24)))?;
        let moment = date.and_hms_milli_opt(hour % 24, minute, second, millis)?;
        if short || (parts.get(4).is_some() && parts.get(8).is_none()) {
            return host::from_local(moment).map(Self);
        }
        let (h, m) = (field(10, 0), field(11, 0));
        if h > 23 || m > 59 {
            return None;
        }
        let offset = i64::from(h * 60 + m) * if parts.or(9) == "-" { -60_000 } else { 60_000 };
        Some(Self(moment.and_utc().timestamp_millis() - offset))
    }

    /// `new Date(Date.UTC(year, month - 1, day))`, where months and days may run over
    pub fn utc(year: i32, month: i32, day: i32) -> Self {
        let months = year * 12 + month - 1;
        let first = NaiveDate::from_ymd_opt(months.div_euclid(12), months.rem_euclid(12) as u32 + 1, 1).unwrap_or_default();
        Self(first.and_time(chrono::NaiveTime::MIN).and_utc().timestamp_millis() + i64::from(day - 1) * 86_400_000)
    }

    fn in_utc(self) -> DateTime<Utc> {
        Utc.timestamp_millis_opt(self.0).single().unwrap_or_default()
    }
    /// Its clock shows the time where the owner is.
    fn here(self) -> DateTime<Utc> {
        Self(self.0 + host::offset(self.0)).in_utc()
    }

    /// '2026-12-27T10:30:00.000Z'
    pub fn iso(self) -> String {
        self.in_utc().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string()
    }
    /// Year, month and day in UTC, the month counted from 1
    pub fn utc_day(self) -> (i32, u32, u32) {
        let moment = self.in_utc();
        (moment.year(), moment.month(), moment.day())
    }
    /// Year, month and day where the owner is, the month counted from 1
    pub fn local_day(self) -> (i32, u32, u32) {
        let moment = self.here();
        (moment.year(), moment.month(), moment.day())
    }
    /// Hour and minute where the owner is
    pub fn local_time(self) -> (u32, u32) {
        let moment = self.here();
        (moment.hour(), moment.minute())
    }
}

impl Serialize for Date {
    fn serialize<S: serde::Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        #[derive(Serialize)]
        struct Packed {
            #[serde(rename = "$date")]
            date: i64,
        }
        Packed { date: self.0 }.serialize(to)
    }
}

#[test]
fn timestamps_run_into_the_next_day_but_have_no_sixtieth_second() {
    let iso = |at| Date::parse(at).map(Date::iso);
    assert_eq!(iso("2026-02-30T12:45:00-07:00").as_deref(), Some("2026-03-02T19:45:00.000Z"));
    assert_eq!(iso("2026-02-30").as_deref(), Some("2026-03-02T00:00:00.000Z"));
    assert_eq!(iso("2026-01-01T24:00:00Z").as_deref(), Some("2026-01-02T00:00:00.000Z"));
    assert_eq!(iso("2026-01-01T00:00:60Z"), None);
    assert_eq!(iso("2026-01-01-99"), None);
    assert_eq!(iso("2026-01-01T24:01Z"), None);
}

#[test]
fn timestamps_accept_short_times_and_compact_offsets() {
    assert_eq!(Date::parse("2026-01-01T14:00+02:00"), Date::parse("2026-01-01T12:00:00Z"));
    assert_eq!(Date::parse("2026-01-01T14:00:00-0700"), Date::parse("2026-01-01T21:00:00Z"));
    assert_eq!(Date::parse("2026-1-1"), Date::parse("2026-01-01T00:00"));
}
impl<'de> Deserialize<'de> for Date {
    fn deserialize<D: serde::Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        struct Packed {
            #[serde(rename = "$date")]
            date: f64,
        }
        Packed::deserialize(from).map(|Packed { date }| Self(date as i64))
    }
}
