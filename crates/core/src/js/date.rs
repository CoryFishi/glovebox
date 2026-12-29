//! Moments, in milliseconds as in JavaScript.

use chrono::{DateTime, Datelike, Local, NaiveDate, TimeZone, Timelike, Utc};
use serde::{Deserialize, Serialize};
use std::cell::Cell;

/// A moment. One that doesn't exist, such as `new Date('x')`, is `None` wherever it can come up.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug, Hash)]
pub struct Date(pub i64);

thread_local!(static FIXED: Cell<Option<i64>> = const { Cell::new(None) });

impl Date {
    /// `new Date()`
    pub fn now() -> Self {
        Self(FIXED.get().unwrap_or_else(|| Utc::now().timestamp_millis()))
    }
    /// From now on it is this moment, on this thread. For tests.
    pub fn fix(now: Option<i64>) {
        FIXED.set(now);
    }

    /// `new Date(text)` for the forms Glovebox writes: '2026-12-27', '2026-12-27T10:30:00Z' and the same with parts of a
    /// second or another time zone. A time without a zone is local.
    pub fn parse(text: &str) -> Option<Self> {
        if let Ok(moment) = DateTime::parse_from_rfc3339(text) {
            return Some(Self(moment.timestamp_millis()));
        }
        let day = |text: &str| -> Option<NaiveDate> {
            let mut parts = text.split('-');
            let year = parts.next().filter(|year| year.len() == 4)?.parse().ok()?;
            let mut two = || parts.next().map_or(Some(1), |part| (part.len() == 2).then(|| part.parse().ok())?);
            let (month, date) = (two()?, two()?);
            NaiveDate::from_ymd_opt(year, month, date)
        };
        match text.split_once('T') {
            None => day(text).and_then(|day| day.and_hms_opt(0, 0, 0)).map(|moment| Self(moment.and_utc().timestamp_millis())),
            Some((front, time)) => {
                let is_utc = time.ends_with('Z');
                let time = time.trim_end_matches('Z');
                let time = chrono::NaiveTime::parse_from_str(time, "%H:%M:%S%.f").or_else(|_| chrono::NaiveTime::parse_from_str(time, "%H:%M")).ok()?;
                let moment = day(front)?.and_time(time);
                if is_utc {
                    Some(Self(moment.and_utc().timestamp_millis()))
                } else {
                    Local.from_local_datetime(&moment).earliest().map(|moment| Self(moment.timestamp_millis()))
                }
            }
        }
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
    fn here(self) -> DateTime<Local> {
        self.in_utc().with_timezone(&Local)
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
