//! Reads the cells of one line: what its odometer said, what was paid, and whatever is left over.
use super::{
    paper::About,
    table_blocks::cell,
    table_columns::Sheet,
    table_days::day_of,
    table_facts::Facts,
    table_heads::{Field, Field::*, Head, UNNAMED},
    table_items::Item,
    table_numbers::{Amount, Distance, amount_of, currency_in, distance_in, is_amount, money_of},
    table_title::upper,
    table_work::Told,
};
use crate::{
    format::{Units, to_km},
    js::{
        Num,
        num::round,
        text::{len, trim},
    },
    records::Money,
};
use indexmap::IndexSet;
use serde::{Deserialize, Serialize};
use std::cell::Cell;
pub struct Place<'a> {
    pub sheet: &'a Sheet,
    pub facts: &'a Facts,
    /// The car of this section.
    pub car: Option<&'a str>,
    pub about: &'a About,
    /// The file writes '46,301' for a bit more than 46.
    pub comma: bool,
    /// Remembers what it has seen, because a log says 'Oil change' again and again.
    pub told: &'a dyn Fn(&str) -> Told,
}
/// A line on its way to becoming an entry.
pub struct Work<'a> {
    pub item: &'a Item,
    pub cells: Reader<'a>,
    pub on: Option<&'a str>,
    pub unsure: Vec<String>,
    pub place: &'a Place<'a>,
}
/// These say something about the other cells, or are read for every line anyway.
const SILENT: &[Field] =
    &[Nothing, Economy, Day, Date, Month, Year, DistanceUnit, VolumeUnit, Currency, Income, Template, Full, Partial, Missed, Car, Make, Model, CarYear];
