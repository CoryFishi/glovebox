//! Whether a file is about a car at all, and what it says outside of its tables.
use super::{
    job_words::jobs_in,
    table_blocks::{Blocks, Line, STAMP},
    table_cars::{Rank, Said, called_by, called_in, car_in, card_on},
    table_columns::{Sheet, content_of, is_counter},
    table_days::day_of,
    table_facts::app_of,
    table_heads::{Field, Field::*},
    table_items::TO_DO,
    table_line::{said_in, whole_of},
    table_work::{is_trouble, is_work},
};
use crate::js::text::len;
use serde::Serialize;
use std::collections::HashSet;
/// Whether a file is about a car at all, and what it says outside of its tables.
static CAR_WORDS: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:car|truck|suv|van|vehicle|parking|insurance|tolls?|oil change|tires?|brakes?|engine|transmission|coolant|antifreeze|spark plugs?|wipers?|alignment|rotat(?:e|ed|ion)|odometer|mileage|mpg|dealer(?:ship)?|mechanic|serpentine|alternator|radiator|muffler|exhaust|struts?|shocks?|windshield|headlights?|tail ?lights?|rotors?|calipers?|smog|emissions?|gas(?:oline)?|fuel|car wash|registration|check engine)\b",
        "i",
    )
});
/// Things with an engine that have hours instead of miles, and those at home.
static NO_CAR: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:mowers?|lawn|chain ?saws?|snow ?blowers?|generators?|boats?|outboard|tractors?|furnace|hvac|water heater|dishwasher|gutters?|aircraft|airplane)\b",
        "i",
    )
});
/// The meters at home count as an odometer does, and what they have counted is paid by the gallon as well.
static METERED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:service address|read date|billing (?:period|days?)|days billed|kwh us(?:ed|age)|therms?|[ch]cf|(?:water|electric|utility) (?:bill|meter|usage|account)|gas (?:bill|meter)|utilities|power & light)\b",
        "i",
    )
});
/// A license can be one for fishing, but hardly in the same list as an oil change.
static DUES: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:(?:new|car|license|licence) )?(?:plates?|tags?|tabs|sticker|licen[sc]e|title|dmv)(?: (?:fees?|renewal|renewed|sticker|tags?|tabs|plates?))?$",
        "i",
    )
});
/// The log knows these by itself, or they follow from the other lines.
static KNOWN: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^\W*(?:(?:model )?year|make|model|vehicles?|car|vin|(?:license |licence )?(?:plate|tag)|license|licence|owner|name|driver|units?|currency|date|today|page|sheet|version|current|starting|ending|total|grand|average|avg|sum|mpg|miles|mileage|odometer|period|from|to|start|end|report|instructions?|legend|key|how to|enter|copyright|©|https?)\b",
        "i",
    )
});

/// People also have these done to their houses.
const AT_HOME: &[&str] =
    &["registration", "inspection", "insurance", "battery", "bulb", "air-conditioning", "air-filter", "software", "key-battery", "look-over", "hinges"];
