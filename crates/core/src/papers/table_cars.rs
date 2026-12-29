//! What people call the cars in their files: '2012 Honda Civic', 'Civic', 'Dad’s truck', 'Car #2'.
use super::{
    paper::RowOnPaper,
    table_days::{day_of, month_in},
    table_numbers::is_amount,
    table_title::{names_thing, upper},
    table_work::is_work,
    visit_car::car_on,
    visit_lines::lines_of,
};
use crate::{
    js::{
        Num,
        num::number,
        text::{len, slice, trim},
    },
    name::{name_from, read_name},
};
use Rank::*;
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Called {
    pub name: String,
    pub is: Rank,
}
/// A kind such as 'Truck' tells cars apart, but it is no name. A make can also be the dealer, and maybe can be anything: 'Betsy', 'Before the move'
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Rank {
    Car,
    Kind,
    Make,
    Maybe,
}
/// Words in the titles of any list about a car. With others, the year next to them can be that of the car: '2012 Prius'
static PLAIN: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:year|fy|cy|the|my|our|this|cars?|auto|automotive|vehicles?|trucks?|van|family|household|maint\w*|services?|servicing|repairs?|work|upkeep|expenses?|costs?|spending|money|budget|logs?|(?:log ?)?book|records?|history|list|notes?|fuel|gas|gasoline|charging|mileage|miles|entries|stuff|things|jobs?|continued|cont|so far|and|for|of|in|from|all|season|sheet|begins?|starts?|track(?:er|ing)|planner|template|overview|summary|schedule|details|info|legend)\b",
        "gi",
    )
});
static AFTER_NAME: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\s*(?:\s[-–—](?=\s|$)|[|:,(;]|\b(?:maint\w*|service|repairs?|log|records?|history|fuel|gas|charging|mileage|expenses?|costs?|vin|plate|since|bought|purchased|spread ?sheet|notes?|stuff|(?<!town )and|(?![1-5]500\b)\d{4,})\b).*$",
        "i",
    )
});
/// 'Civic & F-150', but not 'Town & Country'
static BOTH: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"(?<!\btown)\s*(?:\band\b|[&+/,;]|\bvs\b)\s*", "i"));
static TRIM: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^(?:(?!(?![1-5]500$)\d{4,}$)[A-Z\d][\w.+-]*|sedan|coupe|wagon|hatch(?:back)?|hybrid|convertible|[af4]wd|4x4|diesel|turbo)$", "")
});
static HAPPENED: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:sold|bought|purchased|traded|total\w*|died|dead|gone|here|now|only|ends?|ended)$", "i"));
/// What stands in front of a car to tell it from the others.
static WHICH: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:the|my|our|your|his|her|their|old|new|other|first|second|third|1st|2nd|3rd|big|small|little|main|spare|daily|work|company|family|farm|project|winter|summer|red|blue|black|white|silver|gr[ae]y|green|gold|tan|brown|beige|maroon|orange|yellow|[\p{L}.-]+['’]s|\p{L}+s['’])$",
        "iu",
    )
});
static KIND: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:car|truck|van|mini[- ]?van|suv|pick[- ]?up(?: truck)?|wagon|sedan|coupe|convertible|hatchback|motor[- ]?(?:cycle|bike|home)|bike|scooter|trailer|camper|rv|beater|commuter)$",
        "i",
    )
});
static NUMBERED: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:car|truck|van|vehicle|unit|auto|bike) ?(?:#|no\.? ?)?(?:\d{1,5}|[a-d])$", "i"));
static OWNED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:his|hers|mine|yours|theirs|\p{L}+['’]s)$", "iu"));
/// Models that are also things in a car or in a shop.
static COMMON: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^(?:spark|pilot|bolt|volt|flex|relay|edge|express|fit|focus|compass|transit|element|charger|leaf|neon|laser|accent|contour)\b", "i")
});
/// What else stands next to a name, but isn't part of it.
static BESIDE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^(?:(?:plate|tag|vin|owner|driver|engine|tires?|purchased?|bought|since|miles|mileage|odometer)\b.*|…\w{4})$", "i")
});
static SHOP: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:auto|motors?|garage|shop|lube|dealer(?:ship)?|center|express)$", "i"));
static LOOKS: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^(?:(?:19|20)\d\d|red|blue|black|white|silver|gr[ae]y|green|gold|tan|brown|beige|maroon|orange|yellow|…\w{4})$", "i")
});