/// Columns that hold a number which only the app itself can read.
fn code(from: Option<&str>, words: &str) -> bool {
    match from {
        Some("Fuel Log") => re!(r"^recurrence$").test(words),
        Some("Fuelio") => re!(r"^fuel type$").test(words),
        Some("LubeLogger") => re!(r"^initial odometer$").test(words),
        Some("Spritmonitor") => re!(r"^(?:tires|roads|driving style|fuel)$").test(words),
        _ => false,
    }
}
pub struct Reader<'a> {
    cells: &'a [String],
    sheet: &'a Sheet,
    from: Option<&'a str>,
    used: Vec<Cell<bool>>,
}
/// Remembers which cells were used, so that nothing gets lost.
pub fn reader_of<'a>(item: &'a Item, sheet: &'a Sheet, from: Option<&'a str>) -> Reader<'a> {
    Reader { cells: &item.cells, sheet, from, used: vec![Cell::new(false); item.cells.len()] }
}
impl<'a> Reader<'a> {
    fn is_code(&self, i: usize) -> bool {
        self.from.is_some() && re!(r"^-?\d+$").test(cell(self.cells, i)) && self.sheet.heads.get(i).is_some_and(|h| code(self.from, &h.words))
    }
    fn columns(&self, f: Field) -> impl Iterator<Item = usize> + '_ {
        self.sheet.fields.iter().enumerate().filter_map(move |(i, &one)| (one == f && !cell(self.cells, i).is_empty() && !self.is_code(i)).then_some(i))
    }
    pub fn has(&self, f: Field) -> bool {
        self.columns(f).next().is_some()
    }
    pub fn take(&self, f: Field) -> Vec<(&'a Head, &'a str)> {
        self.columns(f)
            .map(|i| {
                self.used[i].set(true);
                (self.sheet.heads.get(i).unwrap_or(&UNNAMED), self.cells[i].as_str())
            })
            .collect()
    }
    pub fn is(&self, f: Field) -> &'a str {
        self.take(f).first().map_or("", |p| p.1)
    }
    pub fn head_of(&self, f: Field) -> Option<&'a Head> {
        self.sheet.heads.get(self.sheet.at(f)?)
    }
    /// With its heading: 'Payment: Visa'
    pub fn said(&self, all: &[Field]) -> Vec<String> {
        all.iter().flat_map(|&f| self.take(f)).filter(|(_, c)| !is_empty(c)).map(|(h, c)| labelled(h, c)).collect()
    }
    /// All that nobody has asked for.
    pub fn rest(&self) -> Vec<String> {
        let day = self.sheet.at(Day).and_then(|i| self.cells.get(i));
        self.cells
            .iter()
            .enumerate()
            .filter_map(|(i, c)| {
                let field = self.sheet.fields.get(i)?;
                // 'Date In' says nothing new if the car was ready on the same day.
                if c.is_empty() || self.used[i].get() || SILENT.contains(field) || self.is_code(i) || (Some(c) == day && day_of(c).is_some()) || is_empty(c) {
                    return None;
                }
                Some(labelled(self.sheet.heads.get(i)?, c))
            })
            .collect()
    }
}
fn is_empty(cell: &str) -> bool {
    re!(r"^(?:0+(?:[.,]0+)?|no|false|-1)$", "i").test(cell)
}
pub fn labelled(head: &Head, cell: &str) -> String {
    // 'RepeatOdo' and 'partial_fuelup' are names for computers.
    let name = if re!("[a-z][A-Z]|_").test(&head.text.replace("kWh", "")) {
        upper(&head.words)
    } else {
        re!(r"\s*\(optional\)|\s*:$", "gi").replace(&head.text, "").into_owned()
    };
    if name.is_empty() { cell.into() } else { format!("{name}: {cell}") }
}
/// What has no field of its own, each piece on its own line.
pub fn text_of(work: &Work, pieces: Vec<String>) -> Option<String> {
    let mut all = pieces;
    all.extend(vague_day(work));
    all.extend(due_of(work));
    all.extend(work.cells.rest());
    let text = all.iter().filter(|p| !p.is_empty()).map(|s| trim(s)).collect::<IndexSet<_>>().into_iter().collect::<Vec<_>>().join("\n");
    (!text.is_empty()).then_some(text)
}
pub fn is_on(cell: &str) -> bool {
    re!("^(?:1|x+|y|yes|true|✓|✔|☑|ja|s[ií]|sim|tak|oui)$", "i").test(cell)
}
/// The day as it stood there, if the log can't say it as exactly. There is no February 31.
fn vague_day(w: &Work) -> Option<String> {
    let day = w.item.day;
    let cut = w.on.is_some_and(|s| len(s) == 7) && w.unsure.iter().any(|f| f == "on") && day.is_some_and(|d| d.date.is_some() || d.pair.is_some());
    let f = if w.cells.has(Day) { Day } else { Date };
    let c = w.cells.is(f);
    (!c.is_empty() && (cut || (f == Day && (day.is_none() || day_of(c).is_some_and(|d| d.is_vague == Some(true))))))
        .then(|| labelled(w.cells.head_of(f).unwrap_or(&UNNAMED), c))
}
/// When it is due again. Apps repeat the day of the visit there if nobody has set anything.
fn due_of(w: &Work) -> Vec<String> {
    w.cells
        .take(Due)
        .into_iter()
        .chain(w.cells.take(Every))
        .filter_map(|(h, c)| {
            let unset =
                re!(r"^0+(?:\.0+)?$").test(c) || (w.place.facts.from.is_some() && w.on.is_some_and(|on| written_day(c).as_deref().unwrap_or("9") <= on));
            (!unset).then(|| labelled(h, c))
        })
        .collect()
}
/// '2025-03' if a cell has a day with its year and month.
pub fn written_day(cell: &str) -> Option<String> {
    let d = day_of(cell)?;
    let mut day = format!("{:0>2}-{:0>2}", Num(d.year?).to_string(), Num(d.month?).to_string());
    if let Some(date) = d.date {
        day.push_str(&format!("-{:0>2}", Num(date).to_string()))
    }
    Some(day)
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stand {
    pub km: Option<f64>,
    /// Its words, if they say more: '~84k'
    pub said: Option<String>,
}
/// What an odometer said. None shows thousandths, but some people write '84.207'.
pub fn reading_of(cell: &str, comma: bool) -> Option<Amount> {
    if !is_amount(cell) {
        return None;
    }
    let mut a = amount_of(cell, comma)?;
    if re!(r"^\D*\d{1,3}\.\d{3}\D*$").test(cell) && a.value.fract() != 0. {
        a.value = round(a.value * 1000.)
    }
    Some(a)
}
/// No odometer has more digits.
const MOST: f64 = 9_999_999.;
pub fn stand_of(w: &Work, field: Field) -> Stand {
    let cells = &w.cells;
    let c = cells.is(field);
    if c.is_empty() || re!(r"^\W*0*\W*$").test(c) {
        return Stand::default();
    }
    let head = cells.head_of(field).unwrap_or(&UNNAMED);
    let amount = reading_of(c, w.place.comma);
    let Some(a) = amount.as_ref().filter(|a| a.value > 0. && a.value <= MOST) else {
        return Stand { km: None, said: (amount.is_none_or(|a| a.value != 0.)).then(|| labelled(head, c)) };
    };
    let unit = distance_in(&a.words).or_else(|| distance_in(cells.is(DistanceUnit))).or(head.distance).unwrap_or(w.place.facts.distance);
    let whole = if a.value < 1000. && re!(r"\bx ?1,?000\b|\(k\)|thousand", "i").test(&head.text) { a.value * 1000. } else { a.value };
    Stand {
        km: Some(to_km(whole, if unit == Distance::Mi { Units::Us } else { Units::Metric })),
        said: (a.is_rough == Some(true) && re!("[~≈?]|about|around|approx|ish|est", "i").test(c)).then(|| labelled(head, c)),
    }
}
pub struct Paid {
    pub cost: Option<Money>,
    pub said: Vec<Option<String>>,
}
static FREE: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:free|n\/?c|no (?:charge|cost)|gratis|complimentary|comped)\b", "i"));
/// What a line cost. Without a total, its parts are added up.
pub fn cost_of(w: &Work) -> Paid {
    let (cells, p) = (&w.cells, w.place);
    let usual = currency_in(&cells.is(Currency).to_uppercase(), &p.about.currency).unwrap_or_else(|| p.about.currency.clone());
    let read = |c: &str, h: &Head| {
        let mut m = money_of(c, currency_in(&h.text, &usual).as_deref().unwrap_or(&usual), p.comma)?;
        if p.sheet.is_minus == Some(true) {
            m.amount = -m.amount
        }
        Some(m)
    };
    let cell = cells.is(Cost);
    let head = cells.head_of(Cost).unwrap_or(&UNNAMED);
    let total = if cell.is_empty() { None } else { read(cell, head) };
    let parts: Vec<_> =
        cells.take(Share).into_iter().chain(cells.take(Job).into_iter().filter(|(_, c)| is_price(c))).map(|(h, c)| (h, c, read(c, h))).collect();
    // A single price below 'Oil change' is what all of it cost.
    let all = parts.len() == 1 && cell.is_empty() && p.sheet.has(Job);
    let mut said: Vec<_> =
        parts.iter().filter(|(_, c, m)| !all && *c != cell && m.as_ref().is_none_or(|m| m.amount != 0.)).map(|(h, c, _)| Some(labelled(h, c))).collect();
    if FREE.test(cell) {
        said.push(re!(r"\s\S+\s").test(cell).then(|| labelled(head, cell)));
        return Paid { cost: Some(Money { amount: 0., currency: usual, ..Default::default() }), said };
    }
    if !cell.is_empty() && total.is_none() {
        said.push(Some(labelled(head, cell)));
        return Paid { cost: None, said };
    }
    let shares: Vec<_> = parts.iter().filter_map(|v| v.2.as_ref()).collect();
    let Some(first) = total.as_ref().or_else(|| shares.first().copied()) else { return Paid { cost: None, said } };
    let amount = total.as_ref().map_or_else(|| round(shares.iter().map(|m| m.amount).sum::<f64>() * 100.) / 100., |m| m.amount);
    // An app writes 0 if nobody has typed a price. Whoever keeps a list of their own means it.
    if amount == 0. && p.facts.from.as_ref().is_some_and(|s| !s.is_empty()) {
        return Paid { cost: None, said };
    }
    let more = re!("[a-z]{2}", "i").test(&re!(r"\b(?:usd|cad|eur|gbp|dollars?|bucks|euros?|total|paid|cash)\b", "gi").replace(cell, ""));
    said.push(more.then(|| labelled(head, cell)));
    Paid { cost: Some(Money { amount, currency: first.currency.clone(), ..Default::default() }), said }
}
pub fn is_price(c: &str) -> bool {
    is_amount(c) && !re!("^[01]$").test(c)
}
bridge! {
    "labelled" => |given| say(labelled(&given.get(0)?, &given.get::<String>(1)?)),
    "isOn" => |given| say(is_on(&given.get::<String>(0)?)),
    "writtenDay" => |given| or_undefined(written_day(&given.get::<String>(0)?)),
    "readingOf" => |given| say(reading_of(&given.get::<String>(0)?, given.get(1)?)),
    "isPrice" => |given| say(is_price(&given.get::<String>(0)?)),
}
