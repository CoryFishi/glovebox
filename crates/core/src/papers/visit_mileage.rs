//! Where the odometer stood when the car came in. Other numbers of the visit can prove it: when it left, and when the next service is due.

use super::{
    paper::{About, Said},
    visit_lines::{CLEAR, LEGIBLE, Line, Place, Where, above, before, clearness, has_words, is_split, pieces_at, says, says_last, says_only},
};
use crate::sort::InOrder;
use crate::{
    format::{Units, to_km},
    js::{
        Re,
        num::{Num, number},
        text::{len, slice, trim},
    },
};
use std::sync::LazyLock;

struct Distance {
    place: Place,
    value: f64,
    /// What it is in, if the paper tells.
    units: Option<Units>,
    /// `loose` if nothing but the 'miles' behind it tells that it is one at all.
    is: Kind,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    In,
    Here,
    Loose,
    Out,
    Later,
    Something,
}

static NUMBER: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"(?:(?<![\w,/#$%-]|(?<![A-Za-z]{3})\.|[#$] )|(?<=odometer|mileage|odo))(?:\d{1,3}(?: ?[,.’'] ?\d{3})+|\d{1,3} \d{3}(?= ?k?m)|\d{1,7})(?:\.\d(?!\d))?(?![\d%]|[.,:]\d|-\d|[A-Za-z]{2,}\d)"##,
        "gi",
    )
});
/// '45,120 / 45,122', and '41,306 mi in / 41,318 mi out', which needs no other words.
static PAIR: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r##"(?<![\w.,/-])(\d[\d,.]{0,9}\d|\d)(?<named> ?(?:miles?|mi|mls?|kms?)\.? in)? ?(?:\/|-|–|to|\|) ?(\d[\d,.]{0,9}\d|\d)(?![\d%]|[.,/-]\d)"##, "i")
});
/// The number before the second one of two, whatever is left of the words between them: '41,306 mi1es.in / 41,318 out'.
static FIRST: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(?<![\d,.])(\d[\d,.]*\d)[a-z. ]{0,20}[/–-] ?$"##, "i"));
static WAY: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^ ?(?:miles?|mi|mls?|kms?)\.? (in|out)(?= ?(?:$|[\t/|,;)]))"##, "i"));
static UNIT: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^ ?(?:\([^)]*\) ?)?(?<unit>miles?|mi|mls?|kms?|kilomet(?:er|re)s?)\b(?! ?(?:\/|per))"##, "i"));
static IN_AND_OUT: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "mileage in out",
        "miles in out",
        "odometer in out",
        "odo in out",
        "mi in out",
        "mileage in and out",
        "mileage in mileage out",
        "in out miles",
        "in out mileage",
        "km in out",
        "mileage out in",
    ])
});
static OUT: LazyLock<Re> = LazyLock::new(|| {
    says_last(&[
        "mileage out",
        "miles out",
        "odometer out",
        "odo out",
        "mi out",
        "out miles",
        "out mileage",
        "km out",
        "ending mileage",
        "mileage at departure",
        "out",
    ])
});
static IN: LazyLock<Re> = LazyLock::new(|| {
    says_last(&[
        "mileage in",
        "miles in",
        "odometer in",
        "odo in",
        "mi in",
        "in miles",
        "in mileage",
        "km in",
        "starting mileage",
        "mileage at arrival",
        "incoming mileage",
        "mileage at service",
        "mileage at time of service",
        "current mileage",
        "current odometer",
        "present mileage",
    ])
});
static HERE: LazyLock<Re> = LazyLock::new(|| {
    says_last(&[
        "mileage",
        "milage",
        "mileage reading",
        "mileage today",
        "odometer",
        "odometer reading",
        "odometer today",
        "odometr",
        "odo",
        "odom",
        "mlg",
        "kilometrage",
        "speedometer",
        "speedo",
    ])
});
static HERE_ONLY: LazyLock<Re> =
    LazyLock::new(|| says_only(&["miles", "vehicle miles", "current miles", "miles today", "mi", "kilometers", "kilometres", "kms", "km"]));
static KM: LazyLock<Re> = LazyLock::new(|| says(&["kilometers", "kilometres", "kilometrage", "kms", "km"]));
static MILES: LazyLock<Re> = LazyLock::new(|| says(&["miles", "mi"]));
/// Short for miles out. In 'Hollow Bend, MO 63999' it is Missouri.
static MO: LazyLock<Re> = LazyLock::new(|| says_only(&["mo"]));
/// Forms with a line for the state have 'MI 49999' for a town in Michigan.
static TOWN: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(?<![a-z])(?:ml 4[89]|mo 6[3-5])\d{3}$"##, ""));
/// 'Here is what we did at 71,905 miles'
static DONE: LazyLock<Re> =
    LazyLock::new(|| says(&["did at", "done at", "performed at", "completed at", "serviced at", "came in at", "came in with", "arrived with", "arrived at"]));