pub fn is_plain(text: &str) -> bool {
    !re!(r"[\p{L}\d]", "u").test(&PLAIN.replace(text, ""))
}
fn is_about(text: &str) -> bool {
    is_work(text) || names_thing(text)
}
/// Sheets that are called 'Fill-ups', 'Tires', '2023' or 'Sheet2' don't say a word about whose they are.
pub fn is_no_name(text: &str) -> bool {
    is_plain(&re!(r"\b(?:sheet|table|page) ?\d+\b|\b(?:19|20)\d\d\b|\bfill\W?ups?\b|\b(?:data|exports?)\b", "gi").replace(text, "")) || is_about(text)
}
pub fn squash(text: &str) -> String {
    re!(r"[^a-z\d]", "g").replace(&text.to_lowercase(), "").into_owned()
}

// The car somewhere in a title
/// 'Toyota of Springfield' and 'Honda Service' work on cars.
pub static SELLER: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:of|auto\w*|motors?|service|dealer\w*|center|sales|parts|store|shop|garage)\b", "i"));
fn is_several(text: &str) -> bool {
    let pieces = BOTH.split(text);
    pieces.len() > 1 && pieces.iter().filter(|p| part_in(p).is_some_and(|c| matches!(c.is, Car | Kind))).take(2).count() > 1
}
/// `undefined` if there are two of them. Nothing that is longer than a line is one.
pub fn car_in(text: &str) -> Option<String> {
    if len(text) > 150 || is_several(text) {
        return None;
    }
    for m in re!(r"(?<![\w'’])\w", "g").all(text) {
        let part = &text[m.start()..];
        if read_name(part).make.is_none() {
            continue;
        }
        let Some((name, rest)) = car_at(part) else { continue };
        // 'Subaru Outback 2016' and '02 Buick LeSabre'
        let behind = re!(r"^\W*((?:19|20)\d\d)\b").exec(&rest).map(|m| m.or(1).to_owned());
        let year = behind.or_else(|| {
            re!(r"(?:^|[^\d/.-])(\d\d) $").exec(&text[..m.start()]).map(|m| {
                let n = number(m.or(1));
                Num(n + if n > 60. { 1900. } else { 2000. }).to_string()
            })
        });
        return Some(
            if let Some(y) = year
                && !re!(r"^\d{4} ").test(&name)
            {
                format!("{y} {name}")
            } else {
                name
            },
        );
    }
    // '2012 Prius repairs': behind a year, a model is a car even without its make.
    car_at(re!(r"(?<![\d/.-])(?:19|20)\d\d +\S.*$").exec(text)?.all()).map(|v| v.0)
}
/// The car that a text begins with, and what stands behind it: 'Honda Civic LX' and 'oil changes'
fn car_at(text: &str) -> Option<(String, String)> {
    let car = read_name(text);
    let model = &car.model;
    let name = if car.make.is_some() { trim(&AFTER_NAME.replace(&re!(r"['’]s\b.*$").replace(model, ""), "")).to_owned() } else { model.clone() };
    if car.make.is_some() && (name.is_empty() || SELLER.test(&name)) {
        return None;
    }
    let known = model_at(&name);
    // Seat and Smart build cars, but 'Seat covers' and 'Smart key' are something else.
    if known.is_none() && (car.make.is_none() || is_about(text) || re!(r"^\p{Ll}", "u").test(&name)) {
        return None;
    }
    let (own, rest) = if let Some((model, rest)) = known {
        let extra = trim_in(&rest);
        let own = if car.make.is_some() { trim(slice(&name, 0, Some(len(&name) as isize - len(&rest) as isize))) } else { &model };
        ([own, extra.as_str()].into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" "), slice(&rest, len(&extra) as isize, None).to_owned())
    } else {
        (name.clone(), String::new())
    };
    let full = [car.year, car.make, Some(own)].into_iter().flatten().filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" ");
    Some((full, trim(&format!("{rest}{}", slice(model, len(&name) as isize, None))).to_owned()))
}
/// The model that a text begins with, and what stands behind it: 'F-150' and 'XLT'
fn model_at(text: &str) -> Option<(String, String)> {
    let lines = lines_of(&[RowOnPaper { text: format!("Vehicle: {text}"), ..Default::default() }.into()]);
    let model = car_on(&lines, None)?.model.clone()?;
    // '500 miles' and '2500' are no cars.
    if !re!("[a-z]", "i").test(&model) {
        return None;
    }
    let key = squash(&model);
    let mut words = text.split(' ');
    let mut so_far = String::new();
    while let Some(word) = words.next() {
        so_far.push_str(word);
        if squash(&so_far) == key {
            return Some((model, words.collect::<Vec<_>>().join(" ")));
        }
    }
    None
}
/// 'EX-L V6', but not 'Oil Changes'
fn trim_in(rest: &str) -> String {
    if is_about(rest) {
        return String::new();
    }
    rest.split(' ').take_while(|word| TRIM.test(word) && !is_plain(word) && !HAPPENED.test(word)).collect::<Vec<_>>().join(" ")
}
/// 'Honda Civic', or only 'Civic'
pub fn is_car_name(text: &str) -> bool {
    read_name(text).make.is_some() || model_at(text).is_some()
}
/// 'F-150' looks like a number with a word next to it.
pub fn is_model(text: &str) -> bool {
    re!("^[a-z]", "i").test(text) && len(text) < 20 && model_at(text).is_some_and(|(_, r)| r.is_empty())
}
/// '2015 Honda Pilot' for '2015 Honda Pilot EX', as every other paper has it.
pub fn without_trim(name: &str) -> String {
    let car = read_name(name);
    name_from(car.year.as_deref(), car.make.as_deref(), Some(&model_at(&car.model).map_or(car.model, |m| m.0)))
}
// A text that is nothing but a name
fn is_make(text: &str) -> bool {
    re!(r"^\p{L}", "u").test(text) && read_name(&format!("{text} x")).make.is_some_and(|m| len(&m) == len(text))
}
/// 'My car' can be any of them.
pub fn is_any_car(name: &str) -> bool {
    re!("^(?:(?:the|my|our) )?car$", "i").test(name)
}
/// The car, if a text is nothing but what somebody could call it.
pub fn called_in(text: &str) -> Option<Called> {
    let whole = re!(r"^(?:#?\d{1,2}[.)]|[-–—•*])\s+").replace(text, "");
    let whole = re!(r"[\s:;.,–—-]+$").replace(&whole, "");
    let is_number = is_amount(&whole) && !is_model(&whole) && !NUMBERED.test(&whole);
    if len(&whole) > 60 || !re!(r"\p{L}", "u").test(&whole) || is_number || day_of(&whole).is_some() || month_in(&whole).is_some() || is_several(&whole) {
        return None;
    }
    let parts: Vec<_> = re!(r"\s+[-–—|/]\s+|\s*[:;|,()]\s*").split(&whole).into_iter().filter(|p| !p.is_empty()).collect();
    let read: Vec<_> = parts.iter().map(|p| if BESIDE.test(p) { None } else { part_in(p) }).collect();
    let (at, best) = read.iter().enumerate().filter_map(|(i, c)| Some((i, c.as_ref()?))).min_by_key(|(_, c)| c.is)?;
    if read.iter().flatten().filter(|c| c.is == Car).count() > 1 {
        return None;
    }
    // 'Civic - oil changes' has the name of the car in it, but 'Maya - Corolla' and 'Civic (blue)' are its name.
    let own: Vec<_> = parts
        .iter()
        .enumerate()
        .filter_map(|(i, &p)| {
            (i == at || (re!(r"\s+").split(p).len() < 3 && !re!(r"\d").test(p) && !is_plain(p) && !is_about(p) && !BESIDE.test(p))).then_some(p)
        })
        .collect();
    Some(if own.len() == 1 {
        best.clone()
    } else {
        Called { name: if own.len() == parts.len() { upper(&whole) } else { upper(&own.join(" - ")) }, is: best.is }
    })
}
/// 'Sam’s Civic LX maintenance'
fn part_in(part: &str) -> Option<Called> {
    let all = re!(r"\s+").split(part);
    let mut words = &all[..];
    let loose = |w: &str| is_plain(w) && !KIND.test(w);
    while words.len() > 1 && loose(words[words.len() - 1]) {
        words = &words[..words.len() - 1]
    }
    let cut = words.len() < all.len();
    while words.len() > 1 && loose(words[0]) && !WHICH.test(words[0]) {
        words = &words[1..]
    }
    let from = words.iter().position(|w| !WHICH.test(w)).unwrap_or(words.len().saturating_sub(1));
    let original = words[from..].join(" ");
    let core = re!(r"^(\D.*) ((?:19|20)\d\d)$").replace(&original, "$2 $1");
    let called = |is, name: &str| {
        let full = words[..from].iter().copied().chain([name]).collect::<Vec<_>>().join(" ");
        Called { name: upper(&re!("^(?:the|my|our) (?!car$)", "i").replace(&full, "")), is }
    };
    if NUMBERED.test(part) {
        return Some(Called { name: upper(part), is: Kind });
    }
    // 'Car maintenance' is what half of all lists are called.
    if KIND.test(&core) {
        let kind = called(Kind, &core);
        return (!(cut && is_any_car(&kind.name))).then_some(kind);
    }
    if OWNED.test(&core) {
        return Some(called(Kind, &core));
    }
    let bare = re!(r"^(?:19|20)\d\d (?=\D)").replace(&core, "");
    if is_make(&bare) {
        return Some(called(if bare == core { Make } else { Kind }, &core));
    }
    let thing = COMMON.test(&bare) && (names_thing(&bare) || !is_plain(&COMMON.replace(&bare, "")));
    if !thing
        && let Some((name, rest)) = car_at(&core)
        && (is_plain(&rest) || is_about(&rest) || BESIDE.test(&rest))
    {
        return Some(called(Car, &name));
    }
    // '02 Buick LeSabre'
    if re!(r"^['’]?\d\d \p{L}", "u").test(&core)
        && let Some(car) = car_in(&core)
    {
        return Some(called(Car, &car));
    }
    let (first, others) = bare.split_once(' ').unwrap_or((&bare, ""));
    if is_make(first) {
        return is_about(others).then(|| called(Make, first));
    }
    (could_name(&bare) && !SHOP.test(part)).then(|| called(Maybe, &original))
}
/// The same for a cell in which people otherwise write what was done. There, a charger is a thing, and nobody is called Betsy unless days follow.
pub fn called_among_words(text: &str, is_above_days: bool) -> Option<Called> {
    let c = called_in(text)?;
    match c.is {
        Maybe | Make => is_above_days && re!(r"^\p{Lu}\S*(?: \p{Lu}\S*)?$", "u").test(text),
        Car => !COMMON.test(text),
        Kind => squash(text).ends_with(&squash(&c.name)),
    }
    .then_some(c)
}
/// What people also write above a group of lines about one and the same car.
const GROUPS: &[&str] = &[
    "misc",
    "miscellaneous",
    "other",
    "others",
    "general",
    "routine",
    "regular",
    "scheduled",
    "unscheduled",
    "planned",
    "unplanned",
    "unexpected",
    "emergency",
    "emergencies",
    "major",
    "minor",
    "big",
    "small",
    "little",
    "large",
    "bigger",
    "smaller",
    "stuff",
    "things",
    "items",
    "under",
    "warranty",
    "out",
    "of",
    "pocket",
    "paid",
    "unpaid",
    "free",
    "by",
    "at",
    "the",
    "for",
    "and",
    "to",
    "on",
    "my",
    "in",
    "or",
    "diy",
    "dealer",
    "dealership",
    "shop",
    "shops",
    "mechanic",
    "home",
    "garage",
    "me",
    "myself",
    "self",
    "exterior",
    "interior",
    "inside",
    "outside",
    "electrical",
    "mechanical",
    "fluids",
    "cosmetic",
    "body",
    "front",
    "rear",
    "safety",
    "preventive",
    "preventative",
    "before",
    "after",
    "new",
    "old",
    "done",
    "completed",
    "finished",
    "current",
    "past",
    "previous",
    "history",
    "fees",
    "taxes",
    "tax",
    "accessories",
    "upgrades",
    "mods",
    "modifications",
    "consumables",
    "supplies",
    "tools",
    "spring",
    "summer",
    "fall",
    "autumn",
    "winter",
    "owner",
    "first",
    "second",
    "prior",
    "everything",
    "else",
    "insurance",
    "registration",
    "total",
    "totals",
];
/// Whether a heading only says what kind of lines stand below it.
pub fn is_group(text: &str) -> bool {
    re!(r"[\p{L}\d]+", "gu").all(&text.to_lowercase()).all(|m| GROUPS.contains(&m.all()) || is_plain(m.all()))
}
/// 'Jiffy Lube', but not 'Oil and lube'
pub fn is_shop(text: &str) -> bool {
    SHOP.test(text) && text.split(' ').all(|w| re!(r"^\p{Lu}", "u").test(w))
}
/// 'Betsy' can be a car, but only the lines below it can tell.
fn could_name(text: &str) -> bool {
    let words = re!(r"\s+").split(text);
    len(text) < 40
        && re!(r"\p{L}{2}", "u").test(text)
        && words.len() < 5
        && !is_group(text)
        && !is_about(text)
        && !is_amount(text)
        && day_of(text).is_none()
        && !words.iter().any(|w| HAPPENED.test(w))
        && !re!(r"[?!]|\p{Sc}", "u").test(text)
}
// Lines and titles around a table
/// `words` is a name without a label, and `other` is what the log knows by itself or doesn't need.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Said {
    Name,
    Words,
    Year,
    Make,
    Model,
    Other,
}
pub type Card = IndexMap<Said, String>;
fn field_of(label: &str) -> Option<Said> {
    let label = re!(r"\s*:$").replace(label, "");
    [(Said::Name,re!(r"^(?:(?:vehicle|car|truck|auto|automobile|van)(?: ?(?:#|no\.? ?)?\d{1,2})?(?: name)?|name of (?:the )?(?:car|vehicle))$", "i")),(Said::Year,re!(r"^(?:(?:model|vehicle) )?year$", "i")),(Said::Make,re!(r"^(?:make|manufacturer)$", "i")),(Said::Model,re!(r"^(?:make (?:and|&|\/) ?)?model$", "i")),(Said::Other,re!(r"^(?:(?:(?:license|licence) )?(?:plate|tag)(?: ?(?:#|no\.?|number))?|license|licence|lic|vin(?: ?(?:#|no\.?|number))?|trim|colou?r|owner|driver)$", "i"))].into_iter().find(|(_,r)|r.test(&label)).map(|v|v.0)
}
/// What a line tells about a car, if it is about nothing else: 'Vehicle:' next to 'Betsy', or 'Civic' next to 'Plate: ABC-1234'.
pub fn card_on(cells: &[String]) -> Option<Card> {
    let all: Vec<_> = cells.iter().map(String::as_str).filter(|c| !c.is_empty()).collect();
    if all.len() > 12 {
        return None;
    }
    let mut card = Card::new();
    let mut words = vec![];
    let mut i = 0;
    while i < all.len() {
        let cell = all[i];
        let m = re!(r"^([^:]{2,22}):\s*(\S.*)$").exec(cell);
        let label = m.as_ref().map_or(cell, |c| c.or(1));
        let own = m.as_ref().map(|c| c.or(2));
        let value = own.or_else(|| all.get(i + 1).copied()).unwrap_or("");
        // 'Truck' next to 'Plate: ABC-1234' is a name itself.
        if let Some(field) = field_of(label)
            && (field != Said::Name || cell != label || !KIND.test(cell) || is_named(cell, value))
        {
            if own.is_none() {
                i += 1
            }
            let fits = match field {
                Said::Name => is_named(cell, value),
                Said::Year => re!(r"^(?:19|20)\d\d$").test(value),
                _ => !value.is_empty() && field_of(value).is_none() && !re!(r"\p{Sc}|\.\d\d$", "u").test(value),
            };
            if !fits {
                return None;
            }
            card.insert(field, value.into());
        } else if LOOKS.test(cell) && i > 0 {
            card.insert(Said::Other, cell.into());
        } else {
            if !card.is_empty() || (is_plain(cell) && called_in(cell).is_none_or(|c| c.is != Kind)) {
                return None;
            }
            words.push(cell)
        }
        i += 1;
    }
    if words.is_empty() {
        return (!card.is_empty()).then_some(card);
    }
    let name = words.join(" ");
    // '2012', 'Honda' and 'Civic' are one name, but 'Civic' next to 'Oil change' is a line about work, and 'Betsy' next to 'Blue' are two cars.
    let whole = words.len() == 1 || called_in(&name).is_some_and(|c| c.is == Car && squash(&c.name) == squash(&name));
    if all.len() > 1 && !card.contains_key(&Said::Name) && whole {
        card.insert(Said::Words, name);
        Some(card)
    } else {
        None
    }
}
/// 'Vehicle' next to 'Betsy'. But 'Car' next to 'Truck' are two of them, and 'Auto' next to 'Insurance' is none.
fn is_named(label: &str, value: &str) -> bool {
    called_in(value).is_some_and(|c| c.is == Car || label.contains(':') || !KIND.test(label))
}
/// The car that such lines are about. `null` if they don't name it, and `undefined` if they are about something else.
pub fn called_by(card: &Card) -> Option<Option<Called>> {
    let get = |key| card.get(&key).map(String::as_str);
    if let Some(model) = get(Said::Model).filter(|s| !s.is_empty()) {
        let full = name_from(get(Said::Year), get(Said::Make), Some(model));
        return is_car_name(&full).then_some(Some(Called { name: full, is: Car }));
    }
    let Some(name) = get(Said::Name).or_else(|| get(Said::Words)).filter(|s| !s.is_empty()) else { return Some(None) };
    let mut called = called_in(name)?;
    // Nobody puts a label or a plate next to a dealer.
    if card.contains_key(&Said::Name) || card.contains_key(&Said::Other) {
        called.is = match called.is {
            Maybe => Car,
            Make => Kind,
            is => is,
        }
    } else if called.is == Maybe {
        return None;
    }
    Some(Some(called))
}
/// What the titles of a table call its car. The last one is the closest.
pub fn called_above(titles: &[String]) -> Option<Called> {
    let labels = titles.iter().filter_map(|t| card_on(std::slice::from_ref(t))).flatten().collect();
    if let Some(c) = called_by(&labels).flatten() {
        return Some(c);
    }
    titles
        .iter()
        .rev()
        .filter_map(|title| {
            let called = called_in(title);
            // 'Kim’s Honda Accord' says more than 'Honda Accord'.
            if let Some(name) = car_in(title)
                && !called.as_ref().is_some_and(|c| c.is == Car && c.name.ends_with(&name))
            {
                Some(Called { name, is: Car })
            } else {
                called
            }
        })
        .min_by_key(|c| c.is)
}
/// Whether two names are those of the same car: 'Civic' and '2012 Honda Civic'
pub fn is_same_car(one: &str, other: &str) -> bool {
    let parts = |name: &str| {
        let c = read_name(name);
        let known = model_at(&c.model);
        (squash(known.as_ref().map_or(&c.model, |k| &k.0)), [c.year, c.make, known.map(|v| v.1)])
    };
    let (a, b) = (parts(one), parts(other));
    a.0 == b.0 && a.1.iter().zip(&b.1).all(|(x, y)| x.as_deref().zip(y.as_deref()).is_none_or(|(x, y)| x.is_empty() || y.is_empty() || squash(x) == squash(y)))
}
bridge! {
    "isPlain" => |given| say(is_plain(&given.get::<String>(0)?)),
    "isNoName" => |given| say(is_no_name(&given.get::<String>(0)?)),
    "squash" => |given| say(squash(&given.get::<String>(0)?)),
    "carIn" => |given| or_undefined(car_in(&given.get::<String>(0)?)),
    "isCarName" => |given| say(is_car_name(&given.get::<String>(0)?)),
    "isModel" => |given| say(is_model(&given.get::<String>(0)?)),
    "withoutTrim" => |given| say(without_trim(&given.get::<String>(0)?)),
    "isAnyCar" => |given| say(is_any_car(&given.get::<String>(0)?)),
    "calledIn" => |given| or_undefined(called_in(&given.get::<String>(0)?)),
    "calledAmongWords" => |given| or_undefined(called_among_words(&given.get::<String>(0)?, given.get(1)?)),
    "isGroup" => |given| say(is_group(&given.get::<String>(0)?)),
    "isShop" => |given| say(is_shop(&given.get::<String>(0)?)),
    "calledAbove" => |given| or_undefined(called_above(&given.get::<Vec<String>>(0)?)),
    "isSameCar" => |given| say(is_same_car(&given.get::<String>(0)?, &given.get::<String>(1)?)),

    "SELLER" => |given| say(serde_json::json!({"$regex":[r"^(?:of|auto\w*|motors?|service|dealer\w*|center|sales|parts|store|shop|garage)\b","i"]})),
    "cardOn" => |given| match card_on(&given.get::<Vec<String>>(0)?) { Some(card) => say_map(card), None => or_undefined(None::<()>) },
    "calledBy" => |given| or_undefined(called_by(&given.all(0)?.into_iter().collect())),
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn label_distinguishes_a_name_from_a_remark() {
        let mut card = Card::from([(Said::Year, "2020".to_owned())]);
        assert_eq!(called_by(&card), Some(None));
        card.insert(Said::Words, "Betsy".into());
        assert_eq!(called_by(&card), None);
        card.insert(Said::Name, "Betsy".into());
        assert_eq!(called_by(&card), Some(Some(Called { name: "Betsy".into(), is: Car })));
    }
}
