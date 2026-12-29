//! What owners write down for themselves: '6/7/2026, 151,102 mi: oil change, cabin filter, new wipers'. There, a bare name says that it is new.

use super::{
    job_words::{Deed, IS_BRAND, Mention, are_pads, mentions_in, names_pads, names_part, places_named},
    paper::{About, CarOnPaper, Said},
    visit_clauses::clauses_in,
    visit_day::ANY_DAY,
    visit_headings::Zone,
    visit_items::{Item, goes_on_behind, is_only_tires},
    visit_lines::{Line, pieces_at, place, shape_of},
    visit_money::{Amount, Kind},
    visit_moods::{Mood, moods_of},
    visit_others::{STRONG, part_of},
    visit_shop::is_surely_address,
    visit_told::{Meaning, Told},
    visit_zones::Heading,
};
use crate::sort::InOrder;
use crate::{
    format::{Units, from_km, to_km},
    js::{
        Re,
        num::{number, round},
        text::{compare, len, slice, trim},
    },
};
use serde::Deserialize;
use std::sync::LazyLock;

#[derive(Deserialize)]
struct Paper {
    lines: Vec<Line>,
    items: Vec<Item>,
    amounts: Vec<Amount>,
    shop: Option<Said<String>>,
}
/// Only somebody who wants to be paid writes these.
static OFFICIAL: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:invoice|receipt|estimate|quotation|(?:work|repair|service) order|customer|sub ?total|tax|labou?r|technician|advisor|authoriz\w*|signature|cashier|register|visa|mastercard|debit|thank you|parking|toll|lane|rental)\b"##,
        "i",
    )
});
pub fn is_note(lines: &[Line], items: &[Item], amounts: &[Amount], shop: Option<&Said<String>>) -> bool {
    shop.is_none()
        && lines.len() < 40
        && !lines.iter().any(|line| line.is_photo || OFFICIAL.test(&line.text) || is_surely_address(&line.text))
        && !amounts.iter().any(|a| matches!(a.kind, Kind::BeforeTax | Kind::Tax | Kind::Balance | Kind::Share | Kind::Insured | Kind::Fee))
        && !items.iter().any(|i| i.is_charged == Some(true))
}
/// On a form, 'Tires' and 'Lights' stand above what was checked. In a note, that is what is new.
pub fn is_named(heading: &Heading) -> bool {
    heading.zone == Zone::Checks && !re!(r#":\W*$|check|look"#, "i").test(&heading.item.text)
}

const UNIT: &str = r"\s?(?:miles?|mi|kms?|k)\b\.?";
static WHEN: LazyLock<Re> = LazyLock::new(|| {
    Re::new(format!(r"(?<![\w$.,/-])(?:{ANY_DAY}|(?:at |@ ?)?(?:\d{{1,3}},\d{{3}}|\d{{5,6}}|\d{{2,3}}(?=k\b))(?:{UNIT})?)(?![\w/]|[.,-]\d)"), "gi")
});
/// 'cabin filter from RockAuto'
static SOURCE: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\bfrom \p{Lu}[\p{L}\d’'.&-]+(?: \p{Lu}[\p{L}\d’'.&-]+)?"##, "gu"));

fn gap(words: &str) -> String {
    " ".repeat(len(words))
}
fn tells_when(text: &str) -> bool {
    WHEN.test(text)
}

/// The text with a gap of the same size for every day, mileage and name of the car.
fn without_when(text: &str, car: Option<&CarOnPaper>) -> String {
    let names: Vec<_> = car.into_iter().flat_map(|c| [&c.year, &c.make, &c.model]).flatten().flat_map(|name| name.split(' ').map(str::to_lowercase)).collect();
    let when = WHEN.replace_by(text, |m| gap(m.all()));
    let source = SOURCE.replace_by(&when, |m| gap(m.all()));
    re!(r#"[\p{L}\d-]+"#, "gu").replace_by(&source, |m| if names.contains(&m.all().to_lowercase()) { gap(m.all()) } else { m.all().to_owned() }).into_owned()
}

static NUMBER: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        format!(
            r"(?<![\w$.,/-])(?<number>\d{{1,3}},\d{{3}}|\d{{5,6}})(?<unit>{UNIT})?(?![\w/]|[.,-]\d)(?!\s(?:until|to go|left|ago|since|later|more|per|warranty)\b)"
        ),
        "gi",
    )
});
/// How far something goes, or when it is due.
static SOMETHING: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:next|due|until|till|by|before|again|every|good|last(?:ed)?|since|after|warranty|drove|trip|range|rated|old|had|for|per|over|about|around|almost|nearly|left|more|within|interval)\b"##,
        "i",
    )
});
/// Nobody knows the miles to the last digit but on the day itself. Plans are for round numbers.
fn is_exact(distance: f64) -> bool {
    distance % 500. != 0.
}

