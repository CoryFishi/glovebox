//! On which day the work was done. A paper has many days, and the words next to them tell which one counts.
use super::{
    job_words::names_part,
    paper::{About, Said},
    visit_lines::*,
};
use crate::sort::InOrder;
use crate::{
    days::days_between,
    format::Units,
    js::{
        Date, Re,
        text::{len, slice},
    },
    same::Same,
};
use indexmap::IndexSet;
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::{cmp::Ordering, ops::Deref, sync::LazyLock};
pub type Day = Same<DayOnPaper>;
#[skip_serializing_none]
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DayOnPaper {
    #[serde(flatten)]
    pub place: Place,
    pub value: String,
    /// The same digits the other way round: 3/4 can be in March or in April.
    pub other: Option<String>,
    /// How likely it is the day of the work, 0 if it is about something else.
    pub rank: f64,
    /// The marks between its parts are missing or were read as digits, or there is a gap in it.
    pub is_guess: Option<bool>,
}
impl Deref for DayOnPaper {
    type Target = Place;
    fn deref(&self) -> &Place {
        &self.place
    }
}
/// 'DATE06/21/26' has lost its space.
static FORMATS: LazyLock<[Re; 4]> = LazyLock::new(|| {
    [
        Re::new(r"(?<![\w.,/-])(?<year>20[\dOoDQIl|SBZ]{2}) ?([-/.]) ?(?<second>[\dOoDQIl|SBZ]{1,2}) ?\2 ?(?<first>[\dOoDQIl|SBZ]{1,2})(?!\d|[/-]\d)", "g"),
        Re::new(
            r"(?:(?<![\w.,/-])|(?<=\b[Dd][Aa][Tt][Ee]))(?<first>[\dOoDQIl|SBZ]{1,2}) ?([/.-]) ?(?<second>[\dOoDQIl|SBZ]{1,2}) ?\2 ?(?<year>(?:19|20|2[Oo])[\dOoDQIl|SBZ]{2}|['’]?[\dOoDQIl|SBZ]{2})(?!\d|[/-]\d|\.\d)",
            "g",
        ),
        Re::new(
            r"(?<![a-z])(?<month>jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|[o0]ct(?:[o0]ber)?|n[o0]v(?:ember)?|dec(?:ember)?)[. ]*(?<first>[\dOoDQIl|SBZ]{1,2})(?:st|nd|rd|th)?[, .]+(?<year>(?:19|20|2[Oo])[\dOoDQIl|SBZ]{2}|['’]?[\dOoDQIl|SBZ]{2})(?!\d|[:/-]\d)",
            "gi",
        ),
        Re::new(
            r"(?<![\w.,/-])(?<first>[\dOoDQIl|SBZ]{1,2})(?:st|nd|rd|th)?[-. /]*(?:of )?(?<month>jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|[o0]ct(?:[o0]ber)?|n[o0]v(?:ember)?|dec(?:ember)?)[-,. /]*(?<year>(?:19|20|2[Oo])[\dOoDQIl|SBZ]{2}|['’]?[\dOoDQIl|SBZ]{2})(?!\d|[:/-]\d)",
            "gi",
        ),
    ]
});
/// A day as people write it, for rules that only have to look past it.
pub const ANY_DAY: &str = r"\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.? \d{1,2}(?:st|nd|rd|th)?(?:,? \d{4})?|\d{1,2} (?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?(?:,? \d{4})?";
const MONTHS: [&str; 12] = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
fn digits_of(text: &str) -> String {
    text.chars()
        .filter_map(|c| {
            Some(match c {
                'I' | 'l' | '|' => '1',
                'S' => '5',
                'B' => '8',
                'Z' => '2',
                'O' | 'o' | 'D' | 'Q' => '0',
                '0'..='9' => c,
                _ => return None,
            })
        })
        .collect()
}
/// Nothing if the calendar has no such day.
fn written(year: &str, month: i32, day: i32) -> Option<String> {
    let full = if year.len() == 2 { format!("20{year}") } else { year.into() };
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    let y = full.parse::<i32>().ok()?.clamp(0, 9999);
    (Date::utc(y, month, day).utc_day().1 == month as u32).then(|| format!("{full}-{month:02}-{day:02}"))
}
/// What makes a day the one that counts, the strongest first. Before those stands what makes it another one.
static OTHER_DAYS: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "next",
        "due",
        "expires",
        "expire",
        "expiration",
        "exp",
        "exp date",
        "valid",
        "until",
        "thru",
        "good through",
        "come back",
        "warranty",
        "warr",
        "warr exp",
        "birth",
        "dob",
        "date of birth",
        "in service",
        "in service date",
        "prod date",
        "production",
        "production date",
        "build date",
        "built",
        "original purchase",
        "last service",
        "last visit",
        "last",
        "shipped",
        "shipped on",
        "ships",
        "arriving",
        "arrives",
        "estimated delivery",
        "orig",
        "orig inv",
        "orig invoice",
        "original invoice",
        "original sale",
        "original order",
        "original receipt",
        "previous",
        "prior",
        "since",
        "date of loss",
        "loss date",
        "loss",
        "accident",
        "incident",
        "compliant",
        "first registered",
        "rev",
        "revised",
        "revision",
        "established",
        "mfg",
        "manufactured",
        "dot",
        "tags",
        "registration",
        "approved",
        "authorized",
        "revised estimate",
        "original estimate",
        "offer",
        "coupon",
        "recall",
        "first use",
        "renewal",
        "license",
        "member since",
        "appointment for",
        "follow up",
    ])
});
/// These only count right in front of the day: 'or 12/18/2026', but 'Paid by Visa'.
static OTHER_ENDS: LazyLock<Re> = LazyLock::new(|| says_last(&["by", "or", "before", "sold", "date sold", "sold on", "sold date"]));
/// The day the car was handed over, be it after a repair or when it was new.
static HANDED_OVER: LazyLock<Re> = LazyLock::new(|| says(&["delivered", "delivery", "delivery date", "del date", "date delivered"]));
static TIME: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<!\d)(?:[01]?\d|2[0-3])[:.][0-5]\d(?:[:.][0-5]\d)?(?: ?[ap]\.?m?\b)?", "i"));
static WEEKDAY: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![a-z])(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|frl|sat(?:ur)?|sun)(?:day)?[^a-z]*$", ""));
static NEXT: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "next service",
        "next visit",
        "next appointment",
        "next oil change",
        "next due",
        "service due",
        "due next",
        "next maintenance",
        "warranty",
        "coupon",
        "expires",
        "recommended",
    ])
});