/// '72,918 on Dec 14' is about another day than the one the paper is from.
static ON_A_DAY: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^ ?(?:mi(?:les)?\.? )?(?:on|as of) (?:[a-z]{3}|\d)"##, "i"));
/// Words that make a distance something else than where the odometer stands today.
static LATER: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "next",
        "due",
        "due at",
        "every",
        "return",
        "come back",
        "until",
        "expires",
        "before",
        "by",
        "or",
        "next service",
        "oil life",
        "change at",
        "replace at",
        "service at",
        "rotation at",
        "reaches",
        "see you",
        "see you again",
        "again at",
    ])
});
static SOMETHING: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "warranty",
        "warr",
        "guarantee",
        "interval",
        "last",
        "last service",
        "previous",
        "prior",
        "since",
        "recheck",
        "re torque",
        "retorque",
        "torque",
        "within",
        "over",
        "up to",
        "treadwear",
        "tread",
        "free",
        "per",
        "for",
        "after",
        "delivery miles",
        "delivery",
        "del miles",
        "purchase",
        "range",
        "mpg",
        "trip",
        "loaner",
        "drove",
        "driven",
        "test drove",
        "test drive",
        "test driven",
        "road tested",
        "road test",
        "drive vehicle",
        "drive car",
        "plus",
        "additional",
        "less than",
        "more than",
        "about",
        "remaining",
        "left",
        "limit",
        "towed",
        "tow",
        "points",
        "high mileage",
        "rental",
        "psi",
        "radius",
    ])
});

