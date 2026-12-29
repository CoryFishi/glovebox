//! What a paper lists and tells: each thing or passage with its price, if one stands in its row.
use super::{
    job_words::{Span, jobs_in, jobs_wanted, names_part},
    visit_car::is_only_car,
    visit_headings::{is_above, opens_advice},
    visit_lines::{Cell, LEGIBLE, Line, Place, legibility, pieces_at, place, says_only, shape_of, spaced, x_of},
    visit_money::{Amount, Charged, Kind, tells_work},
    visit_moods::{Mood, is_greeting, moods_of},
};
use crate::{
    js::{
        Re,
        text::{byte_at, len, slice, trim, trim_end, trim_start},
    },
    records::Piece,
    same::Same,
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::{
    collections::{HashMap, HashSet},
    sync::LazyLock,
};
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
pub struct ItemPart {
    pub start: usize,
    pub place: Place,
}
pub type Item = Same<ItemOnPaper>;
#[skip_serializing_none]
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemOnPaper {
    /// Its words in one line, also if the paper needs several for them. A tab stands between two columns.
    pub text: String,
    /// Which part of `text` stands where, from its beginning to its end.
    pub parts: Vec<ItemPart>,
    /// The first line it is in.
    pub line: Line,
    pub left: f64,
    /// Where its text begins behind a bullet, a number or a letter: 'A  MAINTENANCE'. Its other lines can begin there too.
    pub inner: f64,
    pub right: f64,
    /// What it cost in the end: 0 if it was free, and nothing if the paper doesn't tell.
    pub price: Option<f64>,
    /// Where its price stands, unless it was free.
    pub amount: Option<Amount>,
    /// Whether the total of the bill is made of its price, so that somebody has paid for it. Nothing if the paper doesn't prove it.
    pub is_charged: Option<bool>,
    /// The price stands in a line of its own below: '1 @ 214.99', or the hours of the mechanic.
    pub is_below: Option<bool>,
    /// It has no price itself, but the labor and the parts right below it do: 'Oil and filter change'.
    pub is_paid: Option<bool>,
    /// Its price is the sum of what stands below it.
    pub is_sum: Option<bool>,
    /// It tells what was used for a job that has a line of its own further up.
    pub is_detail: Option<bool>,
    /// It has a code in front that stands below 'JOB CODE' or 'OPCODE'.
    pub is_job: Option<bool>,
    /// The words of its description, without the number of the part or the kind of the line beside it.
    pub main: Span,
    /// A line of dashes or stars. What stands above it has nothing to do with what stands below.
    pub is_rule: Option<bool>,
}
pub fn places_of(item: &Item, from: usize, to: usize) -> Vec<Place> {
    item.parts
        .iter()
        .filter_map(|part| {
            let start = part.start;
            let p = &part.place;
            let begin = from.max(start);
            let end = to.min(start.saturating_add(p.to.saturating_sub(p.from)));
            (begin < end).then(|| place(&p.line, p.from + (begin - start), p.from + (end - start)))
        })
        .collect()
}
pub fn pieces_of(item: &Item, from: Option<usize>, to: Option<usize>) -> Vec<Piece> {
    let mut out = vec![];
    for p in places_of(item, from.unwrap_or(0), to.unwrap_or_else(|| len(&item.text))) {
        for piece in pieces_at(&p) {
            if !out.contains(&piece) {
                out.push(piece)
            }
        }
    }
    out
}
pub fn legibility_of(item: &Item, from: Option<usize>, to: Option<usize>) -> f64 {
    places_of(item, from.unwrap_or(0), to.unwrap_or_else(|| len(&item.text))).iter().map(legibility).fold(1., f64::min)
}
/// Whether its words can be copied as they are. Many of them stand in no rule, so nothing else would notice a wrong letter.
pub fn is_clear(item: &Item, from: Option<usize>, to: Option<usize>) -> bool {
    legibility_of(item, from, to) > 0.7 && pieces_of(item, from, to).iter().all(|p| p.sure.unwrap_or(1.) > LEGIBLE)
}
static ONLY_TIRES: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^\W*(?:(?:\d{1,2}|one|two|three|four|set of|pair of|new|all|front|rear|left|right|x|qty|passenger|touring|performance|all[ -]terrain|mud|truck|car)\W+)*tires?\b(?:\W*(?:x ?)?\d+(?!\d)(?: ?(?:ea|each|pcs?))?|\W*(?:front|rear|left|right))*\W*$",
        "i",
    )
});
/// What shops sell or promise together with new tires: '4 tires, free rotation', 'tires w/ road hazard incl. disposal'
static WITH_TIRES: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?:(?:[,;(–—-]|\b(?:incl(?:udes|uding|uded)?\b\.?|with|plus|and)(?=\s)|\bw\/|[+&])\s*(?:free|lifetime|road ?hazard|warranty)|(?:\b(?:incl(?:udes|uding|uded)?\b\.?|with|plus)(?=\s)|\bw\/|\+)\s*(?:(?:the|all|old|tire|new|\d) )*(?:disposal|recycling|fees?|tax|tpms|valves?|stems?)|[,;(–—-]\s*(?:disposal|recycling|fees?|tax) incl(?:uded)?)\b[^,;(+]*",
        "gi",
    )
});
/// Whoever works for free writes it down like this.
static INCLUDED: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*incl(?:uded|\.)?\W*$", "i"));
static FREE: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^\W*(?:n ?\/? ?c|no (?:charge|chg|cost)|free|incl?\.?|included|comp(?:limentary|['’]?d)?|courtesy|gratis|waived)\W*$", "i"));
/// Behind the number of a part, whoever paid for it. It cost the owner nothing.
static PAYER: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*(?:warranty|internal|goodwill)\W*$", "i"));
/// Units, kinds of pay and marks for the tax. None of them says what a price is for.
static NAMELESS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![A-Za-z])(?:ea|each|pcs?|pr|qty|hrs?|hours?|x|t|n|f|e|b|a|lbs?|gal|qts?|c|w|i|[cwi][hmpst]{1,3}|[cwi]p[a-z]|[cwi][a-z]{0,2}(?=\d(?![A-Za-z]))|ints?|warr|cust|tax|taxed|reg|usd)(?![A-Za-z])",
        "gi",
    )
});
/// These only sum up a part of the paper.
static SUMS: LazyLock<Re> = LazyLock::new(|| {
    says_only(&[
        "services and products",
        "products and services",
        "labor l",
        "parts p",
        "gas oil ube",
        "gas oil lbe",
        "gas oil lue",
        "gas oil lub",
        "parts",
        "labor",
        "labour",
        "other",
        "others",
        "sublet",
        "service",
        "services",
        "merchandise",
        "misc",
        "miscellaneous",
        "materials",
        "supplies",
        "body labor",
        "paint labor",
        "paint supplies",
        "paint materials",
        "gas oil lube",
        "gas oil grease",
        "work and parts",
        "parts and labor",
        "labor and parts",
        "parts labor",
        "products",
        "goods",
        "items",
        "fuel",
        "charges",
    ])
});
static CODE: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?=[^\t]*\d)[A-Z]{0,4}[-. ]?[A-Z\d][A-Z\d./-]*(?: [A-Z]{0,3})?$", ""));
/// What was found when something was looked at. It belongs to the words before it.
static STATUS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^\W*(?:(?:ok|okay|good|pass(?:ed)?|fail(?:ed)?|full|low|fine|normal|sealed|clean|dirty|worn|weak|replace[d]?|filled|topp?ed|set to|adjusted|added|fair|poor|bad|leaking|needs?|not \w+|declined|check(?:ed)?-\w+|\d+ cca|\d+(?:\.\d)? ?mm|\d+ ?\/ ?32(?:nds?)?|\d+(?:\/\d+)? ?psi|\d+ (?:ft|foot) ?lbs?|\d+ ?%|\d+(?:\.\d+)? ?(?:qts?|quarts?|gal(?:lons?)?|oz|lit(?:er|re)s?))(?![A-Za-z]).{0,28}|(?:check(?:ed)?|inspected|tested)(?:\W+(?:and )?(?:ok|okay|good|fine|full|pass(?:ed)?|low|worn|dirty|weak|bad))?\W*|(?:yes|no|none|new|disposed|front|rear|both|all|n\/?a|complete[d]?|done|performed)\W*)$",
        "i",
    )
});
/// The same, whatever became of its letters.
static REFUSED: LazyLock<Re> =
    LazyLock::new(|| says_only(&["declined", "decline", "refused", "deferred", "postponed", "not done", "not needed", "not performed"]));
