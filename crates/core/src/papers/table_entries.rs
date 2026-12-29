//! Makes the entry that fits out of each line of a table. What has no field of its own goes into its text.
use super::{
    paper::Listed,
    table_cells::{Place, Reader, Work, cost_of, is_on, is_price, labelled, reader_of, reading_of, stand_of, text_of, written_day},
    table_columns::Sheet,
    table_days::Told as On,
    table_heads::{ColumnHead, Field::*, Head},
    table_items::{Item, TO_DO, cell_of},
    table_numbers::{Distance, Volume as Unit, amount_of, currency_in, distance_in, is_amount, money_of, volume_in},
    table_title::{names_thing, upper},
    table_work::{Told, is_bare_deed, is_trouble, is_wish, is_work},
};
use crate::{
    format::{Units, format_money, to_km, to_liters},
    js::{
        num::round,
        text::{len, slice, trim},
    },
    name::{name_from, read_name},
    records::{self, DoneBy, Entry as Record, Money},
};
use indexmap::IndexSet;
use std::collections::HashSet;
/// Without a line, because whoever asks knows it.
pub type Entry = Listed;
fn entry(filled: impl Into<Record>, unsure: &[String]) -> Entry {
    let mut e = Entry::new(filled, None);
    e.unsure = Some(unsure.to_vec());
    e
}
/// `null` if nobody could say what the line is about.
pub fn entries_of(item: &Item, on: Option<&On>, place: &Place) -> Option<Vec<Entry>> {
    let cells = reader_of(item, place.sheet, place.facts.from.as_deref());
    let car = car_of(&cells, place).filter(|s| !s.is_empty());
    let unsure = if on.is_some_and(|d| !d.is_sure) { vec!["on".into()] } else { vec![] };
    let work = Work { item, cells, on: on.map(|d| d.on.as_str()), unsure, place };
    Some(
        sorted_out(&work)?
            .into_iter()
            .flat_map(in_pieces)
            .map(|mut e| {
                e.car = car.clone();
                e.unsure = e.unsure.take().filter(|u| !u.is_empty()).map(unique);
                e
            })
            .collect(),
    )
}
fn unique(words: impl IntoIterator<Item = String>) -> Vec<String> {
    words.into_iter().collect::<IndexSet<_>>().into_iter().collect()
}