static LABELS: LazyLock<Vec<(Re, f64)>> = LazyLock::new(|| {
    vec![
        (
            says(&[
                "date completed",
                "completed",
                "completed on",
                "completion date",
                "date closed",
                "closed",
                "close date",
                "closed on",
                "finished",
                "finish date",
                "ready",
                "date out",
                "out date",
                "time out",
                "picked up",
                "date of service",
                "service date",
                "date serviced",
                "serviced on",
                "performed on",
                "date performed",
                "work date",
                "repair date",
                "date of repair",
                "installed on",
                "install date",
                "test date",
                "date tested",
                "inspection date",
                "date of inspection",
                "inspected on",
            ]),
            5.,
        ),
        (says_only(&["out", "done", "complete"]), 5.),
        (
            says(&[
                "invoice date",
                "inv date",
                "date invoiced",
                "invoiced",
                "invoiced on",
                "date of invoice",
                "bill date",
                "billing date",
                "receipt date",
                "transaction date",
                "trans date",
                "tran date",
                "sale date",
                "date of sale",
                "purchase date",
                "date of purchase",
            ]),
            5.,
        ),
        (says(&["date paid", "paid on", "payment date", "paid", "payment received", "posted", "posted on"]), 4.),
        // Dealers print old orders again: 'Page 1, Created: 11/12/2026 09:14 AM'
        (Re::new(r"(?<![a-z])page[^a-z]+created", ""), 1.),
        (says(&["printed", "print date", "printed on", "date printed", "reprinted", "reprint"]), 1.),
        (says(&["written by", "prepared by", "created by", "estimated by", "estimator", "service writer"]), 1.5),
        (says_only(&["in"]), 1.5),
        (
            says(&[
                "opened",
                "open date",
                "date opened",
                "ro date",
                "r.o. date",
                "date in",
                "in date",
                "time in",
                "written",
                "date written",
                "received",
                "date received",
                "arrived",
                "drop off",
                "dropped off",
                "started",
                "start date",
                "check in",
                "checked in",
                "work order date",
                "wo date",
            ]),
            1.5,
        ),
        // On these the car wasn't there yet.
        (says(&["created", "date created", "created on", "appointment", "appt", "scheduled", "requested", "called"]), 1.4),
        // Shops often need longer than they promised.
        (says(&["promised", "promise date", "promised by", "promise time", "promised time", "promise", "promised date", "promised for"]), 1.1),
        (
            says(&[
                "date",
                "dated",
                "today",
                "date time",
                "date and time",
                "issued",
                "date issued",
                "order date",
                "ordered",
                "placed",
                "visit date",
                "date of visit",
                "your visit",
                "estimate date",
                "date of estimate",
                "quote date",
            ]),
            4.,
        ),
        (says(&["effective", "effective date", "policy period", "term begins"]), 1.2),
    ]
});
pub const OPENED: f64 = 1.5;
pub const CREATED: f64 = 1.4;
/// 'Tires were installed on 12/02/2025': only a paper without any other day is from that one.
const TOLD: f64 = 1.3;
struct Numbers {
    first: i32,
    second: i32,
    year: String,
    year_first: bool,
    guess: bool,
    month: Option<i32>,
}
fn number(s: &str) -> i32 {
    s.parse().unwrap_or_default()
}
pub fn days_in(lines: &[Line], about: &About) -> Vec<Day> {
    let mut days = vec![];
    for line in lines {
        let mut found: Vec<(Place, Numbers)> = vec![];
        if !line.text.bytes().any(|b| b.is_ascii_digit()) {
            continue;
        }
        let overlaps = |p: &Place, f: &[(Place, Numbers)]| f.iter().any(|(o, _)| o.from < p.to && p.from < o.to);
        for (index, format) in FORMATS.iter().enumerate() {
            for m in format.all(&line.text) {
                let first = m.name("first").unwrap_or_default();
                let year = m.name("year").unwrap_or_default();
                let month = m.name("month").and_then(|s| {
                    let name = s.to_ascii_lowercase().replace('0', "o");
                    MONTHS.iter().position(|&mo| name.starts_with(mo)).map(|i| i as i32 + 1)
                });
                let from = len(&line.text[..m.start()]);
                let p = place(line, from, from + len(m.all()));
                if !year.bytes().any(|b| b.is_ascii_digit())
                    || m.all().bytes().filter(u8::is_ascii_digit).count() < if month.is_some() { 2 } else { 3 }
                    || overlaps(&p, &found)
                {
                    continue;
                }
                let guess = is_torn(&p, first, year);
                found.push((
                    p,
                    Numbers {
                        first: number(&digits_of(first)),
                        second: number(&digits_of(m.name("second").unwrap_or_default())),
                        year: digits_of(year),
                        year_first: index == 0,
                        guess,
                        month,
                    },
                ))
            }
        }
        for m in re!(r"(?<![\w.,/-])\d[\d/]{5,9}(?![\w.,/-])", "g").all(&line.digits) {
            let from = len(&line.digits[..m.start()]);
            let p = place(line, from, from + m.all().len());
            if !overlaps(&p, &found)
                && rank_of(lines, &p) >= 4.
                && let Some(num) = unmarked(m.all())
            {
                found.push((p, num))
            }
        }
        days.extend(found)
    }
    // One day after the twelfth tells how the whole paper writes them.
    let mut plain = days.iter().map(|(_, n)| n).filter(|n| n.month.is_none() && !n.year_first && !n.guess);
    let settled = if plain.clone().any(|n| n.first > 12 && n.second <= 12) {
        Some(true)
    } else if plain.any(|n| n.second > 12 && n.first <= 12) {
        Some(false)
    } else {
        None
    };
    let day_first = settled.or(about.day_first).unwrap_or(false);
    let read: Vec<Day> = days
        .into_iter()
        .filter_map(|(p, Numbers { first, second, year, year_first, month, guess })| {
            let ways = if let Some(m) = month {
                [written(&year, m, first), None]
            } else if year_first || !day_first {
                [if year_first { written(&year, second, first) } else { written(&year, first, second) }, written(&year, second, first)]
            } else {
                [written(&year, second, first), written(&year, first, second)]
            };
            let possible: Vec<_> = ways.into_iter().flatten().collect();
            let value = possible.iter().find(|d| **d <= about.today).or_else(|| possible.first())?.clone();
            let open = month.is_none()
                && !year_first
                && settled.is_none()
                && possible.len() > 1
                && possible[0] != possible[1]
                && possible.iter().all(|d| *d <= about.today)
                && about.day_first.is_none();
            let other = if open { possible.into_iter().find(|d| *d != value) } else { None };
            let rank = if value > about.today || value.as_str() < "1980" { 0. } else { rank_of(lines, &p) };
            Some(DayOnPaper { place: p, value, other, rank, is_guess: guess.then_some(true) }.into())
        })
        .collect();
    read.iter()
        .map(|d| {
            if d.rank < 0. {
                let soon = read.iter().any(|o| matches!(o.rank, OPENED | CREATED) && d.value >= o.value && days_between(&o.value, &d.value) < 120.);
                d.with(|d| d.rank = if soon { 5. } else { 0. })
            } else {
                d.clone()
            }
        })
        .collect()
}
/// '1 2/14/2026' was in December, and '03/14/20 26' not in 2020.
fn is_torn(p: &Place, first: &str, year: &str) -> bool {
    p.line.is_photo
        && (first.len() == 1 && re!(r"(?<!\d)[0-3] $").test(slice(&p.line.digits, 0, Some(p.from as isize)))
            || matches!(digits_of(year).as_str(), "19" | "20") && re!(r"^ \d\d(?![\d:])").test(slice(&p.line.digits, p.to as isize, None)))
}
/// '07292025', and '7129125' for 7/29/25, because a slash looks like a one.
fn unmarked(text: &str) -> Option<Numbers> {
    for (i, form) in [
        re!(r"^(20\d\d)([01]\d)([0-3]\d)$"),
        re!(r"^([01]\d)([0-3]\d)(20\d\d)$"),
        re!(r"^(\d\d?)[1/](\d\d?)[1/](\d\d|20\d\d)$"),
        re!(r"^(\d\d)[1/](\d\d?)[1/](\d\d|20\d\d)$"),
        re!(r"^(\d\d)(\d\d)(\d\d)$"),
    ]
    .iter()
    .enumerate()
    {
        let Some(m) = form.exec(text) else { continue };
        let first = number(m.or(if i == 0 { 3 } else { 1 }));
        let second = number(m.or(2));
        if first <= 31 && second <= 31 {
            return Some(Numbers { first, second, year: m.or(if i == 0 { 1 } else { 3 }).into(), year_first: i == 0, guess: i >= 2, month: None });
        }
        if i < 2 {
            return None;
        }
    }
    None
}
/// 'Sold to: Dana Whitlock' in the column before says nothing about a day.
fn filled(l: &Label, p: &Place) -> bool {
    (l.where_ == Where::Above || l.place.to < p.from) && re!(r"[a-z][^:]*:\s*\S", "i").test(&l.text) && !re!(r":\s*$").test(&l.text)
}
/// Whether it is in the middle of a sentence, behind the name of a part or behind 'On'. 'Battery test date' and 'Installed on' are labels.
fn in_sentence(p: &Place) -> bool {
    let cell = p.line.cells.iter().find(|c| c.from <= p.from && p.from <= c.to);
    let words = slice(&p.line.text, cell.map_or(p.from, |c| c.from) as isize, Some(p.from as isize));
    !re!(r"(?::|\bdate)\s*$", "i").test(words) && (re!(r"^\s*(?:[a-z]{2}|(?:Back |BACK )?O[Nn]\s+$)").test(words) || names_part(words))
}
/// -1 if it is the day when the car was handed over.
fn rank_of(lines: &[Line], p: &Place) -> f64 {
    let rank = labeled(lines, p);
    if rank > TOLD && in_sentence(p) { TOLD } else { rank }
}
fn labeled(lines: &[Line], p: &Place) -> f64 {
    let words = [before(p), above(lines, p)];
    // Browsers print the day under the address of the page.
    if re!(r"https?:\/\/").test(&p.line.text) && !re!(r"^(?!.*https?:).*[a-z]{4}", "i").test(words[0].as_ref().map_or("", |l| &l.text)) {
        return 1.;
    }
    for (index, label) in words.iter().enumerate() {
        let Some(l) = label.as_ref().filter(|l| !filled(l, p)) else { continue };
        // 'Next service due' reaches further than 'Date', and whatever is named after another day isn't this one.
        let near = re!(r"^.*\d{3}[^a-z]*(?=[a-z].*[a-z])").replace(&l.shape, "");
        let near = WEEKDAY.replace(&near, "");
        let rank = LABELS.iter().find(|(r, _)| r.test(&near)).map(|p| p.1);
        if OTHER_ENDS.test(&near) || OTHER_DAYS.test(&l.shape) && (rank.is_none_or(|r| r < 5.) || OTHER_DAYS.test(&near)) {
            return 0.;
        }
        if HANDED_OVER.test(&near) {
            return -1.;
        }
        if let Some(rank) = rank {
            return if rank == 4. && index == 0 && under_next(lines, p) { 0. } else { rank };
        }
    }
    if under_next(lines, p) {
        return 0.;
    }
    let timed = TIME.test(slice(&p.line.text, p.from.saturating_sub(12) as isize, Some(p.from as isize)))
        || TIME.test(slice(&p.line.text, p.to as isize, Some((p.to + 14) as isize)));
    (if p.line.middle < 0.4 { 3. } else { 2. }) + if timed { 0.5 } else { 0. }
}
/// Whether the words above, not further than two lines, are a heading for something that is still to come.
fn under_next(lines: &[Line], p: &Place) -> bool {
    above(lines, p).is_some_and(|l| NEXT.test(&l.shape) || above(lines, &l.place).is_some_and(|l| NEXT.test(&l.shape)))
}
/// After how many months shops want to see a car again, and how long their warranties last.
const AGAIN: [i32; 5] = [3, 6, 12, 24, 36];
/// 'June 18, 2026' and 'come back by 12/18/2026' prove each other.
fn back_after(d: &Day, later: &Day) -> bool {
    let mut parts = d.value.split('-').map(number);
    let (y, m, day) = (parts.next().unwrap_or(0), parts.next().unwrap_or(0), parts.next().unwrap_or(0));
    readable(later)
        && (1..=12).contains(&m)
        && AGAIN.iter().any(|a| written(&y.saturating_add((m - 1 + a) / 12).to_string(), (m - 1 + a) % 12 + 1, day).as_ref() == Some(&later.value))
}
/// Without a word next to them all days are alike, and the newest is the one of the paper.
fn bare(d: &Day) -> bool {
    (2.0..4.0).contains(&d.rank)
}
fn readable(d: &Day) -> bool {
    clearness(d) > LEGIBLE && d.is_guess != Some(true)
}
/// An estimate is from the day it was written, and a work order from the day it was opened. From is the rank of the first of these that counts.
pub fn day_of(days: &[Day], about: &About, from: Option<f64>) -> Option<Said<String>> {
    let mut possible: Vec<_> = days
        .iter()
        .map(|d| if d.rank >= from.unwrap_or(f64::INFINITY) && d.rank < 2. { d.with(|d| d.rank = 4.) } else { d.clone() })
        .filter(|d| d.rank > 0.)
        .collect();
    possible.order_by(|a, b| {
        let order = if bare(a) && bare(b) || a.rank == TOLD && b.rank == TOLD {
            readable(b).cmp(&readable(a)).then_with(|| b.value.cmp(&a.value))
        } else {
            Ordering::Equal
        };
        order.then_with(|| b.rank.total_cmp(&a.rank)).then_with(|| clearness(b).total_cmp(&clearness(a)))
    });
    let best = possible.first()?;
    let again = possible.iter().skip(1).any(|d| d.value == best.value);
    let others: Vec<_> = possible.iter().filter(|d| d.value != best.value && d.rank > 1. && !(d.rank == TOLD && d.value < best.value)).collect();
    let mut rivals: IndexSet<_> = others
        .iter()
        .filter(|d| d.rank >= best.rank - 1. && !(best.rank >= 5. && d.rank < 5. && days_between(&d.value, &best.value).abs() < 4.))
        .map(|d| d.value.clone())
        .collect();
    // An insurance card has no other day than the one from which it counts.
    let placed = best.rank >= 4. || others.is_empty() && (best.rank >= 2. || matches!(best.rank, TOLD | 1.2));
    let read = clearness(best) > if again || days.iter().any(|d| d.rank == 0. && back_after(best, d)) { LEGIBLE } else { CLEAR };
    let sure = placed && read && best.is_guess != Some(true) && rivals.is_empty() && (best.other.is_none() || about.units == Units::Us);
    if !sure && let Some(other) = &best.other {
        rivals.insert(other.clone());
    }
    Some(Said { value: best.value.clone(), from: pieces_at(best), sure, or: (!rivals.is_empty()).then(|| rivals.into_iter().collect()) })
}
bridge! {
"ANY_DAY"=>|g|say(ANY_DAY),"OPENED"=>|g|say(OPENED),"CREATED"=>|g|say(CREATED),
"daysIn"=>|g|say(days_in(&g.get::<Vec<Line>>(0)?,&g.get(1)?)),
"dayOf"=>|g|or_undefined(day_of(&g.get::<Vec<Day>>(0)?,&g.get(1)?,g.get(2)?)),
}