const WHEN: &[Field] = &[Day, Date, Month, Year, Until, Due, Every, Status];
pub fn is_about_cars(blocks: &Blocks, sheets: &[Sheet]) -> bool {
    if app_of(blocks).is_some() {
        return true;
    }
    let columns: Vec<_> = sheets
        .iter()
        .flat_map(|s| s.heads.iter().enumerate().map(move |(i, h)| (h.words.as_str(), s.fields.get(i).copied().unwrap_or(Nothing), s, i)))
        .collect();
    let titles: Vec<_> = blocks.loose.iter().flat_map(|l| &l.cells).chain(sheets.iter().flat_map(|s| &s.titles)).map(String::as_str).collect();
    let mut stands = columns.iter().copied().filter(|c| c.1 == Odometer);
    if stands.clone().any(|(w, _, s, i)| {
        re!(r"\b(?:odo\w*|mil\w*age|speedo\w*)\b").test(w) || s.lines.iter().any(|l| re!(r"^[\d,. ]+k? ?(?:mi|miles|km)$", "i").test(l.cell(i)))
    }) {
        return true;
    }
    if titles.iter().copied().chain(columns.iter().map(|c| c.0)).any(|s| METERED.test(s)) {
        return false;
    }
    // How long and how far somebody ran, or drove to learn it.
    let has = |fields: &[Field]| columns.iter().any(|c| fields.contains(&c.1));
    if has(&[Trip]) && columns.iter().any(|c| re!("^(?:minutes?|mins?|duration|time|hours?|hrs?)$").test(c.0)) && !has(&[Odometer, Start, Volume, Cost, Share])
    {
        return false;
    }
    // 'Miles' can be those of a flight, but hardly if they add up like on an odometer.
    let counted = stands.any(|(words, _, s, i)| {
        let trip = s.at(Trip).and_then(|j| s.heads.get(j)).map_or("", |h| h.words.as_str());
        let content = content_of(&s.lines, i, false);
        re!(r"\b(?:miles?|mi|kms?|kilomet\w+|reading)\b").test(&format!("{words} {trip}")) && content.middle >= 3000. && is_counter(&content)
    });
    if counted || columns.iter().any(|c| c.1 != Nothing && re!(r"\bmpg\b|100 ?km|per gal|octane").test(c.0)) {
        return true;
    }
    if columns.iter().any(|c| re!("^(?:balance|debit|credit|withdrawals?|deposits?|account(?: #)?)$").test(c.0)) {
        return false;
    }
    if columns.iter().any(|c| c.1 == Volume && !re!("qty|quantity|volume").test(c.0)) {
        return true;
    }
    if !has(WHEN) && !titles.iter().any(|t| TO_DO.test(t)) {
        return false;
    }
    let lines: Vec<_> =
        sheets.iter().flat_map(|s| s.lines.iter().take(200)).map(|l| (l, l.cells.join(" "))).filter(|(_, s)| re!("[a-z]{3}", "i").test(s)).collect();
    if titles.iter().copied().chain(lines.iter().map(|(_, s)| s.as_str())).any(|s| NO_CAR.test(s)) {
        return false;
    }
    let (mut about, mut dues) = (0, 0);
    for (l, s) in &lines {
        if CAR_WORDS.test(s) || jobs_in(s).iter().any(|j| !AT_HOME.contains(&j.as_str())) {
            about += 1
        } else if l.cells.iter().any(|c| DUES.test(c)) {
            dues += 1
        }
    }
    about > 0 && (about + dues) as f64 >= lines.len() as f64 * if titles.iter().any(|t| names_car(t)) { 0.2 } else { 0.4 }
}
fn names_car(text: &str) -> bool {
    car_in(text).is_some() || called_in(text).is_some_and(|c| c.is == Rank::Car)
}
#[derive(Serialize)]
pub struct Data {
    pub at: usize,
    pub text: String,
}
#[derive(Serialize, Default)]
pub struct Beside {
    /// Lines that tell of a day: 'Bought 5/3/2019 with 42,000 miles'
    pub stories: Vec<Line>,
    /// What the owner has written down about the car itself: 'Tire size: 235/60R17'
    pub data: Option<Data>,
    pub left: Vec<usize>,
}
/// What the lines above the tables say. Titles, the name of the car and sums are no entries, and nobody misses them.
pub fn beside_in(loose: &[Line], shops: &[String]) -> Beside {
    // 'Purchase date' and 'Purchase mileage' often stand below each other, but they are about the same day.
    let (bought, others): (Vec<_>, Vec<_>) =
        loose.iter().partition(|l| l.cells.iter().find(|c| !c.is_empty()).is_some_and(|c| re!(r"^\W*(?:purchase|bought|acquired)", "i").test(c)));
    let together = bought.first().map(|l| l.with_cells(vec![bought.iter().map(|l| whole_of(&l.cells)).collect::<Vec<_>>().join(", ")]));
    let stories: Vec<_> = together.iter().chain(others).filter(|l| is_story(l, shops)).cloned().collect();
    let mut told: HashSet<_> = stories.iter().map(|l| l.at).collect();
    if together.as_ref().zip(stories.first()).is_some_and(|(a, b)| a.is(b)) {
        told.extend(bought.iter().map(|l| l.at))
    }
    // 'Civic' next to 'Plate: ABC-1234' is the name of the car.
    let card = |l: &Line| card_on(&l.cells).is_some_and(|c| c.contains_key(&Said::Words) && called_by(&c).is_some());
    let rest: Vec<_> = loose.iter().filter(|l| !told.contains(&l.at) && !card(l)).collect();
    let data: Vec<_> = rest
        .iter()
        .filter_map(|l| {
            let text = pairs_in(l).join("\n");
            (!text.is_empty()).then_some(Data { at: l.at, text })
        })
        .collect();
    // Whatever stands first is what the list is called.
    let title = |l: &Line| loose.first().is_some_and(|f| l.is(f)) && l.cells.iter().filter(|c| !c.is_empty()).count() == 1 && len(&whole_of(&l.cells)) < 60;
    let left = rest.iter().filter(|l| !data.iter().any(|d| d.at == l.at) && !title(l) && !is_known(l)).map(|l| l.at).collect();
    let data = data.first().map(|d| Data { at: d.at, text: data.iter().map(|d| d.text.as_str()).collect::<Vec<_>>().join("\n") });
    Beside { stories, data, left }
}
fn is_story(line: &Line, shops: &[String]) -> bool {
    let text = whole_of(&line.cells);
    let said = said_in(&text, shops, false);
    if day_of(&said.day).and_then(|d| d.year).is_none() || re!(r"\b(?:period|report|exported|printed)\b", "i").test(&text) {
        return false;
    }
    !said.odometer.is_empty() || re!(r"\b(?:bought|purchased?|acquired|sold|delivered)\b", "i").test(&text) || (is_work(&text) && !is_known(line))
}
/// 'Engine: 3.4 V6', or 'Engine' next to '3.4 V6'.
fn pairs_in(line: &Line) -> Vec<String> {
    let all: Vec<_> = line.cells.iter().filter(|s| !s.is_empty()).collect();
    let mut pairs = vec![];
    let mut i = 0;
    while i < all.len() {
        let c = all[i];
        let whole = re!(r"^[a-z][^:]{1,30}: *\S", "i").test(c);
        let label = re!(r"^[a-z][^:\d]{1,30}:?$", "i").test(c) && i + 1 < all.len() && (c.ends_with(':') || all.len().is_multiple_of(2));
        if !whole && !label {
            return vec![];
        }
        let pair = if whole {
            c.clone()
        } else {
            i += 1;
            format!("{}: {}", re!(" *:$").replace(c, ""), all[i])
        };
        if !KNOWN.test(&pair) {
            pairs.push(pair)
        }
        i += 1
    }
    pairs
}
fn is_known(l: &Line) -> bool {
    let t = whole_of(&l.cells);
    let title = !re!(r"\d").test(&t) && t.split(' ').count() < 6 && !is_work(&t) && !is_trouble(&t);
    title
        || KNOWN.test(&t)
        || STAMP.test(&t)
        || (names_car(&t) && len(&t) < 60)
        || re!(r"\b(?:log|records?|history|maintenance|tracker|expenses|spread ?sheet|list|costs|template|notes)\b", "i").test(&t)
        || !re!("[a-z]{3}", "i").test(&t)
}
bridge! {
    "isAboutCars" => |given| say(is_about_cars(&given.get(0)?, &given.get::<Vec<Sheet>>(1)?)),
    "besideIn" => |given| say(beside_in(&given.get::<Vec<Line>>(0)?, &given.get::<Vec<String>>(1)?)),
}