/// Where the car stood, if the note has only one such number: 'Torrent, 151,102 miles', '6/7/2026 at 151,102 changed the oil', 'Oil change 151,102'.
pub fn mileage_in(lines: &[Line], known: Option<Said<f64>>, about: &About, car: Option<&CarOnPaper>) -> Option<Said<f64>> {
    if known.as_ref().is_some_and(|k| k.sure) {
        return known;
    }
    let mut all = lines.iter().flat_map(|line| NUMBER.all(&line.text).map(move |found| (line, found)));
    let Some((line, found)) = all.next() else { return known };
    let digits = found.name("number").unwrap_or_default();
    let unit = found.name("unit").map(trim);
    if all.next().is_some() || (unit.is_none() && !digits.contains(',')) {
        return known;
    }
    let empty = |text: &str| !re!(r#"[\p{L}\d]"#, "u").test(&re!(r#"\b(?:at|with|mileage|odometer|odo)\W*$"#, "i").replace(&without_when(text, car), ""));
    if !empty(&line.text[..found.start()]) && (!empty(&line.text[found.end()..]) || SOMETHING.test(&line.text)) {
        return known;
    }
    let value = number(&digits.replacen(',', "", 1));
    let units = unit.map_or(about.units, |u| if u.starts_with(['k', 'K']) { Units::Metric } else { Units::Us });
    let from = len(&line.text[..found.start()]);
    Some(Said::new(to_km(value, units), pieces_at(&place(line, from, from + len(found.all()))), is_exact(value)))
}

/// Whether it is written like a log: on a day that has come, and with the miles that the car had then.
pub fn is_logged(on: Option<&Said<String>>, odometer: Option<&Said<f64>>, about: &About) -> bool {
    on.is_some_and(|on| !compare(&on.value, &about.today).is_gt()) && odometer.is_some_and(|d| is_exact(round(from_km(d.value, about.units))))
}

const DEEDS: &str = "did|done|finished|completed?|changed|replaced|swapped|switched|installed|fitted";
/// Words beside a thing that leave it as it is.
static LITTLE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        format!(
            r"^(?:{DEEDS}|and|also|plus|then|after|that|that[’']s|the|an?|new|brand|both|all|my|our|its?|it[’']s|one|two|three|four|six|eight|sets?|pairs?|of|front|rear|left|right|upper|lower|inner|outer|driver|passenger|sides?|engine|with|in|on|out|up|for|at|as|i|we|was|were|is|are|been|has|have|got|had|put|went|threw|took|care|finally|just|today|now|again|myself|this|time|same|day|while|too|well|incl|includ(?:ed|ing)|ok|okay|jobs?|work|service|maintenance|change|replacement|oem|aftermarket|genuine|synthetic|full|high|mileage|premium|ceramic|qts?|quarts?|gal|gallons?|rotat(?:ed?|ion)|balanced?|updated?|recharged?|flush(?:ed)?|drain(?:ed)?|(?:re)?fill(?:ed)?|tires?|wheels?|brakes?|pads?|blades?)$"
        ),
        "i",
    )
});
/// '5W-30', '4.5 qt', '2x' and 'CF10134'
static SIZE: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^(?:\d{1,2}w-?\d{2}|\d(?:\.\d{1,2})?x?|x\d|[a-z]{1,5}-?\d[\w-]*)$"##, "i"));
static DID: LazyLock<Re> = LazyLock::new(|| Re::new(format!(r"\b(?:{DEEDS}|took care of|went in|threw in|put in)\b|[✓✔☑]"), "i"));
/// Alone, these can as well have been filled up or turned.
static UNSAID: LazyLock<Re> = LazyLock::new(|| Re::new(r##"fluid|^(?:coolant|oil|new-tires|refrigerant|hybrid-coolant)$"##, ""));

fn is_little(text: &str) -> bool {
    re!(r#"[^\p{L}\d.'’-]+|\.(?!\d)"#, "u")
        .split(text)
        .iter()
        .all(|word| !re!(r#"[\p{L}\d]"#, "u").test(word) || LITTLE.test(word) || SIZE.test(word) || IS_BRAND.test(&word.to_lowercase()))
}

struct Span {
    from: usize,
    to: usize,
}
struct Clause {
    from: usize,
    to: usize,
    words: String,
    /// The line of the item it is in.
    line: usize,
    its: Vec<Mention>,
    /// It names something that can be new.
    is_thing: bool,
    /// Nothing else is said about it.
    is_plain: bool,
    /// It stands above others, or in front of them: 'Plans', 'Done: …'
    is_head: bool,
}

/// Where a sentence is cut: in front of each line, behind a colon, and between the things of a list.
fn spans_of(text: &str, lines: &[usize]) -> Vec<Span> {
    let whole = mentions_in(text);
    let mut cuts = vec![0, len(text)];
    cuts.extend(lines.iter().copied().filter(|&at| !goes_on_behind(slice(text, 0, Some(at as isize)))));
    cuts.extend(re!(r#":(?=\s)"#, "g").all(text).map(|m| len(&text[..m.start()]) + 1));
    cuts.order();
    cuts.dedup();
    let mut spans: Vec<Span> = vec![];
    for pair in cuts.windows(2) {
        let own = slice(text, pair[0] as isize, Some(pair[1] as isize));
        let mut end = 0;
        for part in clauses_in(own) {
            let Some(offset) = own[end..].find(part.as_str()) else { continue };
            let start = end + offset;
            end = start + part.len();
            let from = pair[0] + len(&own[..start]);
            let to = from + len(&part);
            // 'Oil and filter' is one thing, and so is 'new cabin' with 'filter' in the next line.
            if let Some(last) = spans.last_mut()
                && whole.iter().any(|m| m.from < from && m.to > from)
            {
                last.to = to
            } else {
                spans.push(Span { from, to })
            }
        }
    }
    spans
}

/// The parts of a sentence, each without the marks around it. `starts` is where its lines begin.
fn clauses_of(text: &str, starts: impl Iterator<Item = usize>) -> Vec<Clause> {
    let size = len(text);
    let mut lines = vec![0];
    lines.extend(starts.filter(|&at| at > 0 && at < size));
    let line_at = |at| lines.partition_point(|&start| start <= at) - 1;
    let spans = spans_of(text, &lines);
    spans
        .iter()
        .filter_map(|span| {
            let within = slice(text, span.from as isize, Some(span.to as isize));
            let from = span.from + len(re!(r#"^[^\p{L}\d✓✔☑]*(?:and\s+)?"#, "iu").exec(within)?.all());
            let words = re!(r#"[^\p{L}\d)✓✔☑]+$"#, "u").replace(slice(text, from as isize, Some(span.to as isize)), "").into_owned();
            if words.is_empty() {
                return None;
            }
            let its = mentions_in(&words);
            let part = part_of(&words);
            let named = its
                .iter()
                .map(|m| (m.from, m.to))
                .chain(places_named(&words).into_iter().map(|p| (p.from, p.to)))
                .chain(part.iter().map(|p| (p.from, p.from + len(&p.phrase))));
            let mut left = words.clone();
            for (a, b) in named {
                left = format!("{}{}{}", slice(&left, 0, Some(a as isize)), " ".repeat(b.saturating_sub(a)), slice(&left, b as isize, None))
            }
            let is_plain = is_little(&left);
            let is_thing = !its.is_empty() || part.is_some() || is_only_tires(&words) || names_pads(&words) || (is_plain && names_part(&words));
            let line = line_at(from);
            let marked = re!(r#"^\s*(?:[-•*·+>]|\d{1,2}[.)])\s"#).test(slice(text, lines[line] as isize, Some(from as isize)));
            let alone = !marked
                && spans.iter().filter(|one| line_at(one.from) == line).count() == 1
                && re!(r#"\s+"#).split(&words).len() < 3
                && !re!(r#"\d"#).test(&words);
            let to = from + len(&words);
            let is_head = !is_thing && (slice(text, to as isize, None).starts_with(':') || alone);
            Some(Clause { from, to, words, line, its, is_thing, is_plain, is_head })
        })
        .collect()
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Says {
    Done,
    Open,
    Looked,
}
static DONE_HEAD: LazyLock<Re> = LazyLock::new(|| Re::new(format!(r"\b(?:{DEEDS}|new|today|work|jobs?|repairs?|service|maintenance)\b"), "i"));
/// What a heading says about the things below it. Before the first day it is only a title: 'Garage log'
fn saying_of(c: &Clause, begun: bool) -> Option<Says> {
    if re!(r#"check|look|inspect|test"#, "i").test(&c.words) {
        Some(Says::Looked)
    } else if DONE_HEAD.test(&c.words) {
        Some(Says::Done)
    } else if c.is_plain || !begun {
        None
    } else {
        Some(Says::Open)
    }
}

/// So many bare names can also be a list of what there is to look after.
const MANY: usize = 8;
static ROTORS: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^\W*(?:(?:new|both|front|rear)\W+)*(?:rotors?|drums?)\W*$"##, "i"));
const AGAINST: [Mood; 6] = [Mood::Wish, Mood::Not, Mood::Never, Mood::Said, Mood::Before, Mood::Bad];

fn keep(found: &mut Vec<Told>, one: &Told, rest: usize, to: usize) {
    let before = slice(&one.text, rest as isize, Some(to as isize));
    let from = rest + re!(r#"^[\s,;&+–-]*(?:and\s+)?"#, "i").exec(before).map_or(0, |m| len(m.all()));
    let words = re!(r#"(?:\s+and)?[\s,;&+–-]*$"#, "i").replace(slice(&one.text, from as isize, Some(to as isize)), "");
    if re!(r#"[a-z]{2}"#, "i").test(&words) {
        found.push(one.with(|part| {
            part.from = one.from + from;
            part.to = part.from + len(&words);
            part.text = words.into_owned();
        }))
    }
}

/// The same, with each bare name as a sentence of its own. 'done' is among its moods if that is what it means for sure.
pub fn noted(told: &[Told], car: Option<&CarOnPaper>, is_log: bool) -> Vec<Told> {
    let done = told.iter().any(|one| one.is == Meaning::Did && one.moods.contains(&Mood::Done));
    let mut begun = false;
    // What goes for all lines below, and what only for the rest of a line: 'Plans: cabin filter'
    let mut below = None;
    let mut beside = None;
    let mut all = vec![];
    for one in told {
        let item = &one.item;
        let text = &one.text;
        let deed = one.is == Meaning::Did && one.moods.contains(&Mood::Done);
        let was_begun = begun;
        begun |= tells_when(text);
        // 'Cabin filter later', and in the next line 'wipers'
        if one.is == Meaning::Wants && (one.moods.contains(&Mood::Wish) || one.moods.contains(&Mood::Not)) {
            below = Some(Says::Open)
        } else if deed {
            below = None
        }
        if !matches!(one.is, Meaning::Named | Meaning::Did) || !matches!(one.zone, None | Some(Zone::Work | Zone::Parts)) || item.price.is_some() {
            all.push(one.clone());
            continue;
        }
        let plain = without_when(text, car);
        let known_deed = |m: &Mention| m.how != Deed::Named && m.is_vague != Some(true);
        let known = if one.is == Meaning::Did { mentions_in(&plain).into_iter().filter(known_deed).collect::<Vec<_>>() } else { vec![] };
        let mut found = vec![];
        let (mut rest, mut new) = (0, false);
        let clauses = clauses_of(&plain, item.parts.iter().filter_map(|p| p.start.checked_sub(one.from)));
        for (at, c) in clauses.iter().enumerate() {
            let (from, to, words) = (c.from, c.to, &c.words);
            let next = clauses.get(at + 1);
            let place = item.parts.iter().rposition(|p| p.start <= one.from + from).map(|index| (item, index));
            if beside.is_some_and(|(_, previous)| previous != place) {
                beside = None
            }
            if c.is_head
                && let Some(says) = saying_of(c, was_begun || tells_when(slice(text, 0, Some(from as isize))) || !found.is_empty())
            {
                if next.is_some_and(|n| n.line == c.line) {
                    beside = Some((says, place))
                } else {
                    below = Some(says);
                    beside = None
                }
            }
            let list = beside.map(|(says, _)| says).or(below);
            if !c.is_thing || list == Some(Says::Looked) {
                continue;
            }
            begun = true;
            // 'Replaced the alternator' says it all itself.
            if one.is == Meaning::Did && (c.its.iter().any(known_deed) || (c.its.is_empty() && STRONG.test(&shape_of(words)))) {
                if at > 0 && c.line > clauses[at - 1].line {
                    keep(&mut found, one, rest, from);
                    rest = from;
                    new = true
                }
                continue;
            }
            let mut note = |mood: Option<Mood>| {
                keep(&mut found, one, rest, from);
                rest = to;
                found.push(one.with(|part| {
                    part.from = one.from + from;
                    part.to = one.from + to;
                    part.text = slice(text, from as isize, Some(to as isize)).to_owned();
                    part.is = if mood == Some(Mood::Not) { Meaning::Wants } else { Meaning::Did };
                    if mood != Some(Mood::Not) {
                        part.zone = Some(Zone::Note)
                    }
                    part.moods = mood.into_iter().collect();
                }));
            };
            if !DID.test(words)
                && next.is_some_and(|n| {
                    !n.is_thing && {
                        let behind = moods_of(slice(&plain, from as isize, Some(n.to as isize)));
                        AGAINST.iter().any(|m| behind.contains(m))
                    }
                })
            {
                new = true;
                note(Some(Mood::Not));
                continue;
            }
            // The verb of a list stands in front of it.
            if deed && known.iter().any(|m| m.from < to && m.to > from) {
                note(Some(Mood::Done));
                continue;
            }
            new = true;
            let did = DID.test(words) || next.is_some_and(|n| !n.is_thing && n.is_plain && DID.test(&n.words));
            // 'Cabin filter - Dad knows how'
            let bare = c.is_plain && (did || next.is_none_or(|n| n.line != c.line || n.is_thing || n.is_plain));
            let below = list == Some(Says::Done) || (one.zone == Some(Zone::Work) && list != Some(Says::Open));
            let meant = did
                || below
                || part_of(words).is_some()
                || c.its.iter().any(|m| m.how != Deed::Named || !UNSAID.test(&m.job) || (m.job == "oil" && re!(r#"filter"#, "i").test(words)));
            let listed = done
                && (re!(r#"^\W*[-•*·+]"#).test(&item.text)
                    || re!(r#"^(?:also|plus|new)\b"#, "i").test(words)
                    || re!(r#"\b(?:and|also|plus)\s*$"#, "i").test(slice(&plain, 0, Some(from as isize))));
            let sure = bare && meant && list != Some(Says::Open) && !is_only_tires(words) && (is_log || deed || did || below || listed);
            note(sure.then_some(Mood::Done));
        }
        if !new {
            all.push(one.clone())
        } else {
            keep(&mut found, one, rest, len(text));
            all.extend(found)
        }
    }
    let bare = all.iter().filter(|one| one.zone == Some(Zone::Note));
    // 'Front pads and rotors': the job of the pads tells it all.
    let pads = bare.clone().any(|one| are_pads(&one.text) || names_pads(&one.text));
    let unsure = !done && bare.clone().count() >= MANY && !bare.clone().any(|one| DID.test(&one.text));
    all.retain(|one| !(one.zone == Some(Zone::Note) && pads && ROTORS.test(&one.text)));
    if unsure {
        for one in &mut all {
            if one.zone == Some(Zone::Note) {
                *one = one.with(|part| part.moods.clear())
            }
        }
    }
    all
}

bridge! {
    "isNote" => |given| {
        let p: Paper = given.get(0)?;
        say(is_note(&p.lines, &p.items, &p.amounts, p.shop.as_ref()))
    },
    "isNamed" => |given| say(is_named(&given.get(0)?)),
    "mileageIn" => |given| {
        or_undefined(mileage_in(&given.get::<Vec<Line>>(0)?, given.get(1)?, &given.get(2)?, given.get::<Option<CarOnPaper>>(3)?.as_ref()))
    },
    "isLogged" => |given| {
        say(is_logged(given.get::<Option<Said<String>>>(0)?.as_ref(), given.get::<Option<Said<f64>>>(1)?.as_ref(), &given.get(2)?))
    },
    "noted" => |given| say(noted(&given.get::<Vec<Told>>(0)?, given.get::<Option<CarOnPaper>>(1)?.as_ref(), given.get(2)?)),
}