/// The last cell of a point on a check list. A price below the list isn't the one of its last point.
static CHECKED: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"\t\W*(?:ok(?:ay)?|good|pass(?:ed)?|fail(?:ed)?|full|low|fine|normal|sealed|checked|yes|no|n\/?a)\W*$", "i"));
/// On a list of points. Next to 'Services performed' it is a heading, and 'DUE  On Receipt' is about the money.
static WISHED: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r"^\W*(?:(?:recommend(?:ed)?|rec(?:\.? ?(?:rpl|repl|chg|change|svc|service))?|suggest(?:ed)?|advised|overdue)\W*|due(?![A-Za-z]).{0,28})$", "i")
});
static BILL: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*due\W*(?:(?:up)?on receipt|net ?\d|\d{1,2}[/.-]\d{1,2}[/.-]\d)", "i"));
/// On a crooked photo, the names of the columns can end up in the first line below them.
static COLUMNS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^\W*(?:(?:description|number|no|part|item|qty|quantity|fp|unit|list|net|sale|price|amount|ext(?:ended)?|total|core|code|hours?|hrs|rate)(?![A-Za-z])\W*)+$",
        "i",
    )
});
/// '5 qt 5W-30'
static OIL: LazyLock<Re> = LazyLock::new(|| Re::new(r"\b\d{1,2}W ?-? ?\d\d\b", "i"));
static JOB_CODE: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^\W*(?:(?:op(?:eration)?|job|labou?r|service|repair|task)\W{0,2}(?:codes?|no|num(?:ber)?|#)|op ?codes?)\W*$", "i"));
/// Further down, the same column can hold numbers of something else.
static OTHER_CODE: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*(?:part|item|product|stock|sku|invoice|vendor|employee)\b", "i"));
/// A line that ends like this goes on in the next one.
static GOES_ON: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?:[,;&/(–]|(?<!-)-|(?<!\bremoved?) (?:and|&) (?:replaced|installed|changed)|(?:^| )(?:and|or|with|w|for|of|to|the|a|an|in|(?<!\b(?:(?:lights?|lamps?|indicator|mil|cel)(?: (?:is|are|was|were|still|always|now|both))*|stays?|stayed|comes?|came|turns?|goes) )on|at|by|from|is|are|was|were|will|be|as|that|than|per|not|(?<![:=–—>-] )no|your|our|their|new|includes?|including|(?<!\b(?:to|on|in|at|from) the )(?:left|right|front|rear)))$",
        "i",
    )
});
static BEGINS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:[•*·»>–-]\s?|\d{1,2}[.)]\s|\d{1,3}\t|#\d|[A-Z]\s+[A-Z\d]|(?:red|yellow|green|decl)\b|[A-Z][A-Za-z ]{0,24}:|\d{4} [A-Z]|(?:replaced?|rplcd|r&r|install(?:ed)?|rotated?|check(?:ed)?|inspect(?:ed)?|perform(?:ed)?|balanced?|flush(?:ed)?|top(?:ped)?|clean(?:ed)?|test(?:ed)?|recommend(?:ed)?|customer|cust|declined|found|please|do not|thanks?)(?![a-z]))",
        "i",
    )
});
/// What an owner writes in front of a sum ends there: 'spent $46.80'.
static SPENT: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![a-z])(?:spent|paid|cost(?: me)?)\W*$", "i"));
/// '(HOFFMAN) Fixed the left door handle': who has written it down.
pub const NOTE_OF_SOURCE: &str = r"^\((?!(?:FRONT|REAR|LEFT|RIGHT|BOTH|EACH|PAIR|USED|INCL\w*)\))[A-Z]{4,}\)\s+(?=\S)";
pub static NOTE_OF: LazyLock<Re> = LazyLock::new(|| Re::new(NOTE_OF_SOURCE, ""));
/// '3 year warranty on the part'
static PROMISE: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^\W*(?:(?:limited|lifetime|\d+)[ -](?:[\w,/]+[ -]+){0,5}?(?:warrant|guarant)|warrant\w*:? +\d)", "i"));
/// 'STEERING RACK' and below it 'REPLACEMENT - COMPLETE'. Nothing begins like this.
static REST: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*(?:replacement|installation|removal)(?![a-z:])", "i"));
/// 'TOTALS---------' begins a new part of the paper.
static RULE: LazyLock<Re> = LazyLock::new(|| Re::new(r"[-=*]{5}", ""));
/// The price is part of a package, or somebody else has paid it.
static COVERED: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r"\b(?:incl(?:uded|udes)?|free|n\/?c|no charge|complimentary|courtesy|waived|value|warranty|goodwill|internal|covered|recall)\b", "i")
});
static HALF: LazyLock<Re> = LazyLock::new(|| says_only(&["labor", "labour", "parts", "part", "materials", "labor description", "parts description"]));
/// 'A  MAINTENANCE' and 'JOB# 2', but not 'C ABIN FILTER'.
static STARTS: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^(?:(?:#\s?)?[A-K]\s+(?=[A-Z\d]{2})|(?:job|line|op|item|j)\s?[#:]?\s?\d+\b|#\s?\d+\s|\d{1,2}[.)]\s)", "i"));
/// 'JOB # 4 » 1 » 12740011 » FILTER' only tells for which part of the invoice it was used.
static OF_JOB: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:job|line)\s?#?\s?\d+\t.*\b\d{5,8}\b", "i"));
/// It is about the whole paper.
static IS_HEAD: LazyLock<Re> = LazyLock::new(|| Re::new(r":|\d[/-]\d|\*\*|#|\b(?:store|cashier|member|welcome|reg|sold by)\b", "i"));

pub fn is_only_tires(text: &str) -> bool {
    ONLY_TIRES.test(text)
}
/// Nobody pays so much only to have the winter tires put on.
pub const SET_OF_TIRES: f64 = 200.;
/// 'Four tires  400.00' are new ones: nothing else about tires costs that much.
pub fn are_tires(item: &Item) -> bool {
    let price = item.price.unwrap_or(0.);
    if price < 50. {
        return false;
    }
    let words = item.text.replace('\t', " ");
    let words = re!(r"\$? ?\d[\d,]*\.\d\d\b", "g").replace(&words, " ");
    ONLY_TIRES.test(&words) || price >= SET_OF_TIRES && ONLY_TIRES.test(&WITH_TIRES.replace(&words, ""))
}
pub fn is_refusal(text: &str) -> bool {
    REFUSED.test(&shape_of(text))
}
fn status(text: &str) -> bool {
    STATUS.test(text) || is_refusal(text)
}
fn letters(text: &str) -> usize {
    text.bytes().filter(u8::is_ascii_alphabetic).count()
}
fn has_name(text: &str) -> bool {
    letters(text) > 1 && (re!("[A-Za-z]").test(&NAMELESS.replace(text, "")) || OIL.test(text))
}
fn sub(text: &str, from: usize, to: usize) -> &str {
    slice(text, from as isize, Some(to as isize))
}
/// A cell cut into words and amounts.
#[derive(Clone, Copy)]
struct Words {
    from: usize,
    to: usize,
    named: bool,
}
impl Words {
    fn text<'a>(&self, line: &'a Line) -> &'a str {
        sub(&line.text, self.from, self.to)
    }
}
enum Part {
    Text(Words),
    Free(bool),
    Price(Amount),
}
/// 'PM-01 » CHANGE OIL » W24417 » OIL FILTER' below 'PM-01 » CHANGE OIL': how many columns only repeat what stands above.
fn repeats_in(lines: &[Line]) -> Vec<usize> {
    let mut seen = HashSet::new();
    lines
        .iter()
        .map(|line| {
            if OF_JOB.test(&line.text) {
                return 1;
            }
            if line.cells.len() < 3 {
                return 0;
            }
            let (code, name) = (trim(&line.cells[0].text), trim(&line.cells[1].text));
            if !CODE.test(code) || letters(name) < 6 {
                return 0;
            }
            if seen.insert((line.page.to_bits(), code, name.to_lowercase())) { 0 } else { 2 }
        })
        .collect()
}
fn parts_of(line: &Line, amounts: &[Amount], repeats: usize) -> Vec<Part> {
    let mut parts = vec![];
    let words = |from, to| {
        let some = sub(&line.text, from, to);
        let begin = from + (len(some) - len(trim_start(some)));
        (!trim(some).is_empty()).then(|| Part::Text(Words { named: has_name(some), from: begin, to: begin + len(trim(some)) }))
    };
    for (index, c) in line.cells.iter().enumerate().skip(repeats) {
        let text = sub(&line.text, c.from, c.to);
        if trim(text).is_empty() {
            continue;
        }
        if FREE.test(text) || PAYER.test(text) && line.cells.iter().any(|o| re!(r"(?<!\d)\d{5,8}(?!\d)").test(sub(&line.digits, o.from, o.to))) {
            parts.push(Part::Free(INCLUDED.test(text)));
            continue;
        }
        let own: Vec<_> = amounts.iter().filter(|a| a.from >= c.from && a.to <= c.to).collect();
        let (Some(&first), Some(&last)) = (own.first(), own.last()) else {
            parts.extend(words(c.from, c.to));
            continue;
        };
        let mut rest = text.to_string();
        for a in &own {
            let begin = byte_at(&rest, a.from - c.from);
            let end = byte_at(&rest, a.to - c.from);
            if begin <= end {
                rest.replace_range(begin..end, &" ".repeat(a.to.saturating_sub(a.from)))
            }
        }
        if !has_name(&rest) {
            parts.extend(own.into_iter().cloned().map(Part::Price));
            continue;
        }
        // '139.95 install battery' are two columns that stand close together.
        if index > 0 && re!(r"^\W*$").test(sub(&line.text, c.from, first.from)) && re!("^ +[A-Za-z]").test(sub(&line.text, first.to, c.to)) {
            parts.push(Part::Price(first.clone()));
            parts.extend(words(first.to, c.to));
            continue;
        }
        let end = re!("^ ?[A-Z*]?$").test(sub(&line.text, last.to, c.to))
            && !re!(r"(?:@|\bof|\babout|\bto|\bfrom|\bfor|\bat|\() ?\$?$", "i").test(sub(&line.text, c.from, last.from));
        if end && own.len() == 1 {
            parts.extend(words(c.from, last.from));
            parts.push(Part::Price(last.clone()))
        } else {
            parts.extend(words(c.from, c.to))
        }
    }
    parts
}
/// The lines with a number in the column in which the shop writes the codes of its jobs.
fn job_lines_in(lines: &[Line]) -> HashSet<usize> {
    let mut found = HashSet::new();
    let mut column: Option<&Cell> = None;
    for line in lines {
        let first = line.cells.iter().find(|c| !trim(&c.text).is_empty());
        if let Some(head) = line.cells.iter().find(|c| JOB_CODE.test(&c.text)) {
            column = Some(head)
        } else if lines.get(line.at.wrapping_sub(1)).is_none_or(|l| l.page != line.page) || first.is_some_and(|c| OTHER_CODE.test(&c.text)) {
            column = None
        } else if let (Some(c), Some(f)) = (column, first)
            && f.left < c.right
            && f.right > c.left
            && re!(r"\d").test(&f.text)
            && CODE.test(trim(&f.text))
        {
            found.insert(line.at);
        }
    }
    found
}
#[derive(Default)]
struct Group {
    words: Vec<Words>,
    amounts: Vec<Amount>,
    free: bool,
}
/// Each thing with the amounts behind it. What comes after them is about something else.
fn groups_of(line: &Line, amounts: &[Amount], repeats: usize) -> Vec<Group> {
    let mut groups = vec![];
    let mut group = Group::default();
    for part in parts_of(line, amounts, repeats) {
        let priced = !group.amounts.is_empty() || group.free;
        match part {
            Part::Text(w) => {
                if w.named && priced {
                    groups.push(std::mem::take(&mut group))
                }
                if w.named || !priced {
                    group.words.push(w)
                }
            }
            // Whatever stands at the end counts: '19.95  N/C' was free.
            Part::Price(a) => {
                group.amounts.push(a);
                group.free = false
            }
            // The price of a part stays, also if the work on it is included.
            Part::Free(included) => group.free = group.amounts.is_empty() || !included,
        }
    }
    groups.push(group);
    groups
}
/// What something cost, and where that stands.
#[derive(Default, Clone)]
struct Price {
    value: Option<f64>,
    amount: Option<Amount>,
}
fn empty(line: &Line) -> ItemOnPaper {
    ItemOnPaper {
        text: String::new(),
        parts: vec![],
        line: line.clone(),
        left: 0.,
        inner: 0.,
        right: 1.,
        main: Span { from: 0, to: 0 },
        price: None,
        amount: None,
        is_charged: None,
        is_below: None,
        is_paid: None,
        is_sum: None,
        is_detail: None,
        is_job: None,
        is_rule: None,
    }
}
fn item_of(line: &Line, words: &[Words], price: Price) -> ItemOnPaper {
    let (from, to) = (words[0].from, words[words.len() - 1].to);
    // The longest text is what it is about. A number with letters is only what the maker calls it, and the car is the same in every line.
    let size = |w: &Words| {
        let s = w.text(line);
        let car = words.len() > 1 && price.value.is_some() && re!(r"\b(?:19[89]|20[0-4])\d\b").test(s) && is_only_car(s, None);
        letters(s) as isize - if CODE.test(s) || car { 100 } else { 0 } - if COLUMNS.test(s) { 200 } else { 0 }
    };
    let main = words.iter().min_by_key(|w| std::cmp::Reverse(size(w))).unwrap_or(&words[0]);
    let mark = re!(r"^(?:[A-Z]|\d{1,2}[.)]|[-•*·»>]|\d{5,8}(?=\s+[A-Z]))\s+(?=\S)").exec(main.text(line)).map_or(0, |m| len(m.all()));
    ItemOnPaper {
        text: sub(&line.text, from, to).into(),
        parts: vec![ItemPart { start: 0, place: place(line, from, to) }],
        left: x_of(line, main.from),
        inner: x_of(line, main.from + mark),
        right: x_of(line, main.to),
        main: Span { from: main.from.saturating_sub(from), to: main.to.saturating_sub(from) },
        price: price.value,
        amount: price.amount,
        ..empty(line)
    }
}
/// In a line without prices each column is about something else, but 'OK' is about the words before it.
fn unpriced(line: &Line, words: &[Words], items: &mut Vec<ItemOnPaper>) {
    let mut some: Vec<Words> = vec![];
    let mut close = |some: &mut Vec<Words>| {
        if some.iter().any(|s| s.named) {
            items.push(item_of(line, some, Price::default()))
        }
        some.clear()
    };
    for &w in words {
        let text = w.text(line);
        let report = some.last().is_some_and(|b| {
            b.named && (status(text) || WISHED.test(text) && !BILL.test(slice(&line.text, w.from as isize, None)) && names_part(b.text(line)))
        });
        let named = !some.is_empty() && some.iter().all(|w| CODE.test(w.text(line)) || !has_name(w.text(line)));
        if !report && !named {
            close(&mut some)
        }
        some.push(w);
        if report {
            close(&mut some)
        }
    }
    close(&mut some)
}
/// What a line lists, and the price of the things above it if it names none itself.
fn items_in(line: &Line, amounts: &[Amount], repeats: usize) -> (Vec<ItemOnPaper>, Option<Price>) {
    if re!("[-=*_.]{8}").test(&line.text) && !re!(r"[A-Za-z\d]").test(&line.text) {
        return (vec![ItemOnPaper { is_rule: Some(true), ..empty(line) }], None);
    }
    let mut items = vec![];
    let mut below = None;
    for Group { words, amounts, free } in groups_of(line, amounts, repeats) {
        let last = amounts.last();
        if last.is_none() && !free {
            unpriced(line, &words, &mut items);
            continue;
        }
        let zero = Price { value: Some(0.), amount: None };
        let price = match last {
            Some(a) if !free => Price { value: Some(a.value), amount: Some(a.clone()) },
            _ => zero.clone(),
        };
        let Some(named) = words.iter().rposition(|w| w.named) else {
            if last.is_none_or(|a| a.kind == Kind::Item) {
                below = Some(price)
            }
            continue;
        };
        let label = words.iter().rposition(|w| last.is_some_and(|a| w.text(line) == a.label)).unwrap_or(named);
        let sum = last.is_some_and(|a| a.kind != Kind::Item || SUMS.test(sub(&line.shape, words[label].from, words[label].to)));
        // Some print what they found on the left and the sums beside it. The name of a sum can also stand above it.
        let named_above = last.is_some_and(|a| !line.text.contains(&a.label));
        if last.is_some_and(tells_work) {
            items.push(item_of(line, &words, zero))
        } else if sum {
            unpriced(line, if named_above { &words } else { &words[..label] }, &mut items)
        } else {
            items.push(item_of(line, &words, price))
        }
    }
    if repeats > 0 {
        for i in &mut items {
            i.is_detail = Some(true)
        }
        below = None
    }
    (items, below)
}
pub fn goes_on_behind(words: &str) -> bool {
    GOES_ON.test(trim_end(words))
}
/// 'CABIN FILTER NEEDS REPLACED' below 'FRONT PADS WORN TO 3 MM': each of them says all about its own thing.
fn listed(before: &str, after: &str) -> bool {
    if !jobs_in(before).is_empty() && !jobs_in(after).is_empty() && moods_of(before).is_empty() {
        return true;
    }
    if !re!("^[A-Z]").test(after) {
        return false;
    }
    let start = after.split(' ').take(4).collect::<Vec<_>>().join(" ");
    let jobs = jobs_wanted(before);
    let others = jobs_wanted(&start);
    if others.iter().any(|j| jobs.contains(j)) {
        return false;
    }
    // In small letters, a capital begins something new.
    if small(before) && small(after) && !re!(r"\d$").test(before) && (!others.is_empty() || names_part(&start)) {
        return true;
    }
    let trouble = |s: &str| moods_of(s).iter().any(|m| matches!(m, Mood::Bad | Mood::Wish | Mood::Not));
    !jobs.is_empty() && !others.is_empty() && trouble(before) && trouble(after)
}
fn small(text: &str) -> bool {
    re!(r"(?<![\w’'])[a-z]", "g").all(text).count() > re!(r"\s[A-Z]", "g").all(text).count()
}
/// On a slip, a sentence can stand in the middle, each line as wide as its words.
fn centered(over: &Line, line: &Line) -> bool {
    matches!((over.cells.as_slice(),line.cells.as_slice()),([a],[b]) if (a.left+a.right-b.left-b.right).abs()<0.04)
}
/// Whether two lines right below each other are one passage. Edges are the right ends of all lines in the column around them, and a label has its value beside it.
fn goes_on(last: &ItemOnPaper, end: &Place, next: &ItemOnPaper, lines: &[Line], label: bool) -> bool {
    let before = trim_end(&last.text);
    let after = &next.text;
    if label
        || last.price.is_some() && (next.price.is_some() || SPENT.test(before))
        || RULE.test(before)
        || RULE.test(after)
        || COLUMNS.test(before)
        || NOTE_OF.test(after)
        || is_greeting(before)
    {
        return false;
    }
    // The number of a part can stand below its name, next to the price.
    if next.price.is_some() && CODE.test(after) && letters(before) > 5 && !CODE.test(before) {
        return true;
    }
    // '1 of: Wiper blade', and the heading 'PARTS' below what was done
    let p = &next.parts[0].place;
    if re!(r"^\d{1,3} (?:of|x)\b").test(after) || SUMS.test(sub(&next.line.shape, p.from, p.to)) {
        return false;
    }
    if GOES_ON.test(before) || next.price.is_none() && REST.test(after) && letters(before) > 5 && !names_part(after) {
        return true;
    }
    // A list in small letters stands below its heading, or one thing below the other.
    if PROMISE.test(after) || is_above(before) && (next.price.is_some() || names_part(after)) || listed(before, after) {
        return false;
    }
    let report = before.rsplit_once('\t').map_or("", |p| p.1);
    if status(report) || WISHED.test(report) {
        return false;
    }
    // In handwriting, new things begin with a small letter too.
    let small = re!("^[a-z]").test(after) && re!("[A-Z]").test(before) && !re!(r"^\W*[a-z]").test(before) && !(is_above(before) && opens_advice(before));
    if (small || re!(r"^(?:\(|\$ ?\d|(?:AFTER|WITHIN|BEFORE|UNTIL|OR|AND|AT|BY) )").test(after)) && !re!("[.!?:]$").test(before) {
        return true;
    }
    if next.price.is_some() || BEGINS.test(after) {
        return false;
    }
    // Its first word would have found no room in the line above.
    let word = re!(r"^\S+").exec(after).map_or(0, |m| len(m.all()));
    let width = (next.right - next.left) / next.main.to.saturating_sub(next.main.from).max(1) as f64;
    // In a table, only the column with the words can be too narrow for them.
    let cell = end.line.cells.iter().find(|c| !trim(&c.text).is_empty() && (c.left - next.left).abs() < 0.02);
    let edges: Vec<_> = passage_of(&last.line, lines).iter().flat_map(|l| &l.cells).filter(|c| (c.left - last.left).abs() < 0.02).map(|c| c.right).collect();
    let own = x_of(&end.line, end.to).min(cell.map_or(1., |c| c.right));
    let column = edges.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    // Every entry of a list is as long as it is and begins with a capital letter. Lines of prose all end at about the same place.
    let long = own - last.left > 45. * width;
    let prose = long
        || len(before) >= 28
            && !(re!("[a-z]").test(before) && re!("^[A-Z]").test(after) && !re!("[.!?]$").test(before))
            && edges.iter().filter(|&&e| e > column - 0.15 * (column - last.left)).count() > 1;
    prose && own + (word + 1) as f64 * width > column - width
}