/// The log takes so many characters. The rest of a long story goes into notes of the same day.
pub fn in_pieces(mut e: Entry) -> Vec<Entry> {
    let mut entries = vec![];
    loop {
        let most = if matches!(e.filled, Record::Fuel(_) | Record::Todo(_)) { 500 } else { 2000 };
        let Some(text) = e.filled.text().filter(|t| len(t) > most) else { break };
        let start = slice(text, 0, Some((most + 1) as isize));
        let cut = start.rfind(['\n', ' ']).map(|i| len(&start[..i])).filter(|&i| i > most / 2).unwrap_or(most) as isize;
        let mut rest = Entry::new(
            records::Note {
                on: e.filled.on().filter(|s| !s.is_empty()).map(str::to_owned),
                text: trim(slice(text, cut, None)).to_string(),
                ..Default::default()
            },
            None,
        );
        if e.unsure.as_ref().is_some_and(|v| v.iter().any(|s| s == "on")) {
            rest.unsure = Some(vec!["on".into()])
        }
        let kept = trim(slice(text, 0, Some(cut))).to_owned();
        e.filled = match &e.filled {
            Record::Fuel(v) => Record::Fuel(v.with(|v| v.text = Some(kept))),
            Record::Work(v) => Record::Work(v.with(|v| v.text = Some(kept))),
            Record::Noticed(v) => Record::Noticed(v.with(|v| v.text = Some(kept))),
            Record::Note(v) => Record::Note(v.with(|v| v.text = kept)),
            Record::Todo(v) => Record::Todo(v.with(|v| v.text = kept)),
            _ => break,
        };
        entries.push(e);
        e = rest;
    }
    entries.push(e);
    entries
}
/// The full name of the car a line is about, if the file has it somewhere.
fn car_of(cells: &Reader, p: &Place) -> Option<String> {
    let [name, year, make, model] = [Car, CarYear, Make, Model].map(|f| cells.is(f));
    if !model.is_empty() && (!make.is_empty() || read_name(model).make.is_some()) {
        return Some(name_from((!year.is_empty()).then_some(year), Some(make), Some(model)));
    }
    let called = if name.is_empty() { p.car? } else { name };
    Some(p.facts.cars.get(called).cloned().unwrap_or_else(|| called.into()))
}
fn sorted_out(w: &Work) -> Option<Vec<Entry>> {
    let (cells, p) = (&w.cells, w.place);
    let mut seen = HashSet::new();
    let words: Vec<_> =
        cells.take(What).into_iter().chain(cells.take(Kind)).map(|v| v.1).filter(|s| !re!(r"^-?\d+$").test(s) && seen.insert(s.to_lowercase())).collect();
    if is_still_to_do(w) || (w.on.is_none() && !words.is_empty() && (cells.has(Due) || is_next_time(w))) {
        return todo_of(w, &words);
    }
    if let Some(bought) = volume_of(w) {
        return fuel_of(w, &words, bought);
    }
    let all = words.join(", ");
    let other = is_income(w)
        || cells.has(Start)
        || is_refund(w)
        || is_owned(p.sheet)
        || words.iter().any(|s| FILLED_UP.test(s))
        || re!("^valuations?$", "i").test(last_title(p.sheet))
        || ((NO_WORK.test(words.last().copied().unwrap_or("")) || (HAPPENED.test(&all) && !MENDED.test(&all))) && (p.told)(&all).jobs.is_empty());
    if other || (SPENT.test(&all) && (p.told)(&all).jobs.is_empty()) {
        return note_of(w, &words);
    }
    work_of(w, &words)
}
fn last_title(s: &Sheet) -> &str {
    s.titles.last().map_or("", String::as_str)
}
fn is_income(w: &Work) -> bool {
    is_on(w.cells.is(Income)) || re!("^income$", "i").test(last_title(w.place.sheet))
}
fn is_refund(w: &Work) -> bool {
    let c = w.cells.is(Cost);
    is_amount(c) && amount_of(c, w.place.comma).is_some_and(|a| a.value * if w.place.sheet.is_minus == Some(true) { -1. } else { 1. } < 0.)
}
/// Lists of parts on the shelf. Nobody knows if they are in the car by now.
fn is_owned(s: &Sheet) -> bool {
    re!(r"\b(?:parts?|supplies|supply|spares?)\b.*\b(?:bought|purchase[sd]?|order(?:s|ed)?|inventory|stock|shelf|on hand)\b|^(?:supplies|spare parts|shopping list|equipment)$","i").test(last_title(s))
||s.heads.iter().any(|h|re!("^(?:part (?:supplier|quantity)|is equipped)$").test(&h.words))
||(!s.has(Odometer)&&[re!("^(?:parts?|items?|products?)(?: (?:name|description))?$"),re!("^(?:qty|quantity)$"),re!("^(?:part|order|item|sku) (?:#|no)$")].iter().all(|r|s.heads.iter().any(|h|r.test(&h.words))))
}
static NOT_YET: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:to[- ]?do|planned|plan|open|pending|scheduled|upcoming|backlog|not (?:started|done|yet)|in ?progress|testing|no|n|false|due|overdue|waiting|ordered|☐)$",
        "i",
    )
});
fn is_still_to_do(w: &Work) -> bool {
    is_on(w.cells.is(Template))
        || NOT_YET.test(w.cells.is(Status))
        || w.on.is_some_and(|s| s > w.place.about.today.as_str())
        || TO_DO.test(w.item.under.as_deref().unwrap_or(""))
        || TO_DO.test(last_title(w.place.sheet))
}
/// Round miles without a day, above all that the car had when somebody worked on it, are a plan.
fn is_next_time(w: &Work) -> bool {
    let s = w.place.sheet;
    let miles = |c: &str| reading_of(c, w.place.comma).map_or(0., |a| a.value);
    let planned = miles(w.cells.is(Odometer));
    let mut dated = s.lines.iter().filter(|l| !cell_of(s, &l.cells, Day).is_empty()).peekable();
    planned > 0.
        && planned % 500. == 0.
        && !w.cells.has(Cost)
        && !w.cells.has(Shop)
        && !w.cells.has(By)
        && dated.peek().is_some()
        && dated.all(|l| miles(cell_of(s, &l.cells, Odometer)) < planned)
}
/// Money that went to the car without anybody working on it.
static SPENT: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:car |loan |lease |monthly |auto )?payments?$|\b(?:parking(?! (?:br(?:ake|eak)|gear|pawl|cable|lever|lock|sensor|camera|light|lamp|aid|assist))|tolls?|e-?z ?pass|fas ?trak|tickets?|fines?|citation|loan|lease|car (?:payment|note)|monthly payment|financ\w+|down ?payment|purchased? (?:price|the|this)|(?:vehicle|car|truck) purchase|bought (?:it|the car|car|this|her|him|used|(?:brand )?new(?=\W*$| (?:from|at|in|for|with)\b)|the truck|truck)|sold|(?:for )?sale|trade[- ]?in|depreciation|ferry|rental|membership|gas card|(?:in|dealer) inventory|(?:listed|offered) (?:as|for)|(?:first|new|second|third|\d(?:st|nd|rd|th)) owner|owner(?:ship)? (?:reported|change\w*|transfer\w*)|purchase reported|manufactured|shipped to|repossess\w*|exported|imported)\b",
        "i",
    )
});
/// 'Airbags did not deploy' is no work, but 'Repaired after the accident' is.
static HAPPENED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:accident|collision|collided|rear[- ]ended|hit (?:by|a|an|my|the)|theft|stolen|vandali[sz]\w*|broken into|total(?:ed| loss)|salvage|hail|flood\w*)\b",
        "i",
    )
});
static MENDED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"\b(?:repair(?:ed|s)?|replaced?|fixed|installed|painted|repainted|body ?work|rebuilt|straightened)\b", "i")
});
/// Lines of an app's log in which nobody worked on the car.
static NO_WORK: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:notes?|memo|comments?|journal|diary|event|odometer(?: (?:reading|check|update|entry))?|(?:odometer |mileage )?reading(?: (?:reported|recorded|from \S+))?|mileage(?: (?:check|update|entry|log|reported|recorded))?|odo)$",
        "i",
    )
});
/// 'Rotated the tires myself', but not 'Died in the driveway'
static BY_MYSELF: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?!.*\b(?:not|\w+n['’]t|instead|rather)\b).*(?:\b(?:my ?self|diy|d\.i\.y)\b|\b(?:did|done|chang\w+|replaced|swapped|installed|rotated)\b[^.]{0,30}\bin (?:my|the) (?:drive ?way|garage)\b)",
        "i",
    )
});
/// 'Gas for the road trip', and 'Home charging'
static FILLED_UP: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:(?:(?:regular |unleaded )?(?:gas(?:oline)?|fuel|petrol)(?: (?:record|purchase|fill[- ]?up|up))?|fill(?:ed)?[- ]?up|fill|refuel(?:ing|led|ling)?|got gas|full tank)|(?:(?:home|public|fast|dc|level \d|overnight|ev|super) ?)*charg(?:e|ed|ing)(?: session)?)(?: (?:for|at|in|on|from|near)\b.*)?$",
        "i",
    )
});

