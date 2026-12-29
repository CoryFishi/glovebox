//! What the shop wants to do next, what it found worn, and when the car should come back, each thing once.

use super::{
    job_words::{jobs_wanted, mentions_in, names_part, subjects_in},
    paper::{About, Advice},
    visit_day::days_in,
    visit_headings::Zone,
    visit_items::{Item, NOTE_OF, pieces_of},
    visit_kind::Topic,
    visit_lines::{Line, above, before, pieces_at, place, says, shape_of},
    visit_moods::{Mood, moods_of, refusal_in},
    visit_private::is_private,
    visit_same::{is_about, is_same},
    visit_text::{sentence_of, sides_out},
    visit_told::{Meaning, NEXT_TIME, Told, mentions_deed},
};
use crate::{
    js::{
        Re,
        num::Num,
        text::{len, locale_compare, slice, trim},
    },
    records::Piece,
};
use serde::Deserialize;
use std::{collections::HashSet, sync::LazyLock};

#[derive(Deserialize)]
struct Paper {
    lines: Vec<Line>,
    told: Vec<Told>,
    done: Done,
    /// What else was done: 'Oxygen sensor replaced'.
    others: Vec<String>,
    topic: Option<Topic>,
}
#[derive(Deserialize)]
struct Done {
    #[serde(rename = "$set")]
    jobs: Vec<String>,
}

struct Point<'a> {
    texts: Vec<String>,
    from: Vec<Piece>,
    jobs: Vec<String>,
    /// Its last sentence.
    last: &'a Told,
    at: usize,
    /// It only says how a thing is, and not that somebody should do something.
    is_finding: bool,
    /// When to come back. That counts for what was done today, too.
    is_next: bool,
    /// What it costs all in all. Nothing if the parts for it have prices of their own.
    price: Option<f64>,
    /// It is work with a price. The parts for it can follow.
    is_work: bool,
}

