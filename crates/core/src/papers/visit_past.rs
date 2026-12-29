//! Finds the days and the miles in a text that are from long before this visit, 'Battery was replaced on 12/02/2025, tested good today',
//! and those that are still to come: 'Spark plugs at 160,000'.
use super::{
    paper::Said,
    visit_day::{CREATED, Day},
    visit_items::Item,
    visit_moods::{COMING, PAST},
};
use crate::sort::InOrder;
use crate::{
    days::days_between,
    format::{Units, to_km},
    js::{Re, num::number, text::len},
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::sync::LazyLock;
/// When the car was there, as far as the paper tells.
#[skip_serializing_none]
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
pub struct Stay {
    pub days: Vec<Day>,
    pub on: Option<Said<String>>,
    pub odometer: Option<Said<f64>>,
    pub units: Units,
}
/// Invoices are written some days after the work, and nobody notes the miles exactly.
const DAYS: f64 = 7.;
const KM: f64 = 500.;
/// 'in December 2025', '12/2025' and 'in 2024'. In 'in 2008 Pontiac Torrent' the year belongs to the car.
static MONTH_OR_YEAR: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![\d/.-])(?:(?:(?<name>jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s(?:of\s)?|(?<number>0?[1-9]|1[0-2])\s?\/\s?)|(?<=\b(?:in|since|from|during|early|late|mid|summer|fall|winter|spring|done|replaced|changed)\s))(?<year>(?:19|20)\d\d)(?![\d/.-]*\d)(?=\W*$|\s*[^\w\s]|\s(?:and|or|by|at|per|with|for|but|so|was|were|is|are|has|still|under|when|last|tested|we|the|good|ok)\b)",
        "gi",
    )
});
/// 'at 98,000 miles', '@ 98K' and 'replaced 98,410 mi'. 'Due at 150,000' is why something was done, and '60,000 mile tires' is how long they last.
static MILEAGE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?:(?<!\b(?:due|recommended|scheduled|required|needed|expected|overdue|again|service|interval)\s)(?:\b(?:at|around|near)\b|@)\s?(?:about\s|around\s|approx\.?\s)?|(?<=\b(?:replaced|changed|installed|rotated|done|did(?! ?n[o’']t)|repaired|flushed|serviced|fixed|put|swapped|filled|added|topped|aligned|balanced|performed)\s))(?<number>\d{2,3}[,.]?\d{3}|\d{2,3}(?=\s?k\b))(?![\w,.]*\d)(?!\s?(?:k\s)?(?:(?:miles?|mi|kms?)\s)?(?:service|maintenance|warranty|tires?|check|inspection|interval|package)\b)(?:\s?(?<unit>k\b(?:\s?(?:miles?|mi|km)\b)?|(?:miles?|mi|kms?)\b))?",
        "gi",
    )
});

const MONTHS: [&str; 12] = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/// The text of an item, with a sign in place of everything that is from before the car came in or comes after it. What is left stands where it stood.
pub fn without_past(item: &Item, stay: &Stay) -> String {
    let text = &item.text;
    let mut signs: Vec<_> = text.encode_utf16().collect();
    let mut strike = |from: usize, to: usize, sign: &str| {
        let end = to.min(signs.len());
        if from < end {
            signs[from..end].fill(sign.as_bytes()[0] as u16)
        }
    };
    if let Some(on) = &stay.on {
        let mut its: Vec<_> = std::iter::once(on.value.as_str()).chain(stay.days.iter().filter(|d| d.rank >= CREATED).map(|d| d.value.as_str())).collect();
        its.order();
        let came = its[0];
        let left = its[its.len() - 1];
        if !came.is_empty() && !left.is_empty() {
            for part in &item.parts {
                let p = &part.place;
                for d in &stay.days {
                    if d.line != p.line || d.from < p.from || d.to > p.to {
                        continue;
                    }
                    let sign = if days_between(&d.value, came) > DAYS {
                        PAST
                    } else if days_between(left, &d.value) > DAYS {
                        COMING
                    } else {
                        continue;
                    };
                    strike(part.start.saturating_add(d.from - p.from), part.start.saturating_add(d.to.saturating_sub(p.from)), sign)
                }
            }
            for m in MONTH_OR_YEAR.all(text) {
                let month = if let Some(name) = m.name("name") {
                    MONTHS.iter().position(|s| s.eq_ignore_ascii_case(name)).map_or(0, |j| j + 1)
                } else {
                    m.name("number").and_then(|n| n.parse().ok()).unwrap_or(12)
                };
                if format!("{}-{month:02}-31", m.name("year").unwrap_or_default()).as_str() < came {
                    strike(len(&text[..m.start()]), len(&text[..m.end()]), PAST)
                }
            }
        }
    }
    if let Some(odo) = &stay.odometer {
        let or = odo.or.as_deref().unwrap_or_default();
        let low = or.iter().copied().fold(odo.value, f64::min);
        let high = or.iter().copied().fold(odo.value, f64::max);
        for m in MILEAGE.all(text) {
            let unit = m.name("unit").unwrap_or_default();
            let digits = re!(r"\D", "g").replace(m.name("number").unwrap_or_default(), "");
            let distance = number(&digits) * if re!(r"^k(?!m)", "i").test(unit) { 1000. } else { 1. };
            let km = to_km(
                distance,
                if re!("km", "i").test(unit) {
                    Units::Metric
                } else if re!("m", "i").test(unit) {
                    Units::Us
                } else {
                    stay.units
                },
            );
            let sign = if km < low - KM {
                PAST
            } else if km > high + KM {
                COMING
            } else {
                continue;
            };
            strike(len(&text[..m.start()]), len(&text[..m.end()]), sign)
        }
    }
    String::from_utf16_lossy(&signs)
}
bridge! {"withoutPast"=>|g|say(without_past(&g.get(0)?,&g.get(1)?)),}