// Fill-ups
/// 'Airbags did not deploy' is no work, but 'Repaired after the accident' is. */
/// const HAPPENED = /\b(?:accident|collision|collided|rear[- ]ended|hit (?:by|a|an|my|the)|theft|stolen|vandali[sz]\w*|broken into|total(?:ed| loss)|salvage|hail|flood\w*)\b/i;
/// const MENDED = /\b(?:repair(?:ed|s)?|replaced?|fixed|installed|painted|repainted|body ?work|rebuilt|straightened)\b/i;
///
/// /* Fill-ups
static FULL: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^(?:1|x+|y|yes|true|full|f|✓|✔|☑|100 ?%|filled(?: up)?|full tank|ja|s[ií]|sim|tak|oui|top(?:ped)?(?: off)?)$", "i")
});
static NOT_FULL: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:0|n|no|false|partial|part|p|not full|half|¼|½|¾|\d\/\d|nein|não|nao|nie|non|partial fill)$", "i"));
static NOTED_PARTIAL: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:partial(?:ly)?|not (?:quite )?(?:a )?full|(?:did|could)(?: not| ?n['’]?t) (?:quite )?(?:fill|top)|not all the way|half (?:a )?tank|(?:only|just) (?:put in |added |got )?(?:\$|\d|half|a (?:few|splash|couple))|not filled)\b",
        "i",
    )
});
fn is_full(w: &Work, words: &str) -> bool {
    let (c, s) = (&w.cells, w.place.sheet);
    if w.place.facts.from.as_deref() == Some("Spritmonitor") {
        return c.is(Kind) != "2";
    }
    if c.has(Partial) {
        return !(is_on(c.is(Partial)) || re!("^part", "i").test(c.is(Partial)));
    }
    let mark = c.is(Full);
    if NOT_FULL.test(mark) {
        return false;
    }
    if FULL.test(mark) {
        return !NOTED_PARTIAL.test(words);
    }
    // Where the full ones have a mark, a line without one wasn't.
    if mark.is_empty()
        && let Some(i) = s.at(Full)
        && !s.lines.iter().any(|l| NOT_FULL.test(l.cell(i)))
    {
        return false;
    }
    !NOTED_PARTIAL.test(&format!("{words} {mark}"))
}
/// Words that only say that somebody bought gas.
static ONLY_GAS: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:(?:regular |unleaded )?(?:gas(?:oline)?|fuel|petrol)(?: (?:record|purchase|fill[- ]?up|up))?|fill(?:ed)?[- ]?up|fill|refuel(?:ing|led|ling)?|got gas|full tank)$",
        "i",
    )
});
struct VolumeRead {
    value: f64,
    /// What stands next to it.
    words: String,
    /// Nobody has written it down, but it follows from what a gallon cost.
    made: bool,
}
/// How much went into the tank. `null` if a line isn't about that.
fn volume_of(w: &Work) -> Option<VolumeRead> {
    let [cell, price, cost] = [Volume, Price, Cost].map(|f| {
        let s = w.cells.is(f);
        if is_amount(s) { amount_of(s, w.place.comma) } else { None }
    });
    if let Some(a) = cell.filter(|a| a.value > 0.) {
        return Some(VolumeRead { value: a.value, words: a.words, made: false });
    }
    let gas = w.cells.head_of(Price).is_some_and(|h| re!(r"\b(?:gas|fuel|ppg|pump|gallon|gal|lit(?:er|re))\b").test(&h.words));
    let (price, cost) = (price?.value, cost?.value);
    (gas && price > 0. && cost > price).then(|| VolumeRead { value: round(cost / price * 1000.) / 1000., words: String::new(), made: true })
}
fn fuel_of(w: &Work, words: &[&str], amount: VolumeRead) -> Option<Vec<Entry>> {
    let (c, p) = (&w.cells, w.place);
    let unit = volume_in(&amount.words).or_else(|| volume_in(c.is(VolumeUnit))).or_else(|| c.head_of(Volume)?.volume).unwrap_or(p.facts.volume);
    let on = w.on?;
    if unit == Unit::Kwh {
        return note_of(w, words);
    }
    let liters = if unit == Unit::UkGal {
        round(amount.value * 4546.09) / 1000.
    } else {
        to_liters(amount.value, if unit == Unit::Gal { Units::Us } else { Units::Metric })
    };
    let stand = stand_of(w, Odometer);
    let paid = cost_of(w);
    let each = c.is(Price);
    let usual = &p.about.currency;
    let price = money_of(each, usual, p.comma).and_then(|_| amount_of(each, p.comma)).map(|a| a.value).filter(|&v| v != 0.);
    let product = price.map(|v| Money {
        amount: round(v * amount.value * 100.) / 100.,
        currency: currency_in(each, usual).unwrap_or_else(|| usual.clone()),
        ..Default::default()
    });
    // One of the numbers is a slip of the pen, and nobody knows which.
    let off = paid.cost.as_ref().zip(product.as_ref()).is_some_and(|(a, b)| (a.amount - b.amount).abs() > 0.25 * a.amount.max(b.amount));
    let cost = paid.cost.or(product);
    let notes: Vec<_> = c.take(Notes).into_iter().map(|v| v.1).collect();
    let places: IndexSet<_> = [Station, Shop, Grade].into_iter().map(|f| c.is(f)).filter(|s| !s.is_empty() && !re!("^(?:0|other)$", "i").test(s)).collect();
    // With the odometer, the miles since the last fill-up follow by themselves.
    let trip = c.said(&[Start, Trip]);
    let all: Vec<_> = words.iter().chain(&notes).copied().collect();
    let full = is_full(w, &all.join(" "));
    let mark = c.is(Full);
    let mut pieces = vec![places.into_iter().collect::<Vec<_>>().join(", ")];
    pieces.extend(words.iter().filter(|s| !ONLY_GAS.test(s)).chain(notes.iter()).map(|s| s.to_string()));
    if !FULL.test(mark) && !NOT_FULL.test(mark) {
        pieces.push(mark.into())
    }
    if is_on(c.is(Missed)) {
        pieces.push("A fill-up before this one is missing.".into())
    }
    pieces.extend(stand.said);
    if stand.km.is_none() {
        pieces.extend(trip)
    }
    pieces.extend(paid.said.into_iter().flatten());
    let text = text_of(w, pieces);
    let beside: Vec<_> = all.into_iter().map(|one| (one, done_beside(one, p))).filter(|v| !v.1.is_empty()).collect();
    let mut unsure = w.unsure.clone();
    if off {
        unsure.extend(["liters".into(), "cost".into()])
    } else if amount.made {
        unsure.push("liters".into())
    }
    let mut out = vec![entry(records::Fuel { on: on.into(), odometer: stand.km, liters, full, cost, text, ..Default::default() }, &unsure)];
    if !beside.is_empty() {
        let text = Some(beside.iter().map(|v| v.0).collect::<Vec<_>>().join("\n"));
        let jobs = unique(beside.into_iter().flat_map(|v| v.1));
        out.push(entry(records::Work { on: on.into(), odometer: stand.km, jobs, text, ..Default::default() }, &w.unsure))
    }
    Some(out)
}
static EARLIER: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:last|ago|before|since|after|until|when|previous(?:ly)?|already|yesterday|next|time to|due|at \d|in (?:19|20)\d\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b)",
        "i",
    )
});
/// Work that a remark about something else mentions: 'Also rotated the tires'.
fn done_beside(words: &str, p: &Place) -> Vec<String> {
    if re!(r"\b(?:changed|replaced|rotated|installed|flushed|serviced|fixed|did|done|swapped|added|topped|refilled|new|put (?:in|on)|got)\b", "i").test(words)
        && !EARLIER.test(words)
        && !is_wish(words)
    {
        (p.told)(words).jobs
    } else {
        vec![]
    }
}
// Work
/// Kinds that say no more than the entry does by itself.
static PLAIN_KIND: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:(?:routine|scheduled|unscheduled|regular|general|preventive|preventative|normal|car|vehicle|auto) )?(?:services?|maintenance|maint\.?|repairs?|upgrades?|work|expenses?|costs?|other|misc\.?|(?:service |repair |upgrade )?record|general|routine|scheduled|preventive)$",
        "i",
    )
});
static UNTOLD: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:other|misc\.?|miscellaneous|(?:car )?(?:expenses?|costs?))$", "i"));
fn is_plain_kind(kind: &str) -> bool {
    PLAIN_KIND.test(&re!("([a-z])([A-Z])", "g").replace(kind, "$1 $2")) || NO_WORK.test(kind)
}
fn work_of(w: &Work, words: &[&str]) -> Option<Vec<Entry>> {
    let (cells, p) = (&w.cells, w.place);
    let notes: Vec<_> = cells.take(Notes).into_iter().map(|v| v.1).collect();
    let marked: Vec<_> = cells.take(Job).into_iter().filter(|v| !NOT_FULL.test(v.1)).collect();
    let used = cells.take(Parts);
    let stand = stand_of(w, Odometer);
    let bare = words.is_empty() && marked.is_empty() && used.is_empty() && notes.is_empty() && ![Cost, Shop, By, Share].iter().any(|&f| cells.has(f));
    if bare {
        stand.km?;
        w.on?;
        return note_of(w, words);
    }
    let what = cells.is(What);
    let all = words.iter().chain(&notes).copied().collect::<Vec<_>>().join(". ");
    let told = what_was_done(
        Words {
            what,
            kinds: if what.is_empty() { words } else { words.get(1..).unwrap_or_default() },
            marked: marked
                .iter()
                .map(|(h, c)| if re!(r"^\p{L}{3,}", "u").test(c) && !FULL.test(c) { format!("{c} {}", h.text) } else { h.text.clone() })
                .collect(),
            used: used.iter().filter(|(h, _)| h.means.is_empty()).map(|(h, _)| h.text.as_str()).collect(),
            notes: &notes,
            above: w.item.under.iter().chain(&p.sheet.titles).map(String::as_str).collect(),
        },
        p,
    );
    let jobs = told.jobs;
    let about = if what.is_empty() { &all } else { what };
    if jobs.is_empty() && is_wish(about) {
        return if w.on.is_none() { todo_of(w, words) } else { note_of(w, words) };
    }
    if jobs.is_empty() && is_trouble(about) && !cells.has(Cost) {
        return if w.on.is_none() { note_of(w, words) } else { noticed_of(w, words) };
    }
    let who = who_of(w);
    let own = who.done_by.is_none() && BY_MYSELF.test(&all);
    let done = !jobs.is_empty()
        || !marked.is_empty()
        || is_work(&all)
        || who.done_by.is_some()
        || !used.is_empty()
        || (cells.has(Cost) && !what.is_empty() && !UNTOLD.test(what));
    // A visit without a word about what was done is no work that the log could name.
    let untold = jobs.is_empty() && told.title.is_none();
    if !done || (untold && used.is_empty()) {
        return note_of(w, words);
    }
    let on = w.on?;
    let paid = cost_of(w);
    let parts = used
        .iter()
        .map(|(h, c)| {
            if re!("^(?:(?:(?:spare|replacement|new) )?parts?(?: (?:used|#|number))?|spares?|products?|brand(?: (?:model|name|type))?|what i used|materials?)$")
                .test(&h.words)
            {
                c.to_string()
            } else {
                labelled(h, c)
            }
        })
        .collect::<Vec<_>>()
        .join(", ");
    let list = len(&parts) > 500;
    let title = untold && len(&parts) <= 120;
    let name = if untold { Some(short(&parts)) } else { told.title };
    // With the odometer, the miles since the last time follow by themselves.
    if stand.km.is_some() {
        cells.take(Trip);
    }
    let mut pieces: Vec<_> = told.text.into_iter().collect();
    pieces.extend(notes.iter().filter(|s| !is_said(&(p.told)(s), &jobs)).map(|s| s.to_string()));
    if list {
        pieces.push(parts.clone())
    }
    // 'x' below 'Oil' only says that it was done, but '5 qt' says more.
    pieces.extend(marked.iter().filter(|(_, c)| !FULL.test(c) && !is_price(c)).map(|(h, c)| labelled(h, c)));
    pieces.extend(stand.said);
    pieces.extend(who.said);
    pieces.extend(paid.said.into_iter().flatten());
    pieces.extend(
        cells
            .take(Status)
            .into_iter()
            .filter(|(_, c)| !FULL.test(c) && !re!("^(?:done|completed?|finished|closed|paid|ok)$", "i").test(c))
            .map(|(h, c)| labelled(h, c)),
    );
    let text = text_of(w, pieces);
    Some(vec![entry(
        records::Work {
            on: on.into(),
            odometer: stand.km,
            jobs,
            title: name.filter(|s| !s.is_empty()),
            done_by: who.done_by.or(own.then_some(DoneBy::Owner)),
            shop: who.shop.filter(|s| !s.is_empty()),
            cost: paid.cost,
            parts: (!parts.is_empty() && !list && !title).then_some(parts),
            text,
            ..Default::default()
        },
        &w.unsure,
    )])
}
fn short(title: &str) -> String {
    if len(title) > 120 { format!("{}…", slice(&upper(title), 0, Some(119))) } else { upper(title) }
}
struct Words<'a> {
    what: &'a str,
    kinds: &'a [&'a str],
    /// Headings of the columns with a mark.
    marked: Vec<String>,
    /// Headings of the columns with a product: 'Oil' above 'Mobil 1 5W-30'
    used: Vec<&'a str>,
    notes: &'a [&'a str],
    /// Headings above the line, and above the table.
    above: Vec<&'a str>,
}
/// Puts together what was done, out of all places where a table can say it.
fn what_was_done(Words { what, kinds, marked, used, notes, above }: Words, p: &Place) -> Told {
    let told = p.told;
    let bare = is_bare_deed(what) && told(what).jobs.is_empty();
    let open = what.is_empty() || is_plain_kind(what) || bare;
    let own = if open { Told::default() } else { told(what) };
    let others: Vec<_> = kinds
        .iter()
        .copied()
        .filter(|k| !is_plain_kind(k))
        .chain(marked.iter().map(String::as_str))
        .map(|s| (s, marked.iter().any(|m| m == s), told(s)))
        .collect();
    // Only a kind that names a job counts here, and only if nothing else does: 'Battery' above 'Cleaned the posts' isn't a new one.
    let is_told = !own.jobs.is_empty() || (!open && is_work(&re!(r"\b(?:renew\w*|new|did|done|complet\w*|perform\w*)\b", "gi").replace(what, "")));
    let named: Vec<_> = others.iter().filter(|(s, mark, t)| *mark || (!is_told && !t.jobs.is_empty()) || re!("^(?:safety )?recall$", "i").test(s)).collect();
    let silent = open && named.is_empty();
    let beside: Vec<_> = notes.iter().map(|s| if silent { told(s) } else { Told { jobs: done_beside(s, p), ..Default::default() } }).collect();
    // A list of oil changes is about nothing else, but one about tires can say 'Rotated'.
    let heading = if silent { above.into_iter().filter(|s| !s.is_empty()).map(told).find(|t| !t.jobs.is_empty()) } else { None };
    let under = heading.filter(|t| beside.iter().all(|b| b.jobs.is_empty()) || (t.jobs.len() == 1 && t.jobs[0] != "new-tires"));
    let mut jobs = IndexSet::new();
    for t in std::iter::once(&own).chain(named.iter().map(|x| &x.2)).chain(&beside).chain(&under) {
        jobs.extend(t.jobs.iter().cloned())
    }
    for s in used {
        jobs.extend(told(s).jobs)
    }
    let jobs: Vec<_> = jobs.into_iter().collect();
    let last = if open && jobs.is_empty() {
        beside.iter().find_map(|t| t.title.as_deref()).or_else(|| if what.is_empty() { kinds.first().copied() } else { Some(what) })
    } else {
        None
    };
    // 'Car wash' says what 'By hand, waxed' is about.
    let about = if jobs.is_empty() && !open && !names_thing(what) { kinds.iter().copied().find(|s| !is_plain_kind(s) && names_thing(s)) } else { None };
    // '6 month premium' says more about the insurance, but it isn't something else.
    let more = own.jobs.is_empty() && !is_told && !named.is_empty();
    // 'Inspected air filter' stands in the text, and is only worth a title if nothing else was done.
    let marks = named
        .iter()
        .filter(|x| x.1 && (jobs.is_empty() || !re!(r"^(?:inspect|clean|adjust|lubricat|tighten|check)ed\b").test(x.0)))
        .filter_map(|x| x.2.title.clone());
    let first = if more { None } else { own.title.map(|t| if let Some(a) = about { format!("{a}: {t}") } else { t }) };
    let title = first.into_iter().chain(marks).chain(last.map(str::to_owned)).filter(|s| !s.is_empty()).collect::<Vec<_>>().join(", ");
    let long = len(&title) > 120;
    let start = if more || (bare && last.is_none()) { Some(what) } else { own.text.as_deref() };
    let kept: IndexSet<_> = start
        .into_iter()
        .chain(long.then_some(title.as_str()))
        .chain(others.iter().filter(|x| !x.1 && !is_said(&x.2, &jobs) && Some(x.0) != about).map(|x| x.0))
        .filter(|&s| !s.is_empty() && (long || s != title))
        .collect();
    Told { jobs, title: (!title.is_empty()).then(|| short(&title)), text: (!kept.is_empty()).then(|| kept.into_iter().collect::<Vec<_>>().join("\n")) }
}
/// Whether the jobs say all of it.
fn is_said(one: &Told, jobs: &[String]) -> bool {
    !one.jobs.is_empty() && one.text.is_none() && one.title.is_none() && one.jobs.iter().all(|j| jobs.contains(j))
}
/// 'Garage' alone is the owner's, but 'Garage One' and 'Home Town Auto' are shops.
static OWNER: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:(?:me|(?:did )?(?:it )?(?:by )?my ?self|i|diy|d\.i\.y|(?:at )?home|house|(?:(?:in )?my |own |in the )?(?:drive ?way|garage)|owner|self(?:[- ]?(?:service|performed|done|installed?))?)(?:\W+|$))+(?:$|(?<=[,;:(+&–—]\s*|\s-\s*)|(?:with|and|at|in|w|did|using|helped|plus|by)\b)",
        "i",
    )
});
static RELATIVE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:my )?(?:dad|father|mom|mother|brother|bro|sister|husband|hubby|wife|son|daughter|uncle|aunt|cousin|friend|buddy|neighbou?r|boyfriend|girlfriend|bf|gf|grandpa|grandma|room ?mate|(?:father|brother)[- ]in[- ]law|fil|bil)\b",
        "i",
    )
});
/// They sell parts. Whoever writes them down has mostly done the work alone.
static STORE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:auto ?zone|o['’]?\s?reill?e?y(?:['’]?s)?|advance(?: auto(?: parts)?)?|napa(?! (?:auto ?)?care)(?: auto parts)?|rock ?auto(?:\.com)?|amazon(?:\.com)?|e-?bay|car-?parts(?:\.com| store)?|fcp ?euro|summit(?: racing)?|harbor freight|1a ?auto|parts ?geek|(?:auto )?parts store|online|home depot|lowe['’]?s|menards|ace hardware|tractor supply)\b.*$",
        "i",
    )
});
static ANY_SHOP: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^(?:(?:the|a|local) )?(?:shop|garage|mechanic|indy|independent|(?:service|repair) (?:facility|shop|center|station))$", "i")
});
/// They register and test cars, or write reports about them. Nobody takes a car there to have work done.
static OFFICE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:dmv|mvd|bmv|rmv|motor vehicles?|dept|department|bureau|ministry|secretary|registry|(?:emissions?|smog|inspection|test(?:ing)?)(?: (?:test(?:ing)?|inspection))? (?:station|program|lane)|station #? ?\d+|police|sheriff|highway patrol|insurance|(?:damage|accident|police) report|county|tax (?:office|collector)|auction|manufacturer|(?:state|government) agency|(?:independent|other|data|information) source|(?:self|owner|customer|user)[- ](?:reported|entered))\b",
        "i",
    )
});
pub fn is_office(words: &str) -> bool {
    OFFICE.test(words)
}
fn is_name(words: &str) -> bool {
    len(words) <= 120 && re!(r"\p{L}", "u").test(words) && ![&OWNER, &RELATIVE, &STORE, &ANY_SHOP, &OFFICE].iter().any(|r| r.test(words))
}
/// 'Teo (mobile)' is called Teo.
static MANNER: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\s*\((?:mobile|local|indy|independent|dealer|shop|garage|friend|neighbou?r|cash)\)$", "i"));
struct Who {
    done_by: Option<DoneBy>,
    shop: Option<String>,
    said: Vec<String>,
}
/// Who did it. A shop is a shop, but 'me' and 'Dad' aren't.
fn who_of(w: &Work) -> Who {
    let (by, place) = (w.cells.is(By), w.cells.is(Shop));
    let (by_head, where_head) = (w.cells.head_of(By), w.cells.head_of(Shop));
    let say = |h: Option<&Head>, s: &str| h.filter(|_| !s.is_empty() && !ANY_SHOP.test(s)).map(|h| labelled(h, s));
    if by_head.is_some_and(|h| re!(r"\bdiy|self", "i").test(&h.text)) && (FULL.test(by) || NOT_FULL.test(by)) {
        let owner = FULL.test(by);
        let shop = (!owner && is_name(place)).then(|| place.into());
        let said = if shop.is_some() { vec![] } else { say(where_head, place).into_iter().collect() };
        return Who { done_by: Some(if owner { DoneBy::Owner } else { DoneBy::Shop }), shop, said };
    }
    let names = [place, by];
    let shop = names.into_iter().find(|s| is_name(s) && !MANNER.test(s)).or_else(|| names.into_iter().find(|s| is_name(s)));
    let helper = Head::new(ColumnHead { text: "Done by".into(), words: "done by".into(), ..Default::default() });
    let owner = OWNER.test(by) || (OWNER.test(place) && shop.is_none());
    let mut said = vec![];
    if Some(by) != shop && !OWNER.test(by) {
        said.extend(say(if RELATIVE.test(by) { Some(&helper) } else { by_head }, by))
    }
    if !(Some(place) == shop && !owner || re!("^(?:me|my ?self|self|diy|home|i)$", "i").test(place)) {
        said.extend(say(where_head, place))
    }
    if owner {
        return Who { done_by: Some(DoneBy::Owner), shop: None, said };
    }
    if let Some(name) = shop {
        if MANNER.test(name) {
            said.extend(say(if name == place { where_head } else { by_head }, name))
        }
        return Who { done_by: Some(DoneBy::Shop), shop: Some(MANNER.replace(name, "").into_owned()), said };
    }
    Who { done_by: names.iter().any(|s| ANY_SHOP.test(s)).then_some(DoneBy::Shop), shop: None, said }
}
// Everything else
fn noticed_of(w: &Work, words: &[&str]) -> Option<Vec<Entry>> {
    let stand = stand_of(w, Odometer);
    let pieces = words.iter().map(|s| s.to_string()).chain(w.cells.take(Notes).into_iter().map(|x| x.1.to_string())).chain(stand.said).collect();
    let text = text_of(w, pieces).map(|t| upper(&t));
    Some(vec![entry(records::NoticedEntry { on: w.on?.into(), odometer: stand.km, text, ..Default::default() }, &w.unsure)])
}
/// What isn't work keeps its words. Its mileage is worth an entry of its own.
fn note_of(w: &Work, words: &[&str]) -> Option<Vec<Entry>> {
    let cells = &w.cells;
    let stand = stand_of(w, Odometer);
    let paid = cost_of(w);
    let notes: Vec<_> = cells.take(Notes).into_iter().map(|v| v.1.to_string()).collect();
    // 'Gas $' says more than its number.
    let purpose = if words.is_empty() && paid.cost.is_some() {
        upper(trim(&re!(r"\b(?:cost|price|total|amount|paid|usd|dollars?)\b|[^a-z ]", "g").replace(cells.head_of(Cost).map_or("", |h| &h.words), "")))
    } else {
        String::new()
    };
    let first = words_that_tell(words)
        .into_iter()
        .chain([purpose])
        .chain(paid.cost.as_ref().map(format_money))
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(", ");
    // The day of a trip is its last one. Where it began is only worth a note if the trip has a name.
    let mut trip = vec![];
    if cells.has(Start) {
        if cells.has(Until) {
            trip.extend(cells.said(&[Day]))
        }
        trip.extend(cells.said(&[Start, Trip]));
        cells.take(Until);
    } else {
        trip.extend(cells.said(&[Trip]))
    }
    let named = !first.is_empty() || !notes.is_empty() || stand.km.is_none();
    let mut pieces = vec![first];
    if is_income(w) {
        pieces.push("Income".into())
    }
    pieces.extend(notes);
    if named {
        pieces.extend(trip)
    }
    if stand.km.is_some() && w.on.is_none() {
        pieces.extend(cells.said(&[Odometer]))
    } else {
        pieces.extend(stand.said)
    }
    pieces.extend(paid.said.into_iter().flatten());
    pieces.extend(cells.said(&[Station, Shop, By]));
    pieces.extend(cells.said(&[Volume]).into_iter().map(|s| format!("{s} {}", cells.is(VolumeUnit))));
    pieces.extend(cells.said(&[Price, Grade]));
    let text = text_of(w, pieces);
    let mut entries = vec![];
    if let Some((km, on)) = stand.km.zip(w.on) {
        entries.push(entry(records::Mileage { on: on.into(), odometer: km, ..Default::default() }, &w.unsure))
    }
    if let Some(text) = text {
        entries.push(entry(records::Note { on: w.on.map(str::to_owned), text: upper(&text), ..Default::default() }, &w.unsure))
    }
    (!entries.is_empty()).then_some(entries)
}
fn words_that_tell(words: &[&str]) -> Vec<String> {
    words.iter().enumerate().filter(|(i, s)| *i == 0 || !is_plain_kind(s)).map(|(_, s)| s.to_string()).collect()
}
fn todo_of(w: &Work, words: &[&str]) -> Option<Vec<Entry>> {
    let (cells, p) = (&w.cells, w.place);
    let today = p.about.today.as_str();
    let ahead = w.on.is_some_and(|on| on > today);
    let stand = stand_of(w, Odometer);
    let cost = cost_of(w);
    let dues = cells.take(Due);
    let day = w.on.filter(|_| ahead).map(str::to_owned).or_else(|| dues.iter().filter_map(|v| written_day(v.1)).find(|d| d.as_str() > today));
    let km = dues
        .iter()
        .find_map(|(h, c)| {
            if !is_amount(c) {
                return None;
            }
            let a = amount_of(c, false)?.value;
            let unit = distance_in(c).or(h.distance).unwrap_or(p.facts.distance);
            (a >= 1000.).then(|| to_km(a, if unit == Distance::Mi { Units::Us } else { Units::Metric }))
        })
        .or(stand.km.filter(|_| ahead || w.on.is_none()));
    let said = words_that_tell(words).join(", ");
    let done = w.on.filter(|_| !ahead && re!("^(?:done|completed?|finished|yes|x|✓|✔|☑)$", "i").test(cells.is(Status))).map(str::to_owned);
    // Somebody planned it for a day that has passed, or noticed it on that day.
    let days = if w.on.is_none() || ahead || done.is_some() { vec![] } else { cells.said(&[Day, Date, Month, Year]) };
    let mut pieces = vec![said.clone()];
    pieces.extend(cells.take(Notes).into_iter().map(|v| v.1.to_owned()));
    pieces.extend(days);
    if let Some(m) = cost.cost {
        pieces.push(format!("Cost: {}", format_money(&m)))
    } else {
        pieces.extend(cost.said.into_iter().flatten())
    }
    pieces.extend(cells.said(&[Every, Shop, By, Parts]));
    if km.is_none() || km != stand.km {
        pieces.extend(cells.said(&[Odometer]))
    }
    pieces.extend(cells.rest());
    let text = pieces.into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join("\n");
    if text.is_empty() {
        return None;
    }
    let mut jobs = (p.told)(&re!(r"\b(?:needs?|needed|should|to do|soon|next|due|maybe|get|buy)\b", "gi").replace(&said, " ")).jobs;
    let job = if jobs.len() == 1 { jobs.pop() } else { None };
    let due = (day.is_some() || km.is_some()).then_some(records::Due { on: day, odometer: km, ..Default::default() });
    Some(vec![entry(records::Todo { text: upper(&text), job, due, done, ..Default::default() }, if ahead { &w.unsure } else { &[] })])
}
bridge! {
    "inPieces" => |given| say(in_pieces(given.get(0)?)),
    "isOffice" => |given| say(is_office(&given.get::<String>(0)?)),
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keeps_rough_mileage_and_cost_breakdown() {
        use super::super::{paper::About, table_blocks::Table, table_days::day_of, table_facts::Facts, table_heads::head_of, table_work::work_in};
        let table = Table { heads: ["Date", "Odometer (mi)", "Service", "Parts", "Labor", "Notes"].map(head_of).to_vec(), ..Default::default() };
        let sheet = Sheet { table, fields: vec![Day, Odometer, What, Share, Share, Notes], is_minus: None };
        let item = Item {
            day: day_of("2024-03-14"),
            cells: ["2024-03-14", "~84,207", "Oil change", "20.00", "25.00", "Blue filter"].map(String::from).to_vec(),
            ..Default::default()
        };
        let facts = Facts { from: None, cars: Default::default(), car: None, distance: Distance::Mi, volume: Unit::Gal, is_open: false };
        let about = About { today: "2026-12-27".into(), currency: "USD".into(), ..Default::default() };
        let place = Place { sheet: &sheet, facts: &facts, car: None, about: &about, comma: false, told: &work_in };
        let date = On { on: "2024-03-14".into(), is_sure: true };
        let entries = entries_of(&item, Some(&date), &place).expect("a visit");
        assert_eq!(entries.len(), 1);
        let Record::Work(work) = &entries[0].filled else { panic!("expected work") };
        assert_eq!(work.jobs, ["oil"]);
        assert_eq!(work.odometer, Some(135518.));
        assert_eq!(work.cost.as_ref().map(|v| v.amount), Some(45.));
        assert_eq!(work.text.as_deref(), Some("Blue filter\nOdometer (mi): ~84,207\nParts: 20.00\nLabor: 25.00"));
    }
}