pub fn advice_of(lines: &[Line], told: &[Told], done: &[&str], others: &[&str], topic: Option<&Topic>, about: &About) -> Vec<Advice> {
    let points = points_in(told, topic);
    let deeds: Vec<_> = told.iter().filter(|one| one.is == Meaning::Did && one.moods.contains(&Mood::Done)).collect();
    let keep = |index: usize, point: &Point| {
        if point.is_next {
            return true;
        }
        if !point.jobs.is_empty()
            && point.jobs.iter().all(|job| done.contains(&job.as_str()) || points[..index].iter().any(|other| !other.is_next && other.jobs.contains(job)))
        {
            return false;
        }
        let text = point.texts.join(" ");
        // What the shop recommended in the morning and then did, or found on one page and repaired on the next.
        let is_done = || {
            others.iter().any(|other| is_about(other, &text))
                || deeds.iter().any(|deed| deed.item.line.page > point.last.item.line.page && is_about(&deed.text, &text))
        };
        if point.jobs.is_empty()
            && point.price.unwrap_or_default() == 0.
            && !re!(r#"\$ ?\d"#).test(&text)
            && !point.last.moods.contains(&Mood::Not)
            && is_done()
        {
            return false;
        }
        if !point.is_finding {
            return true;
        }
        // What was broken when the car came in has been repaired, or there is an offer for it.
        !deeds.iter().any(|deed| deed.section == point.last.section && is_about(&deed.text, &text))
            && !points.iter().any(|other| !std::ptr::eq(other, point) && !other.is_finding && !other.is_next && is_about(&other.texts.join(" "), &text))
    };
    let kept: Vec<_> = points.iter().enumerate().map(|(i, p)| keep(i, p)).collect();
    let points = points.into_iter().zip(kept).filter_map(|(p, keep)| keep.then_some(p)).collect();
    let mut all = only_once(one_next(points).into_iter().filter_map(|point| {
        let text = cleaned(&point.texts, point.price, &about.currency);
        let job = if point.is_next {
            job_of_next(&point.texts.join(" "), &point.jobs, done, topic)
        } else {
            point.jobs.into_iter().find(|j| !done.contains(&j.as_str()))
        };
        // The phone number of the customer stands next to all kinds of things on a form.
        (!text.is_empty() && !is_private(&text)).then_some(Advice { text, job, from: point.from })
    }));
    if let Some(topic) = topic
        && matches!(topic.job.as_str(), "insurance" | "registration" | "inspection")
        && !all.iter().any(|a| WHEN.test(&a.text) && EXPIRES.test(&shape_of(&a.text)))
        && let Some(mut expiry) = expiry_on(lines, about)
    {
        expiry.job = Some(topic.job.clone());
        all.push(expiry)
    }
    all
}

/// Copies of a page are in some files.
fn only_once(all: impl Iterator<Item = Advice>) -> Vec<Advice> {
    let mut seen = HashSet::new();
    all.filter(|a| seen.insert(a.text.to_lowercase())).collect()
}

/// Some print the day of the next service, its miles and a sentence with both. The sentence is enough, and a day and its miles are one thing.
fn one_next(mut points: Vec<Point>) -> Vec<Point> {
    let next: Vec<_> = points.iter().enumerate().filter_map(|(i, p)| (p.is_next && SERVICE.test(&shape_of(&p.texts.join(" ")))).then_some(i)).collect();
    let day = |i: usize| DAY.test(&points[i].texts.join(" "));
    let miles = |i: usize| re!(r#"\b\d{1,3},?\d{3}\b(?! ?[$€])"#).test(&DAY.replace(&points[i].texts.join(" "), ""));
    let like = |i: usize, j: usize| points[i].jobs == points[j].jobs;
    if let Some(&whole) = next.iter().find(|&&i| day(i) && miles(i)) {
        let remove: Vec<_> = next.iter().copied().filter(|&i| i != whole && like(i, whole)).collect();
        return points.into_iter().enumerate().filter_map(|(i, p)| (!remove.contains(&i)).then_some(p)).collect();
    }
    if let [first, second] = next[..]
        && like(first, second)
        && day(first) != day(second)
        && miles(first) != miles(second)
    {
        let other = points.remove(second);
        points[first].texts.extend(other.texts);
        points[first].from.extend(other.from);
    }
    points
}

/// 'We recommend new pads soon' is about the pads in the sentence before it.
static REFERS: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:it|its|them|they|these|this|that|both|ones?|again)\b"##, "i"));
static PERSON: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:technician|tech|advisor|adviser|inspector|mechanic|signature|signed|page|installer)\b"##, "i"));
static NUTS: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:lug|wheel) ?nuts?\b|\bre-?torque|\bre-?tighten"##, "i"));
const MONTH: &str = "(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*";
static WHEN: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        format!(
            r"\d[/.-]\d{{1,2}}[/.-]\d{{2}}|\b\d{{1,2}}/(?:20)?\d\d\b|\d ?-?{MONTH}|\b{MONTH}\.? \d|\bin {MONTH}\b|\d,\d{{3}}|\b\d{{4,6}}\b|\d ?(?:k|mi|miles?|kms?|months?|weeks?|years?|yrs?|days?|%)(?![a-z])|\b(?:soon|spring|summer|fall|autumn|winter)\b|\b(?:two|three|four|five|six|twelve) (?:weeks|months|years|thousand)"
        ),
        "i",
    )
});
/// The day or the mileage below a heading like 'Next service'.
static STRICT: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        format!(
            r"\d[/.-]\d{{1,2}}[/.-]\d{{2}}|\b(?:0?[1-9]|1[0-2])/(?:20)?(?!32)[2-9]\d\b|\d ?-?{MONTH}|\b{MONTH}\.? \d|\d,\d{{3}}|\d ?(?:k|mi|miles?|kms?|months?|weeks?|years?|%)(?![a-z])"
        ),
        "i",
    )
});
static DAY: LazyLock<Re> = LazyLock::new(|| Re::new(format!(r"\d{{1,2}}[/.-]\d{{1,2}}[/.-]\d{{2,4}}|\b{MONTH}\.? \d{{1,2}},? \d{{4}}"), "i"));
static COMING: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:next|again|come (?:back|by|in)|bring (?:it |her |him |the car |your car )?(?:back|in)|return(?! (?:it |car |vehicle |the (?:car|vehicle) )?to (?:the )?(?:cust|customer|owner|client|guest)\b)|see you|stop by)\b"##,
        "i",
    )
});
static ADVERT: LazyLock<Re> = LazyLock::new(|| {
    says(&["book", "online", "www", "coupon", "off your", "off any", "save", "free top off", "call us", "call", "if it rains", "rain check", "free rewash"])
});
static SERVICE: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "next service",
        "next oil",
        "service due",
        "service is due",
        "next scheduled",
        "next maintenance",
        "maintenance due",
        "next visit",
        "come back at",
        "return at",
        "return by",
        "see you",
    ])
});