fn number_of(text: &str) -> f64 {
    if !text.contains([',', '’', '\'', ' ', '.']) {
        return number(text);
    }
    number(&re!(r#"\.(?=\d{3})"#, "g").replace(&re!(r#"[,’' ]"#, "g").replace(text, ""), ""))
}

fn distances_in(lines: &[Line], car: Option<&Line>) -> Vec<Distance> {
    let mut distances = vec![];
    for line in lines {
        if !line.digits.bytes().any(|b| b.is_ascii_digit()) {
            continue;
        }
        if let Some(pair) = PAIR.exec(&line.digits) {
            let from = len(&line.digits[..pair.start()]);
            let to = from + len(pair.all());
            let place = super::visit_lines::place(line, from, to);
            let (came, left) = (number_of(pair.or(1)), number_of(pair.or(3)));
            if left >= came && left - came < 1000. && came > 9. {
                let label = before(&place)
                    .into_iter()
                    .chain(std::iter::once_with(|| above(lines, &place)).flatten())
                    .find(|l| IN_AND_OUT.test(&l.shape) || is_here(&l.shape));
                if label.is_some() || pair.name("named").is_some() {
                    let end = from + len(pair.or(1));
                    let start = to - len(pair.or(3));
                    let units = units_of(line, end, "").or_else(|| units_of(line, to, label.as_ref().map_or("", |l| &l.shape)));
                    distances.push(Distance { place: super::visit_lines::place(line, from, end), value: came, units, is: Kind::In });
                    distances.push(Distance { place: super::visit_lines::place(line, start, to), value: left, units, is: Kind::Out });
                    continue;
                }
            }
        }
        for found in NUMBER.all(&line.digits) {
            let value = number_of(found.all());
            if !(value > 0. && value < 1_000_000.) {
                continue;
            }
            let from = len(&line.digits[..found.start()]);
            let place = super::visit_lines::place(line, from, from + len(found.all()));
            let Some((mut is, units)) = beside_car(kind_of(lines, &place), &place, car) else { continue };
            if value > 999. {
                let more = value - number_of(FIRST.exec(&line.digits[..found.start()]).map_or("", |m| m.or(1)));
                if (0.0..1000.).contains(&more) {
                    is = Kind::Out
                }
            }
            distances.push(Distance { place, value, units, is });
        }
    }
    distances
}

fn is_here(shape: &str) -> bool {
    HERE.test(shape) || HERE_ONLY.test(shape) || re!(r#"(?<![a-z])meter[ \d]*- ?m[^a-z]*$"#).test(shape)
}
/// '2008 Pontiac Torrent, 148,356 miles'
static CAR: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(?<!\d)(?:19|20)\d\d [a-z]{3}[^.]*$"##, ""));
/// 'your 2022 Hyundai Tucson today (36,410 miles)', '2014 Chevy Equinox 2.4L, 139,560 miles'
static CAR_AHEAD: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(?<![\d/.-])(?:19|20)\d\d [a-z]{3}[a-z\d -]*(?:\d\.\d ?l)?,? ?\(?$"##, ""));

type Reading = (Kind, Option<Units>);

/// Only the unit right behind the number or the words next to it tell what a number is.
fn kind_of(lines: &[Line], place: &Place) -> Option<Reading> {
    let (line, from, to) = (&place.line, place.from, place.to);
    let after = slice(&line.text, to as isize, None);
    let named = UNIT.test(after);
    if re!(r#"^ ?(?:mi(?:les?)? ?@|(?:miles?|mi|kms?|k) ago\b)"#, "i").test(after) || TOWN.test(slice(&line.shape, 0, Some(to as isize))) {
        return None;
    }
    if let Some(way) = WAY.exec(after) {
        return Some((if way.or(1).eq_ignore_ascii_case("in") { Kind::In } else { Kind::Out }, units_of(line, to, "")));
    }
    // 'PUMP 11' can stand below 'ODOMETER'.
    let own = line.cells.iter().find(|c| c.from <= from && to <= c.to);
    let over = || if own.is_some_and(|c| has_words(slice(&line.text, c.from as isize, Some(from as isize)))) { None } else { above(lines, place) };
    for label in before(place).into_iter().chain(std::iter::once_with(over).flatten()) {
        // 'Mileage In: 45,120 Out: 45,122'
        let before = label.where_ == Where::Before;
        let near = if before { re!(r#"[^\d]*$"#).exec(&label.shape).map_or("", |m| m.all()) } else { &label.shape };
        let words = if re!(r#"[a-z]{2}"#).test(near) { near } else { &label.shape };
        let units = units_of(line, to, words);
        if IN.test(words) || (!before && IN_AND_OUT.test(&label.shape)) {
            return Some((Kind::In, units));
        }
        if LATER.test(&label.shape) {
            return (named || is_here(words) || slice(&line.text, from as isize, Some(to as isize)).bytes().filter(u8::is_ascii_digit).nth(3).is_some())
                .then_some((Kind::Later, units));
        }
        if SOMETHING.test(&label.shape) {
            return named.then_some((Kind::Something, units));
        }
        if MO.test(words) || (OUT.test(words) && re!(r#"ml|odo|km"#).test(&label.shape)) {
            return Some((Kind::Out, units));
        }
        if is_here(words) {
            return Some((if ON_A_DAY.test(after) { Kind::Loose } else { Kind::Here }, units));
        }
        if named && before && (DONE.test(words) || CAR.test(&label.shape)) {
            return Some((Kind::Here, units));
        }
    }
    if !named {
        return None;
    }
    let start = slice(&line.shape, 0, Some(from as isize)).rfind('\t').map_or(0, |i| i + 1);
    let tail = slice(&line.shape, to as isize, None);
    let end = line.shape.len() - tail.len() + tail.find('\t').unwrap_or(tail.len());
    let around = &line.shape[start..end];
    let is = if LATER.test(around) || SOMETHING.test(around) {
        Kind::Something
    } else if is_in_head(place) || is_noted(place) {
        Kind::Here
    } else {
        Kind::Loose
    };
    Some((is, units_of(line, to, "")))
}

/// '08 TORRENT  161,740 mi', or alone in the line below the car. Without a unit it is only a guess.
fn beside_car(kind: Option<Reading>, place: &Place, car: Option<&Line>) -> Option<Reading> {
    let Some(car) = car else { return kind };
    let line = &place.line;
    let (from, to) = (place.from, place.to);
    if line == car
        && UNIT.test(slice(&line.text, to as isize, None))
        && CAR_AHEAD.exec(slice(&line.shape, 0, Some(from as isize))).is_some_and(|ahead| !LATER.test(ahead.all()) && !SOMETHING.test(ahead.all()))
    {
        return Some((Kind::Here, units_of(line, to, "")));
    }
    if kind.is_some_and(|(is, _)| is != Kind::Loose)
        || line.page != car.page
        || !re!(r#"^\d{2,3},?\d{3}$"#).test(slice(&line.digits, from as isize, Some(to as isize)))
    {
        return kind;
    }
    let Some(own) = line.cells.iter().find(|c| c.from <= from && to <= c.to) else { return kind };
    let alone = !re!(r#"[a-z\d]"#, "i").test(&format!(
        "{}{}",
        slice(&line.text, own.from as isize, Some(from as isize)),
        UNIT.replace(slice(&line.text, to as isize, Some(own.to as isize)), "")
    ));
    // 'UNIT NO:' in the column before has another meaning for it.
    if !alone
        || re!(r#"(?:[:#]|\b(?:no|number|id)\b)\W*$"#, "i").test(slice(&line.text, 0, Some(own.from as isize)))
        || !(line == car || (line.at.abs_diff(car.at) == 1 && line.cells.len() == 1))
    {
        return kind;
    }
    Some(kind.map_or((Kind::Loose, None), |(_, units)| (Kind::Here, units)))
}

/// Somebody's own note: '3/22/25 - 141,870 mi', with nothing else in the line. Numbers as round as 3,000 are about when to come back, and '12 miles' about the way to the customer.
fn is_noted(place: &Place) -> bool {
    let line = &place.line;
    let text = format!("{}{}", slice(&line.text, 0, Some(place.from as isize)), UNIT.replace(slice(&line.text, place.to as isize, None), ""));
    let rest = re!(r#"\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}|\b[a-z]{3,9}\.? \d{1,2},? \d{4}\b"#, "i").replace(&text, "");
    let value = number_of(slice(&line.digits, place.from as isize, Some(place.to as isize)));
    !re!(r#"[a-z\d]"#, "i").test(&rest) && value > 999. && value % 500. != 0.
}

/// 'June 18, 2026 • 5,214 miles • RO 612408'
fn is_in_head(place: &Place) -> bool {
    let text = &place.line.text;
    let from = slice(text, 0, Some(place.from as isize)).len();
    let to = slice(text, 0, Some(place.to as isize)).len();
    let parts = re!(r#"[^•·|\t]+"#, "g");
    let Some(own) = parts.all(text).find(|m| m.start() <= from && to <= m.end()) else { return false };
    !re!(r#"[a-z\d]"#, "i").test(&text[own.start()..from])
        && UNIT.test(&text[to..])
        && !re!(r#"[a-z\d]"#, "i").test(&UNIT.replace(&text[to..own.end()], ""))
        && parts.all(text).any(|m| re!(r#"\b(?:\d{1,4}[/-]\d{1,2}[/-]\d{2,4}|(?:19|20)\d\d|vin|ro)\b"#, "i").test(m.all()))
}

fn units_of(line: &Line, to: usize, label: &str) -> Option<Units> {
    if let Some(unit) = UNIT.exec(slice(&line.text, to as isize, None)).and_then(|m| m.name("unit")) {
        return Some(if unit.starts_with(['K', 'k']) { Units::Metric } else { Units::Us });
    }
    if KM.test(label) {
        Some(Units::Metric)
    } else if MILES.test(label) {
        Some(Units::Us)
    } else {
        None
    }
}

fn rank(is: Kind) -> f64 {
    match is {
        Kind::In => 3.,
        Kind::Here => 2.,
        Kind::Loose => 1.,
        Kind::Out => 0.5,
        Kind::Later | Kind::Something => 0.,
    }
}
/// Services are due after a round number of miles.
fn is_round(distance: f64) -> bool {
    (1000.0..=30_000.).contains(&distance) && distance % 250. == 0.
}
/// Cameras make a point of a comma, and then the digit beside it is often wrong as well, in all numbers of a paper alike: 11.045 for 11,046.
fn has_point(place: &Place) -> bool {
    place.line.is_photo && re!(r#"\d ?\. ?\d"#).test(slice(&place.line.digits, place.from as isize, Some(place.to as isize)))
}

/// `car` is the line that names the car.
pub fn mileage_on(lines: &[Line], about: &About, car: Option<&Line>) -> Option<Said<f64>> {
    let distances = distances_in(lines, car);
    let mut possible: Vec<_> = distances.iter().filter(|d| rank(d.is) > 0. && !(d.is == Kind::Loose && d.value < 100.)).collect();
    possible.order_by(|a, b| {
        rank(b.is)
            .total_cmp(&rank(a.is))
            .then_with(|| (b.value > 1000.).cmp(&(a.value > 1000.)))
            .then_with(|| clearness(&b.place).total_cmp(&clearness(&a.place)))
    });
    let first = *possible.first()?;
    let came = if first.is == Kind::Out { came_with(lines, first) } else { None };
    let best = came.as_ref().unwrap_or(first);
    let doubtful = has_point(&best.place) || is_split(&best.place);
    let proven = distances.iter().any(|one| {
        if std::ptr::eq(one, best) || doubtful && (has_point(&one.place) || is_split(&one.place)) {
            return false;
        }
        let more = one.value - best.value;
        rank(one.is) > 0. && one.value == best.value || one.is == Kind::Out && more > 0. && more < 200. || one.is == Kind::Later && is_round(more)
    }) || loose(lines, best);
    // Nobody drives back to 12 miles.
    let rivals = possible.iter().filter(|d| d.value != best.value && d.is == best.is && !(d.value < 100. && best.value > 1000.));
    let units = best.units.or_else(|| possible.iter().filter(|d| d.value == best.value).find_map(|d| d.units)).unwrap_or(about.units);
    let mut or = vec![];
    for other in rivals {
        let value = to_km(other.value, units);
        if !or.contains(&value) {
            or.push(value)
        }
    }
    let clear = clearness(&best.place);
    let sure = (rank(best.is) > 1. || (best.is == Kind::Loose && proven))
        && or.is_empty()
        && best.value > 9.
        && (proven || !doubtful)
        && clear > if proven { LEGIBLE } else { CLEAR };
    Some(Said { value: to_km(best.value, units), from: pieces_at(&best.place), sure, or: (!or.is_empty()).then_some(or) })
}

/// On forms without headings, '151,980' stands alone. Only 'MO: 151996' tells what it is: the car left with a few miles more than it came with.
fn came_with(lines: &[Line], out: &Distance) -> Option<Distance> {
    let mut near: Option<Distance> = None;
    for line in lines.iter().filter(|l| l.page == out.place.line.page) {
        for cell in &line.cells {
            let Some(found) = re!(r#"^\W*(\d{1,3},\d{3}|\d{4,6})(?![\w.,/-])"#).exec(slice(&line.digits, cell.from as isize, Some(cell.to as isize))) else {
                continue;
            };
            let digits = found.or(1);
            let value = number_of(digits);
            let from = cell.from + len(found.all()) - digits.len();
            let alone = digits.contains(',') || trim(&cell.text) == digits;
            if alone && value > 999. && value < out.value && out.value - value < 200. {
                if near.as_ref().is_some_and(|d| d.value != value) {
                    return None;
                }
                near.get_or_insert_with(|| Distance {
                    place: super::visit_lines::place(line, from, from + digits.len()),
                    value,
                    units: out.units,
                    is: Kind::Here,
                });
            }
        }
    }
    near
}

/// Mechanics at a dealer begin their notes with the mileage: '47882 REPLACED OIL AND FILTER'.
fn loose(lines: &[Line], best: &Distance) -> bool {
    if best.value < 100. {
        return false;
    }
    let digits = Num(best.value).to_string();
    lines.iter().any(|line| {
        if line == &best.place.line {
            return false;
        }
        let start = line.digits.trim_start_matches(' ');
        let rest = if let Some((whole, fraction)) = digits.split_once('.') {
            start
                .strip_prefix(whole)
                .and_then(|s| s.strip_prefix(|c: char| !matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}')))
                .and_then(|s| s.strip_prefix(fraction))
        } else {
            start.strip_prefix(&digits)
        };
        rest.is_some_and(|s| re!(r"^ +[A-Za-z]{3}").test(s))
    })
}

bridge! {
    "mileageOn" => |given| or_undefined(mileage_on(&given.get::<Vec<Line>>(0)?, &given.get(1)?, given.get::<Option<Line>>(2)?.as_ref())),
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        papers::{paper::RowOnPaper, visit_lines::lines_of},
        records::PieceOnPaper,
    };

    #[test]
    fn a_distance_repeated_before_a_deed_can_have_any_sign_for_the_point() {
        let about = About { units: Units::Metric, ..Default::default() };
        for (extra, sure) in [("45678X9 REPLACED OIL", true), ("45678.9 REPLACED OIL", true), ("OTHER", false)] {
            let rows = ["Mileage: 45678.9", extra].map(|text| {
                let piece = PieceOnPaper { text: text.into(), width: 0.4, height: 0.1, sure: Some(0.55), ..Default::default() };
                RowOnPaper { text: text.into(), pieces: vec![piece.into()], ..Default::default() }.into()
            });
            let read = mileage_on(&lines_of(&rows), &about, None);
            assert_eq!(read.map(|d| (d.value, d.sure)), Some((45678.9, sure)));
        }
    }
}