type ByLine = HashMap<usize, Vec<Amount>>;
/// Everything the lines list, from top to bottom. Passages that run over several lines are one item. Charged is what the total of a bill is made of.
pub fn items_of(lines: &[Line], amounts: &[Amount], charged: Option<&Charged>) -> Vec<Item> {
    let mut by_line = ByLine::new();
    for a in amounts {
        by_line.entry(a.line.at).or_default().push(a.clone())
    }
    let mut items: Vec<ItemOnPaper> = vec![];
    // The last item in each column.
    let mut open: Vec<usize> = vec![];
    for (line, repeats) in lines.iter().zip(repeats_in(lines)) {
        let (found, below) = items_in(line, by_line.get(&line.at).map_or(&[], Vec::as_slice), repeats);
        let lefts: Vec<_> = found.iter().map(|i| i.left).collect();
        for item in found {
            let over = open.iter().copied().find(|&j| {
                if item.is_rule == Some(true) {
                    return false;
                }
                let one = &items[j];
                let Some(part) = one.parts.last() else { return false };
                let end = &part.place;
                let below = [one.left, one.inner, x_of(&end.line, end.from)].iter().any(|x| (x - item.left).abs() < 0.02)
                    || REST.test(&item.text) && item.left > one.left && item.left < one.inner
                    || GOES_ON.test(&one.text) && centered(&end.line, line);
                below && end.line.page == line.page && end.line != *line && line.middle - end.line.middle < 2.3 * line.height.max(end.line.height)
            });
            // 'Cause  Thermostat stuck' goes on below 'Cause' if that is only the first word of the passage.
            let last = over.map(|j| {
                let over = &items[j];
                if len(&over.text) < 24 && over.price.is_none() {
                    open.iter()
                        .copied()
                        .find(|&k| {
                            let one = &items[k];
                            k != j
                                && last_line(one) == &over.line
                                && one.left > over.left
                                && len(&one.text) > 40
                                && !lefts.iter().any(|x| (x - one.left).abs() < 0.02)
                        })
                        .unwrap_or(j)
                } else {
                    j
                }
            });
            if let Some(j) = last {
                let last = &items[j];
                let label = len(&last.text) < 30
                    && open.iter().any(|&k| {
                        let one = &items[k];
                        k != j && one.line == last.line && one.left > last.right && len(&one.text) < 30
                    });
                if let Some(end) = last.parts.last()
                    && goes_on(last, &end.place, &item, lines, label)
                {
                    let last = &mut items[j];
                    let start = len(&last.text) + 1;
                    last.text.push(' ');
                    last.text.push_str(&item.text);
                    last.parts.push(ItemPart { start, place: item.parts[0].place.clone() });
                    // Only one of them has a price.
                    if item.price.is_some() {
                        last.price = item.price;
                        last.amount = item.amount
                    }
                    last.main.to = len(&last.text);
                    last.right = last.right.max(item.right);
                    continue;
                }
            }
            if item.is_rule == Some(true) {
                open.clear()
            } else {
                open.retain(|&j| Some(j) != last);
                open.insert(0, items.len())
            }
            items.push(item)
        }
        if let Some(price) = below {
            give_below(&mut items, line, price);
            // What has its price below it ends there.
            open.retain(|&j| items[j].is_below != Some(true))
        }
    }
    let job_lines = job_lines_in(lines);
    for item in &mut items {
        if job_lines.contains(&item.line.at) && item.main.from > 0 && item.is_detail != Some(true) {
            item.is_job = Some(true)
        }
        if item.is_rule == Some(true) || !has_own_rows(item, lines) {
            continue;
        }
        if let Some(price) = item.price {
            item.is_sum = Some(sum_of_rows(price, item, lines, &by_line))
        } else {
            item.is_paid = Some(
                lines
                    .get(last_line(item).at.saturating_add(1))
                    .and_then(|l| by_line.get(&l.at))
                    .is_some_and(|a| a.iter().any(|a| a.value > 0. && matches!(a.kind, Kind::Item | Kind::Part))),
            )
        }
    }
    if let Some(charged) = charged {
        mark_charged(&mut items, charged, lines, &by_line)
    }
    items.into_iter().map(Item::new).collect()
}
fn mark_charged(items: &mut [ItemOnPaper], c: &Charged, lines: &[Line], by_line: &ByLine) {
    // The same price again is the same thing once more, or the total beside the name of the shop.
    let known: Vec<_> = c.sums.iter().copied().chain(c.prices.iter().map(|p| p.value)).collect();
    // 'Labor  120.00' and 'Parts  80.00' can be the same money once more that stands beside the jobs.
    let all = c.is_all && c.prices.iter().all(|p| items.iter().any(|i| i.amount.as_ref() == Some(p)));
    for i in items {
        let (Some(a), Some(price)) = (&i.amount, i.price) else { continue };
        if price <= 0. {
            continue;
        }
        if c.prices.contains(a) {
            i.is_charged = c.is_paid.then_some(true)
        } else if (all || price > c.total + 0.005)
            && i.is_detail != Some(true)
            && !COVERED.test(&i.line.text)
            && !known.iter().any(|v| (v - price).abs() < 0.005)
            && !sum_of_rows(price, i, lines, by_line)
        {
            i.is_charged = Some(false)
        }
    }
}
fn last_line(i: &ItemOnPaper) -> &Line {
    i.parts.last().map_or(&i.line, |p| &p.place.line)
}
/// The lines around this one, up to the next gap.
fn passage_of<'a>(line: &Line, lines: &'a [Line]) -> &'a [Line] {
    let near = |a: &Line, b: &Line| a.page == b.page && (b.middle - a.middle).abs() < 2.3 * a.height.max(b.height);
    let at = line.at;
    if at >= lines.len() {
        return &[];
    }
    let (mut first, mut last) = (at, at);
    while first > at.saturating_sub(4) && near(&lines[first - 1], &lines[first]) {
        first -= 1
    }
    while last < at + 7 && last + 1 < lines.len() && near(&lines[last], &lines[last + 1]) {
        last += 1
    }
    &lines[first..=last]
}
/// Whether the next line belongs to it: it stands further to the right, or it says 'Labor'.
fn has_own_rows(item: &ItemOnPaper, lines: &[Line]) -> bool {
    let end = last_line(item);
    let Some(next) = lines.get(end.at.saturating_add(1)) else { return false };
    let Some(first) = next.cells.iter().find(|c| !trim(&c.text).is_empty()) else { return false };
    if next.page != end.page || next.middle - end.middle > 2.3 * next.height.max(end.height) {
        return false;
    }
    first.left > item.left + 0.01 && first.left < item.left + 0.12 || HALF.test(sub(&next.shape, first.from, first.to))
}
/// 'Front brakes  668.20', and below it the labor and each part with a price of its own.
fn sum_of_rows(mut left: f64, item: &ItemOnPaper, lines: &[Line], by_line: &ByLine) -> bool {
    let mut count = 0;
    for row in lines.iter().skip(last_line(item).at.saturating_add(1)) {
        let Some(a) = by_line.get(&row.at).and_then(|v| v.last()) else { continue };
        if !matches!(a.kind, Kind::Item | Kind::Part | Kind::Fee | Kind::Discount) || left < 0.005 {
            return false;
        }
        left -= a.value;
        count += 1;
        if left.abs() < 0.005 {
            return count > 1;
        }
    }
    false
}
/// Where a new part of an invoice begins: 'A MAINTENANCE MINDER A1', 'JOB# 1', '2. Brakes'.
pub fn is_start(item: &ItemOnPaper) -> bool {
    let s = &item.text;
    STARTS.test(s) && !re!(r"^(?:a|i)\s+[a-z]").test(s) && !OF_JOB.test(s) && STARTS.test(&spaced(s).text)
}
/// '1 @ 214.99  214.99' is the price of what stands right above, up to where its part of the paper begins.
fn give_below(items: &mut [ItemOnPaper], line: &Line, price: Price) {
    let mut above = vec![];
    let mut near = line;
    for (j, i) in items.iter().enumerate().rev() {
        let Some(end) = i.parts.last().map(|p| &p.place.line) else { break };
        if i.price.is_some()
            || CHECKED.test(&i.text)
            || end.page != line.page
            || end == line
            || near.middle - end.middle > 2.3 * near.height.max(end.height)
            || line.at.saturating_sub(end.at) > 6
        {
            break;
        }
        above.push(j);
        near = &i.line;
        if is_start(i) {
            break;
        }
    }
    let start = above.iter().position(|&j| is_start(&items[j]));
    let head = above.iter().position(|&j| IS_HEAD.test(&items[j].text));
    for j in above.into_iter().take(start.map_or(head.unwrap_or(2).min(2), |i| i + 1)) {
        let i = &mut items[j];
        i.price = price.value;
        i.amount = price.amount.clone();
        i.is_below = Some(true)
    }
}
bridge! {
"NOTE_OF"=>|g|say(serde_json::json!({"$regex":[NOTE_OF_SOURCE,""]})),

"placesOf"=>|g|say(places_of(&g.get(0)?,g.get(1)?,g.get(2)?)),
"piecesOf"=>|g|say(pieces_of(&g.get(0)?,g.get(1)?,g.get(2)?)),
"legibilityOf"=>|g|say_number(legibility_of(&g.get(0)?,g.get(1)?,g.get(2)?)),
"isClear"=>|g|say(is_clear(&g.get(0)?,g.get(1)?,g.get(2)?)),
"isOnlyTires"=>|g|say(is_only_tires(&g.get::<String>(0)?)),
"SET_OF_TIRES"=>|g|say(SET_OF_TIRES),
"areTires"=>|g|say(are_tires(&g.get(0)?)),
"isRefusal"=>|g|say(is_refusal(&g.get::<String>(0)?)),
"goesOnBehind"=>|g|say(goes_on_behind(&g.get::<String>(0)?)),
"itemsOf"=>|g|say(items_of(&g.get::<Vec<Line>>(0)?,&g.get::<Vec<Amount>>(1)?,g.get::<Option<Charged>>(2)?.as_ref())),
"isStart"=>|g|say(is_start(&g.get(0)?)),
}

#[test]
fn spans_across_two_lines() {
    let first = Line::default().with(|l| l.text = "🚗 Oil".into());
    let second = Line::default().with(|l| {
        l.at = 1;
        l.text = "  filter".into()
    });
    let item = Item::new(ItemOnPaper {
        text: "Oil filter".into(),
        parts: vec![ItemPart { start: 0, place: place(&first, 3, 6) }, ItemPart { start: 4, place: place(&second, 2, 8) }],
        ..empty(&first)
    });
    assert_eq!(places_of(&item, 1, 7), [place(&first, 4, 6), place(&second, 2, 5)]);
    assert!(places_of(&item, 3, 4).is_empty());
}