/// 'Advised customer that the exhaust is loose'
static ADVISED: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^\W*(?:we )?(?:advised|told|informed|notified) (?:the )?(?:customer|cust\.?|owner|client|guest) (?:(?:that|of|about|to) (?=\S)|(?=the\b))"##,
        "i",
    )
});
/// Things of a car that no job is about. If a short line says that one of them is broken, somebody should know.
static THING: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:(?:skid|license|number) plates?|(?:heat|splash|dust|wind) (?:shields?|guards?)|mud ?flaps?|hub ?caps?|trims?|mou?ldings?|doors?|windows?|seats?|horn|(?:lug|wheel) studs?|hoses?|boots?|axles?|shafts?|manifolds?|pipes?|resonator|straps?|brackets?|hangers?|grille|hood|trunk|hatch|tail ?gate|lift ?gate|fuses?|relays?|tensioners?|pulleys?|condenser|compressor|evaporator|u-?joints?|bearings?|hubs?|seals?|gaskets?|injectors?|valves?|canister|springs?|rims?|(?:sun|moon) ?roof|carpets?|air ?bags?|gauges?|speedometer|radio|speakers?|antenna|cameras?|sensors?|wiring|harness|connectors?|sub ?frame|frame|rockers?|rocker panels?|floor pans?|clutch|pedals?|shifter|engine|motors?|reflectors?|weather ?strip(?:ping|s)?|hitch|cylinders?)\b"##,
        "i",
    )
});
/// Whoever finds something says it in a few words. A long sentence tells what was wrong and how it was repaired.
fn is_story(one: &Told) -> bool {
    !one.moods.contains(&Mood::Wish) && one.zone != Some(Zone::Advice) && re!(r#"\s+"#).split(trim(&one.text)).len() > 20 && refusal_in(&one.text).is_none()
}
/// The number of a job, a part or a mechanic, and the hours it took.
static CODE: LazyLock<Re> =
    LazyLock::new(|| Re::new(r##"^\W*(?:\d{5,}|[A-Z\d]{2,4}(?:-[A-Z\d]{2,5}){2}|[A-Z]{1,4}-?\d{4,}[A-Z]?|\d{1,2}\/\d{1,2}\/\d{2,4}(?: \d.*)?)\W*$"##, ""));
/// '18-40-207 » REPAIR WINDOW » 20417755 » 12/11/2026 13:00' is a row of a table and nothing that anybody recommends.
fn is_row(item: &Item) -> bool {
    item.text.contains('\t') && item.text.split('\t').filter(|cell| CODE.test(cell)).nth(1).is_some()
}

fn points_in<'a>(told: &'a [Told], topic: Option<&Topic>) -> Vec<Point<'a>> {
    let mut points: Vec<Point> = vec![];
    // The days that belong to a heading above them.
    let mut used = HashSet::new();
    for (at, one) in told.iter().enumerate() {
        if used.contains(&at) || is_row(&one.item) || is_story(one) {
            continue;
        }
        // 'Changed oil, front pads worn  59.95': the price is for the oil.
        let price = one.item.price.filter(|_| !told.iter().any(|other| !std::ptr::eq(other, one) && other.item == one.item && other.is == Meaning::Did));
        let point = |text: String, from: Option<Vec<Piece>>| Point {
            is_next: from.is_some(),
            from: from.unwrap_or_else(|| pieces_of(&one.item, Some(one.from), Some(one.to))),
            jobs: wanted_by(&text),
            last: one,
            at,
            is_finding: one.moods.contains(&Mood::Bad)
                && !one.moods.contains(&Mood::Wish)
                && !one.moods.contains(&Mood::Not)
                && one.zone != Some(Zone::Advice)
                && price.unwrap_or_default() == 0.,
            price,
            is_work: price.unwrap_or_default() != 0. && mentions_deed(&text),
            texts: vec![text],
        };
        if one.is == Meaning::Next
            || (one.is == Meaning::Wants
                && (COMING.test(&one.text) || EXPIRES.test(&shape_of(&one.text)))
                && WHEN.test(&one.text)
                && one.item.price.unwrap_or_default() == 0.)
        {
            if let Some((text, from, value)) = next_from(told, at) {
                points.push(point(text, Some(from)));
                used.extend(value)
            }
            continue;
        }
        let near = points.last().is_some_and(|p| p.last.item == one.item || p.at + 2 >= at);
        let onward = subject_of(told, at);
        // 'New wiper blades, set. Offered, customer said no'
        if one.is == Meaning::None
            && let Some(last) = points.last_mut()
            && last.last.item == one.item
            && refusal_in(&one.text).is_some()
            && !last.last.moods.contains(&Mood::Bad)
            && !last.last.moods.contains(&Mood::Wish)
        {
            last.texts.push(one.text.clone());
            last.from.extend(pieces_of(&one.item, Some(one.from), Some(one.to)));
        }
        if let Some(text) = onward {
            points.push(point(text, None));
            continue;
        }
        if one.is != Meaning::Wants {
            continue;
        }
        let text = if topic.is_some_and(|t| matches!(t.job.as_str(), "look-over" | "inspection")) || one.zone == Some(Zone::Checks) {
            without_title(&one.text)
        } else {
            ADVISED.replace(&one.text, "").into_owned()
        };
        let jobs = wanted_by(&text);
        let add = |to: &mut Point<'a>| {
            if to.texts.len() > 2 {
                return;
            }
            // Many list it where they looked and once more where they recommend it, with the price.
            if !to.texts.iter().any(|other| is_same(other, &text)) {
                to.texts.push(text.clone())
            }
            to.from.extend(pieces_of(&one.item, Some(one.from), Some(one.to)));
            to.last = one;
            to.at = at;
            to.price = to.price.or(price);
            to.is_finding &= !one.moods.contains(&Mood::Wish) && !one.moods.contains(&Mood::Not);
        };
        let fault = one.moods.contains(&Mood::Bad)
            && (ADVISED.test(&one.text) || (THING.test(&text) && !mentions_deed(&text) && re!(r#"\s+"#).split(trim(&text)).len() < 7));
        if jobs.is_empty() && !names_part(&text) && !NUTS.test(&text) && !fault {
            if let Some(last) = points.last_mut()
                && near
                && !last.is_next
                && !PERSON.test(&text)
                && !one.moods.contains(&Mood::Terms)
                && (REFERS.test(&text) || re!(r#"\d"#).test(&text) || one.moods.contains(&Mood::Wish))
                && !re!(r#":"#).test(&text)
            {
                add(last)
            }
        } else if let Some(last) = points.last_mut()
            && near
            && !last.is_next
            && !last.jobs.is_empty()
            && if jobs.is_empty() { re!(r#"\b(?:pads?|rotors?|brakes?|tires?)\b"#, "i").test(&text) } else { jobs.iter().all(|j| last.jobs.contains(j)) }
        {
            add(last)
        }
        // The parts for something that was declined belong to it.
        else if jobs.is_empty()
            && one.item.price.unwrap_or_default() != 0.
            && let Some(last) = points.last_mut()
            && last.is_work
            && last.last.zone == one.zone
            && near
            && !mentions_deed(&text)
        {
            last.price = None;
            last.last = one;
            last.at = at;
        } else if !text.is_empty() {
            points.extend(separate(&SUFFIX.replace(&text, "")).into_iter().map(|part| point(part, None)))
        }
    }
    points
}

/// The jobs a sentence wants. 'Air filter dirty, at the next oil change' wants only one.
fn wanted_by(text: &str) -> Vec<String> {
    let own = NEXT_TIME.replace(text, "");
    jobs_wanted(if names_part(&own) { &own } else { text }).into_iter().filter(|job| job != "look-over").collect()
}

/// 'Wipers are bad and left tail lamp is out' are two things, 'pads and rotors' are one.
fn separate(sentence: &str) -> Vec<String> {
    let text = re!(r#"^\W*while [^,]{3,40}, "#, "i").replace(sentence, "");
    if NEXT_TIME.test(&text) && names_part(&NEXT_TIME.replace(&text, "")) {
        return vec![sentence.to_owned()];
    }
    let one = |parts: &[&str]| parts.iter().map(|p| wanted_by(p).join(",")).collect::<HashSet<_>>().len() < parts.len();
    let list = re!(r#",?\s+(?:and|&)\s+|,\s+"#, "i").split(&text);
    if list.len() > 1 && list.iter().all(|p| !wanted_by(p).is_empty()) && !one(&list) {
        return list.into_iter().map(str::to_owned).collect();
    }
    let halves = re!(r#",?\s+(?:and|&)\s+"#, "i").split(&text);
    let says = |part: &str| mentions_deed(part) || re!(r#"\$"#).test(part) || is_trouble(part);
    if halves.len() == 2 && halves.iter().all(|p| names_part(p) && says(p)) && !one(&halves) {
        halves.into_iter().map(str::to_owned).collect()
    } else {
        vec![sentence.to_owned()]
    }
}

/// The names of some points on a check list sound as if something was wrong: 'Transfer case, visible leaks'.
static TITLE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"[,(]?\s*(?:\b(?:for|any|signs? of)\s+)?\b(?:visible (?:fluid )?leaks?|(?:or|and|&) (?:other|any) (?:fluid )?leaks?|cracks?(?:,| or| and|\/) ?chips?|chips?(?:,| or| and|\/) ?cracks?|wear patterns?|leaks? (?:or|and) damage|(?:for|signs? of|check for) (?:leaks?|wear|damage|play))\)?"##,
        "i",
    )
});

fn is_trouble(words: &str) -> bool {
    moods_of(words).iter().any(|m| matches!(m, Mood::Bad | Mood::Wish | Mood::Not))
}
fn without_title(text: &str) -> String {
    let Some(found) = TITLE.exec(text) else { return text.to_owned() };
    let ahead = &text[..found.start()];
    let after = trim(&text[found.end()..]);
    let both = format!("{ahead} {after}");
    if !is_trouble(&both) {
        return String::new();
    }
    if is_trouble(after) && names_part(after) { after.to_owned() } else { both }
}

/// 'Your battery took a beating. If it cranks slow this fall, get it tested.' The second sentence says what to do, but only the first one with what.
fn subject_of(told: &[Told], at: usize) -> Option<String> {
    let one = &told[at];
    let over = told.get(at.checked_sub(1)?)?;
    if over.item.line.page != one.item.line.page
        || over.section != one.section
        || names_part(&one.text)
        || !REFERS.test(&ADVISED.replace(&one.text, ""))
        || matches!(over.is, Meaning::Wants | Meaning::Next | Meaning::None)
    {
        return None;
    }
    if !(one.is == Meaning::Wants || (one.is == Meaning::None && re!(r#"^\W*if (?:it|they)\b.*\b(?:get|have|bring|come|take)\b"#, "i").test(&one.text))) {
        return None;
    }
    let mut named: Vec<_> = mentions_in(&over.text).iter().map(|m| (m.job.clone(), m.from, m.to)).collect();
    if named.is_empty() {
        named = subjects_in(&over.text).into_iter().map(|m| (m.job, m.from, m.to)).collect()
    }
    let (first, others) = named.split_first()?;
    if others.iter().any(|m| m.0 != first.0) {
        return None;
    }
    Some(format!("{}: {}", slice(&over.text, first.1 as isize, Some(first.2 as isize)), one.text))
}

/// Everything that says when to come back: the sentence itself, or a heading with the day below it.
fn next_from(told: &[Told], at: usize) -> Option<(String, Vec<Piece>, Option<usize>)> {
    let one = &told[at];
    if ADVERT.test(&shape_of(&one.text)) {
        return None;
    }
    let mut own = pieces_of(&one.item, Some(one.from), Some(one.to));
    let item = &one.item;
    if WHEN.test(&one.text) {
        // 'DUE AT 141,622 MILES OR MONTH', and beside it '02 DAY 17 YEAR 25'
        let end = &item.parts.last()?.place;
        let rest = if re!(r#"\bmonth$"#, "i").test(&one.text) {
            re!(r#"^(?:\W+(?:\d+|day|year)\b)+"#, "i").exec(slice(&end.line.text, end.to as isize, None)).map_or("", |m| m.all())
        } else {
            ""
        };
        let words = format!("{}{rest}", one.text);
        let text = re!(r#"\s+or month\b\D*$"#, "i")
            .replace(&re!(r#"\bmonth\W+(\d{1,2})\W+day\W+(\d{1,2})\W+year\W+(\d{2,4})\b"#, "i").replace(&words, "$1/$2/$3"), "")
            .into_owned();
        if !rest.is_empty() {
            own.extend(pieces_at(&place(&end.line, end.to, end.to + len(rest))))
        }
        return Some((text, own, None));
    }
    let (index, value) = told.iter().enumerate().skip(at + 1).find(|(_, v)| {
        let other = &v.item;
        other.line.page == item.line.page
            && other.line.at <= item.line.at + 8
            && v.is != Meaning::None
            && STRICT.test(&v.text)
            && len(&v.text) < 90
            && (!names_part(&v.text) || re!(r#"\b(?:oil life|display|minder|monitor)\b"#, "i").test(&v.text))
            && !is_private(&v.text)
            && other.price.is_none()
            && (other.line == item.line || (other.left > item.left - 0.06 && other.left < item.right.max(item.left + 0.12)))
    })?;
    let heading = re!(r#"[\s.,:*_-]+$"#).replace(&one.text, "");
    let words = re!(r#"^(?:When|At|By|In|On|Or|After)\b"#).replace_by(&value.text, |m| m.all().to_lowercase());
    own.extend(pieces_of(&value.item, Some(value.from), Some(value.to)));
    Some((format!("{heading} {words}"), own, Some(index)))
}

fn job_of_next(text: &str, jobs: &[String], done: &[&str], topic: Option<&Topic>) -> Option<String> {
    if jobs.len() == 1 {
        return jobs.first().cloned();
    }
    if let Some(topic) = topic.filter(|t| !matches!(t.job.as_str(), "look-over" | "battery-check")) {
        return Some(topic.job.clone());
    }
    // Whoever changes the oil means the next time by 'next service'.
    (jobs.is_empty() && done.contains(&"oil") && SERVICE.test(&shape_of(text))).then(|| "oil".into())
}

static EXPIRES: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "expires",
        "expire",
        "expiration",
        "expiration date",
        "exp date",
        "valid through",
        "valid until",
        "valid thru",
        "good through",
        "good until",
        "next inspection",
        "inspection due",
        "renew by",
        "next test",
    ])
});
/// Until when a card or a sticker is good.
fn expiry_on(lines: &[Line], about: &About) -> Option<Advice> {
    let days = days_in(lines, about);
    let last = days
        .iter()
        .filter(|d| {
            d.value.as_str() > "2000"
                && (before(&d.place).is_some_and(|l| EXPIRES.test(&l.shape)) || above(lines, &d.place).is_some_and(|l| EXPIRES.test(&l.shape)))
        })
        .min_by(|a, b| locale_compare(&b.value, &a.value))?;
    Some(Advice { text: format!("Expires {}", slice(&last.line.text, last.from as isize, Some(last.to as isize))), from: pieces_at(&last.place), job: None })
}

static PREFIX: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^(?:\W+|(?:and|but)(?=\s)|(?:red|yellow|amber|orange|decl(?:ined)?|deferred|rec|notes?|advisor(?:y|ies)|inspector remarks|remarks?|comments?|advisor note|\d{1,2}[.)])(?![a-z])[:\-–»\s]*)+"##,
        "i",
    )
});
static SUFFIX: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"[,;]?\s*(?:told (?:the )?(?:customer|owner)|advised (?:the )?(?:customer|owner)|(?:customer|owner) (?:advised|notified|informed)|whichever (?:comes|is|occurs) first|ask for an appointment|call for an appointment|call us (?:when|once|if) you(?: are|[’']re) ready|don[’']t forget(?: it)?|please)[.!]?$"##,
        "i",
    )
});

/// The amount on a bill, with commas and two places for cents. Half a cent rounds up in the printed number.
fn printed_price(price: f64) -> String {
    if price < 0.005 {
        return "0.00".to_owned();
    }
    if !price.is_finite() {
        return "∞".to_owned();
    }
    let decimal = Num(price).to_string();
    let (mantissa, power) = decimal.split_once("e+").map_or((decimal.as_str(), None), |(m, e)| (m, e.parse::<usize>().ok()));
    let (whole, part) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    let mut digits: Vec<_> = whole.bytes().chain(part.bytes()).collect();
    let count = power.map_or(whole.len(), |e| e + 1) + 2;
    let up = digits.get(count).is_some_and(|&digit| digit >= b'5');
    digits.resize(count, b'0');
    if up {
        if let Some(i) = digits.iter().rposition(|&b| b != b'9') {
            digits[i] += 1;
            digits[i + 1..].fill(b'0')
        } else {
            digits.fill(b'0');
            digits.insert(0, b'1')
        }
    }
    let mut out = String::new();
    let point = digits.len() - 2;
    for (i, d) in digits.into_iter().enumerate() {
        if i == point {
            out.push('.')
        } else if i > 0 && i < point && (point - i).is_multiple_of(3) {
            out.push(',')
        }
        out.push(d as char);
    }
    out
}

/// Short, and in the words of the paper.
fn cleaned(texts: &[String], price: Option<f64>, currency: &str) -> String {
    let parts = texts.iter().map(|text| {
        let plain = NOTE_OF.replace(text, "");
        let plain = re!(r#"^\d{1,2}\t"#).replace(&plain, "");
        let plain = PREFIX.replace(&plain, "");
        let plain = re!(r#"\s*\t\s*"#, "g").replace(&plain, ", ");
        let plain = SUFFIX.replace(&plain, "");
        let plain = SUFFIX.replace(&plain, "");
        let plain = re!(r#"[\s”"]+$"#).replace(&plain, "");
        re!(r#"\b(?:DECLINED|DEFERRED|RECOMMENDED|CHECKED|DIRTY|WORN|DUE|SOON|LOW|BAD)\b"#, "g")
            .replace_by(&sentence_of(&sides_out(&plain)), |m| m.all().to_lowercase())
            .into_owned()
    });
    let joined = parts
        .filter(|part| !part.is_empty())
        .enumerate()
        .map(|(i, mut part)| {
            if i + 1 < texts.len() && !re!(r#"[.!?]$"#).test(&part) {
                part.push('.')
            }
            part
        })
        .collect::<Vec<_>>()
        .join(" ");
    let text = re!(r#"[\s,;:]+$"#).replace(&joined, "");
    let sign = match currency {
        "USD" | "CAD" | "AUD" => Some('$'),
        "GBP" => Some('£'),
        "EUR" => Some('€'),
        _ => None,
    };
    let priced = if let Some(price) = price
        && price > 0.
        && let Some(sign) = sign
        && !text.contains(sign)
    {
        format!("{}, {sign}{}", re!(r#"\.$"#).replace(&text, ""), printed_price(price))
    } else {
        text.into_owned()
    };
    if len(&priced) > 160 { format!("{} …", re!(r#"\s+\S*$"#).replace(slice(&priced, 0, Some(157)), "")) } else { priced }
}

bridge! {
    "adviceOf" => |given| {
        let p: Paper = given.get(0)?;
        let done: Vec<_> = p.done.jobs.iter().map(String::as_str).collect();
        let others: Vec<_> = p.others.iter().map(String::as_str).collect();
        say(advice_of(&p.lines, &p.told, &done, &others, p.topic.as_ref(), &given.get(1)?))
    },
}

#[cfg(test)]
mod tests {
    use super::printed_price;
    #[test]
    fn rounds_the_printed_amount_to_cents() {
        for (amount, expected) in [
            (1.005, "1.01"),
            (2.675, "2.68"),
            (999.995, "1,000.00"),
            (1000., "1,000.00"),
            (1e21, "1,000,000,000,000,000,000,000.00"),
            (12.499, "12.50"),
            (0.0001, "0.00"),
            (1234567890123456.8, "1,234,567,890,123,456.80"),
        ] {
            assert_eq!(printed_price(amount), expected)
        }
    }
}
