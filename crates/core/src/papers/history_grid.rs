//! Puts a printed history into the lines of a spreadsheet, one for each visit, so that both are read the same way.
use super::{
    history_beside::is_remark,
    history_blocks::{Block, Section, Spot, TOTAL, day_at, has_year, is_garbled_day},
    history_heads::{Bit, Column, bits_of, column_at, headings_in, is_words},
    history_words::{is_address, is_money, is_name, is_owner, is_reporter, is_shop_name, stand_in, without_town},
    paper::{About, CarOnPaper as Car, RowOnPaper},
    table_cars::{Rank, called_in, car_in, without_trim},
    table_days::day_of,
    table_groups::group_by,
    table_heads::{Field, head_of},
    table_numbers::amount_of,
    table_title::names_thing,
    table_work::{is_work, work_in},
    visit_car::car_on,
    visit_lines::{CLEAR, LEGIBLE, Line, clearness, legibility, lines_of, place, says},
    visit_shop::shop_of,
    visit_text::{name_of, sentence_of},
};
use crate::sort::InOrder;
use crate::{
    js::{
        Re,
        num::{Num, round, to_fixed},
        text::{len, slice, trim},
    },
    name::{name_from, read_name},
};
use indexmap::{IndexMap, IndexSet};
use serde::{Deserialize, Serialize};
use std::{borrow::Cow, sync::LazyLock};

#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Grid {
    pub cells: Vec<Vec<String>>,
    /// For each of these lines: the line of the paper it begins with, the fields that were hard to read there, and the car above it.
    pub from: Vec<Source>,
    /// Lines of the paper that say something about the car, but belong to no visit.
    pub left: Vec<usize>,
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Source {
    pub at: usize,
    pub unsure: Vec<String>,
    pub car: Option<String>,
}
impl Grid {
    fn add(&mut self, cells: Vec<String>, at: usize, unsure: Vec<String>, car: Option<&Car>) {
        self.cells.push(cells);
        self.from.push(Source { at, unsure, car: car.map(|c| name_from(c.year.as_deref(), c.make.as_deref(), c.model.as_deref())) })
    }
}

/// One visit: what stands in its columns, by their headings.
type Visit = IndexMap<String, Bit>;
type Fields = IndexMap<String, Option<Field>>;

pub fn grid_of(sections: &[Section], lines: &[Line], about: &About) -> Grid {
    let mut grid = Grid::default();
    let mut car: Option<Car> = None;
    let mut from = 0;
    let shop = shop_above(sections, lines, about).filter(|s| !s.is_empty());
    let blurred = blurred_in(lines);
    for section in sections {
        let columns = &section.columns;
        let blocks = without_sum(&section.blocks);
        if blocks.is_empty() {
            continue;
        }
        // What looks like a visit above the first day can also be about the car.
        let Some(first) = blocks.iter().find(|b| b.day.is_some()).unwrap_or(&blocks[0]).lines.first() else { continue };
        let begin = first.at;
        let above = lines.get(from..begin).unwrap_or_default();
        let next = car_above(above);
        // Only a model: it tells whose visits these are, but a 'Frontier' above a list can also be a phone company.
        if next.is_none()
            && let Some(model) = model_above(above)
            && !is_same_car(car.as_ref(), &model)
        {
            car = Some(model)
        }
        if let Some(next) = next
            && !is_same_car(car.as_ref(), &next)
        {
            let year = if blocks.iter().any(|b| b.day.as_ref().is_some_and(|d| !has_year(d))) { year_on_top(above) } else { None };
            // As a title, it also says that the list is about a car.
            let mut title = vec![name_from(if year.is_some() { None } else { next.year.as_deref() }, next.make.as_deref(), next.model.as_deref())];
            if let Some(year) = year {
                title.push(year.into())
            }
            car = Some(next);
            grid.add(title, begin, vec![], car.as_ref());
        }
        let visits = if !columns.is_empty() { visits_in_table(columns, &section.borders, &blocks) } else { visits_on_cards(&blocks) };
        let is_shifted = columns.is_empty() && begin.checked_sub(1).and_then(|i| lines.get(i)).is_some_and(is_amount_alone);
        let heads: IndexSet<_> = visits.iter().flat_map(|v| v.keys()).collect();
        let mut fields: Fields = heads.iter().map(|&h| (h.clone(), head_of(h).means.first().copied())).collect();
        if shop.is_some() && !fields.values().any(|f| *f == Some(Field::Shop)) {
            fields.insert("Shop".into(), Some(Field::Shop));
        }
        let stand_of = |visit: &Visit| {
            heads.iter().filter(|&&h| fields[h] == Some(Field::Odometer)).find_map(|&h| {
                let digits = re!(r"\D", "g").replace(&visit.get(h)?.text, "");
                (!digits.is_empty()).then(|| digits.into_owned())
            })
        };
        // Among the lines of an invoice, a name can be that of another company: 'SUBLET Tow, Hollow Bend Towing'
        let doubtful = !fields.values().any(|f| *f == Some(Field::Shop)) && blocks.iter().any(|b| b.lines.iter().any(is_item));
        if !fields.values().any(|f| *f == Some(Field::What))
            && let Some(title) = above.iter().flat_map(|l| &l.cells).find(|c| is_title(&c.text))
        {
            grid.add(vec![title.text.clone()], begin, vec![], car.as_ref());
        }
        grid.add(fields.keys().cloned().collect(), begin, vec![], car.as_ref());
        let mut before = None;
        for (visit, block) in visits.iter().zip(blocks.iter()) {
            let Some(first) = block.lines.first() else { continue };
            let day = block.day.as_ref();
            // Somebody has to look up a day that nobody could read, unless the line is still about the visit before.
            let is_dayless = day.is_none() && first.is_photo;
            let stand = stand_of(visit);
            let is_same = stand.is_some() && stand == before;
            let lost: Vec<_> = heads
                .iter()
                .copied()
                .filter(|&h| {
                    fields[h].is_some_and(|f| NUMBERS.contains(&f)) && visit.get(h).is_some_and(|b| b.sure < LEGIBLE)
                        || is_dayless && fields[h] == Some(Field::Day)
                })
                .collect();
            if blurred.contains(&first.page)
                || day.map_or(is_dayless && !is_same, |d| clearness(&d.place) < LEGIBLE)
                || lost.iter().any(|&h| fields[h] == Some(Field::Volume))
            {
                grid.left.push(first.at);
                continue;
            }
            before = stand;
            let cells = fields
                .keys()
                .map(|head| {
                    if lost.contains(&head) {
                        String::new()
                    } else if let Some(bit) = visit.get(head) {
                        bit.text.clone()
                    } else if head == "Shop" {
                        shop.clone().unwrap_or_default()
                    } else {
                        String::new()
                    }
                })
                .collect();
            let mut unsure: Vec<_> = heads
                .iter()
                .copied()
                .filter(|&h| {
                    let bit = visit.get(h);
                    let text = bit.map_or("", |b| b.text.as_str());
                    bit.is_some_and(|b| b.sure < if is_words(text) { READABLE } else { CLEAR })
                        || is_shifted && fields[h] == Some(Field::Cost)
                        || is_dayless && fields[h] == Some(Field::Day) && !text.is_empty()
                })
                .cloned()
                .collect();
            if doubtful {
                unsure.push("Shop".into())
            }
            grid.add(cells, first.at, unsure, car.as_ref());
        }
        for wish in wishes_from(&section.wishes) {
            grid.add(plan_in(&wish.cells, &fields).unwrap_or_else(|| vec![wish.cells.join(" ")]), wish.at, vec![], car.as_ref())
        }
        for line in &section.others {
            if MEASURED.all(&line.text).take(2).count() > 1 || is_remark(line) || is_visit_like(line) {
                grid.left.push(line.at)
            }
        }
        if let Some(last) = blocks.last().and_then(|b| b.lines.last()) {
            from = last.at + 1
        }
    }
    grid
}

/// 'Dodge Ram' and at the end of the same line '2025': the year of the page, if its days have none.
fn year_on_top(lines: &[Line]) -> Option<&str> {
    lines.iter().filter(|l| l.cells.len() > 1).filter_map(|l| l.cells.last()).find(|c| re!(r"^(?:19|20)\d\d$").test(&c.text)).map(|c| c.text.as_str())
}
/// 'Tire rotation record' says what was done if the visits don't.
fn is_title(text: &str) -> bool {
    re!(r"\b(?:records?|log|history|list|card|tracker)\b", "i").test(text) && work_in(text).jobs.len() == 1
}
/// On a photo, a table with a single visit can have lost its only day.
fn is_visit_like(line: &Line) -> bool {
    line.is_photo && line.cells.len() > 2 && line.cells.iter().any(|c| is_garbled_day(&c.text))
}
/// 'Tires: 235/65R17, 30 psi' has two. What is printed below every list has none.
static MEASURED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\d ?(?:mi|miles|kms?|psi|qts?|quarts?|gal|gallons|lb|ft|nm|volts?|mm)\b|\b\d{3}\/\d{2}r?\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{1,2}w-?\d{2}\b",
        "gi",
    )
});
/// The same for words, which still say what they say if a letter of them is wrong.
pub const READABLE: f64 = 0.5;
const NUMBERS: &[Field] = &[Field::Odometer, Field::Cost, Field::Volume, Field::Price];

/// Pages on which hardly anything could be read. Their lines are mixed up as well, so nothing is taken from them.
pub fn blurred_in(lines: &[Line]) -> Vec<f64> {
    let pages = group_by(lines.iter().flat_map(|l| l.pieces.iter().map(move |p| (l.page, p.sure.unwrap_or(1.)))), |v, _| v.0.to_bits());
    pages
        .into_iter()
        .filter_map(|(page, mut pieces)| {
            pieces.order_by(|a, b| a.1.total_cmp(&b.1));
            (pieces[pieces.len() / 2].1 < 0.85).then(|| f64::from_bits(page))
        })
        .collect()
}

/// On a tilted photo, amounts far to the right can look as if they stood one line higher. Then one of them is left over above the first visit.
fn is_amount_alone(line: &Line) -> bool {
    line.cells.len() == 1 && is_money(&line.text)
}
fn amounts_in(lines: &[Line]) -> Vec<f64> {
    lines.iter().flat_map(|l| &l.cells).filter(|c| is_money(&c.text)).filter_map(|c| amount_of(&c.text, false).map(|a| a.value)).collect()
}
/// What all visits cost together stands right below the last one, as if it were a part of it.
fn without_sum(blocks: &[Block]) -> Cow<'_, [Block]> {
    let Some((last, rest)) = blocks.split_last() else { return Cow::Borrowed(blocks) };
    let most = blocks.iter().flat_map(|b| amounts_in(&b.lines[..1.min(b.lines.len())])).fold(0., f64::max);
    let is_sum =
        |l: &Line| TOTAL.test(&l.text) || (!re!(r"\p{L}{2}", "u").test(&l.text) && most > 0. && amounts_in(std::slice::from_ref(l)).iter().any(|&a| a > most));
    let sum_at = |block: &Block| block.lines.iter().enumerate().position(|(i, l)| i > 0 && is_sum(l));
    let Some(i) = sum_at(last) else { return Cow::Borrowed(blocks) };
    if rest.iter().any(|b| sum_at(b).is_some()) {
        return Cow::Borrowed(blocks);
    }
    let amounts = amounts_in(&last.lines[..i]);
    let sums = amounts_in(&last.lines[i..]);
    let is_own = amounts.len() > 1 && sums.iter().any(|sum| (sum - amounts.iter().sum::<f64>()).abs() < 0.01);
    if is_own {
        return Cow::Borrowed(blocks);
    }
    let mut own = rest.to_vec();
    own.push(Block { day: last.day.clone(), lines: last.lines[..i].to_vec() });
    Cow::Owned(own)
}

fn car_above(lines: &[Line]) -> Option<Car> {
    // 'Durango Auto' is a shop, and 'Tahoe City, CA' a town.
    let is_place = |car: &Car| {
        car.year.is_none()
            && lines.iter().any(|l| {
                l.cells.iter().any(|c| {
                    (is_shop_name(&c.text) || is_address(&c.text))
                        && car.from.iter().any(|p| {
                            l.pieces
                                .iter()
                                .any(|other| other.x == p.x && other.y == p.y && other.x + other.width / 2. > c.left && other.x + other.width / 2. < c.right)
                        })
                })
            })
    };
    let local: Vec<_> = lines.iter().enumerate().map(|(at, l)| l.with(|l| l.at = at)).collect();
    if let Some(car) = car_on(&local, None).filter(|c| c.model.as_ref().is_some_and(|m| !m.is_empty()) && !is_place(c)) {
        return Some(car);
    }
    let name = names_in(lines).find_map(car_in)?;
    let read = read_name(&without_trim(&name));
    Some(Car { year: read.year, make: Some(read.make?), model: Some(read.model), from: vec![] })
}

/// 'Civic log book'
fn model_above(lines: &[Line]) -> Option<Car> {
    let called = names_in(lines).filter_map(called_in).find(|c| c.is == Rank::Car)?;
    Some(Car { model: Some(called.name), ..Default::default() })
}
fn names_in(lines: &[Line]) -> impl Iterator<Item = &str> {
    lines.iter().flat_map(|l| &l.cells).map(|c| c.text.as_str()).filter(|s| !is_shop_name(s) && !is_address(s))
}
fn is_same_car(one: Option<&Car>, other: &Car) -> bool {
    one.is_some_and(|c| {
        c.model == other.model && (c.year == other.year || c.year.is_none() || other.year.is_none() || other.from.iter().any(|p| p.sure.unwrap_or(1.) < CLEAR))
    })
}

/// Whose list it is, if a shop has printed it. An app or an owner has a name on top as well.
fn shop_above(sections: &[Section], lines: &[Line], about: &About) -> Option<String> {
    let blocks: Vec<_> = sections.iter().flat_map(|s| &s.blocks).collect();
    let start = blocks.first().and_then(|b| b.lines.first()).map_or(0, |l| l.at);
    let mut above: Vec<_> = lines.iter().take(start).filter(|l| headings_in(l).is_none()).cloned().collect();
    let end = blocks.last().and_then(|b| b.lines.last()).map_or(0, |l| l.at);
    let thanks = lines.iter().skip(end + 1).filter(|l| re!(r"\bthank", "i").test(&l.text));
    let is_numbered = sections.iter().any(|s| s.columns.iter().any(|c| NUMBERED.test(&c.text)))
        || blocks.iter().filter(|b| b.lines.first().is_some_and(|l| l.cells.iter().any(|c| NUMBERED.test(&c.text)))).count() * 2 > blocks.len();
    // Neither an app nor an owner puts an address on top of a list.
    for (i, l) in above.iter().enumerate() {
        for c in &l.cells {
            let parts = re!(r", | [•·|] ").split(&c.text);
            if let Some((name, rest)) = parts.split_first()
                && is_shop_name(name)
                && (is_address(&rest.join(", "))
                    || l.cells.iter().any(|other| other.text != c.text && is_address(&other.text))
                    || above.get(i + 1).is_some_and(|line| is_address(&line.text)))
            {
                return Some(name_of(name));
            }
        }
    }
    if !is_numbered && !above.iter().any(|l| SHOPS.test(&l.shape)) {
        return None;
    }
    above.extend(thanks.cloned());
    shop_of(&without_titles(&above), about).map(|s| s.value)
}
static TITLE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^\W*(?:(?:customer|vehicle|car|auto|service|maintenance|repair|work|order|visit|full|complete|my|your|our|past|previous) )*(?:histor(?:y|ies)|records?|log|report|summary|statement|inquiry|overview)(?: (?:histor(?:y|ies)|records?|log|report|summary|inquiry|overview))*\W*$",
        "i",
    )
});
/// 'SERVICE HISTORY' stands next to the name of the shop, in letters that are as large.
fn without_titles(lines: &[Line]) -> Vec<Line> {
    let rows: Vec<_> = lines
        .iter()
        .filter_map(|l| {
            let own: Vec<_> = l.cells.iter().filter(|c| !TITLE.test(&c.text)).collect();
            if own.is_empty() {
                return None;
            }
            let text = own.iter().map(|c| c.text.as_str()).collect::<Vec<_>>().join("\t");
            let pieces = l.pieces.iter().filter(|p| own.iter().any(|c| p.x + p.width / 2. > c.left && p.x + p.width / 2. < c.right)).cloned().collect();
            Some(RowOnPaper { page: l.page, text, pieces }.into())
        })
        .collect();
    lines_of(&rows)
}
static SHOPS: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "repair order history",
        "repair orders",
        "invoice",
        "invoices",
        "customer",
        "customer history",
        "work order",
        "work orders",
        "ro history",
        "your service history",
        "our records",
    ])
});
static NUMBERED: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*(?:r[./]?o\.?|repair order|invoice|inv|work order|w[./]?o\.?|ticket)\b", "i"));

struct Wish {
    at: usize,
    cells: Vec<String>,
}
/// What is still to do, below its heading. A long wish can take two lines.
fn wishes_from(all: &[Line]) -> Vec<Wish> {
    let Some((heading, lines)) = all.split_first() else { return vec![] };
    let mut wishes: Vec<Wish> = vec![];
    let wide = lines.iter().map(|l| len(&l.text)).max().unwrap_or(0).max(60) as f64;
    for l in lines {
        if let Some(last) = wishes.last_mut().filter(|w| is_cut(&w.cells.join(" "), &l.text, wide)) {
            last.cells.push(l.text.clone())
        } else {
            wishes.push(Wish { at: l.at, cells: l.cells.iter().map(|c| c.text.clone()).collect() })
        }
    }
    if let Some(c) = heading.cells.first() {
        wishes.insert(0, Wish { at: heading.at, cells: vec![c.text.clone()] })
    }
    wishes
}
/// 'due at 97,000 mi' and 'by May 2027'
static DUE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:(?:due|at|by|before|on|around|about)\b:? *)+", "i"));
/// A plan with a day, a mileage or a price, in the columns that the visits have. `null` if there are none for it.
fn plan_in(cells: &[String], fields: &Fields) -> Option<Vec<String>> {
    let mut plan: IndexMap<Field, String> = IndexMap::new();
    for cell in cells {
        let bare = DUE.replace(cell, "");
        let text = if day_of(&bare).is_some() || stand_in(&bare).is_some() { bare.as_ref() } else { cell.as_str() };
        let stand = stand_in(text);
        let field = if day_of(text).is_some() {
            Field::Day
        } else if stand.is_some() {
            Field::Odometer
        } else if is_money(text) {
            Field::Cost
        } else {
            Field::What
        };
        if plan.contains_key(&field) && field != Field::What {
            return None;
        }
        let value = stand.as_deref().unwrap_or(text);
        let words = plan.entry(field).or_default();
        if !words.is_empty() && !value.is_empty() {
            words.push(' ')
        }
        words.push_str(value)
    }
    if plan.len() < 2 || !plan.contains_key(&Field::What) || plan.keys().any(|&k| !fields.values().any(|&f| f == Some(k))) {
        return None;
    }
    Some(fields.values().map(|f| f.and_then(|k| plan.shift_remove(&k)).unwrap_or_default()).collect())
}

// Tables

fn visits_in_table(columns: &[Column], borders: &[f64], blocks: &[Block]) -> Vec<Visit> {
    let read: Vec<Vec<_>> =
        blocks.iter().map(|b| b.lines.iter().enumerate().map(|(i, l)| (i > 0 && TOTAL.test(&l.text), bits_of(l, borders))).collect()).collect();
    let mut used = vec![];
    let mut wide = vec![];
    for (index, column) in columns.iter().enumerate() {
        let cells: Vec<_> = read.iter().flatten().filter_map(|(_, bits)| bits.get(index)).map(|b| b.text.as_str()).filter(|s| !s.is_empty()).collect();
        used.push(is_useful(column, &cells));
        wide.push(cells.iter().map(|s| len(s)).max().unwrap_or(0) as f64)
    }
    let at_cost = columns.iter().position(|c| c.field == Some(Field::Cost));
    read.iter()
        .zip(blocks)
        .map(|(lines, block)| {
            let mut visit = Visit::new();
            let mut parts = vec![];
            let told: Vec<_> =
                lines.iter().filter(|(total, _)| !*total).map(|(_, bits)| (bits, bits.iter().find(|b| KIND.test(&b.text)).map(|b| b.text.as_str()))).collect();
            for (index, column) in columns.iter().enumerate() {
                if !used[index] {
                    continue;
                }
                let filled: Vec<_> = told.iter().filter_map(|(bits, kind)| Some((bits.get(index).filter(|b| !b.text.is_empty())?, *kind))).collect();
                let first = filled.first().map(|p| p.0);
                let field = column.field;
                let value = if Some(index) == at_cost {
                    let amounts: Vec<_> = filled.iter().map(|v| v.0.clone()).collect();
                    let totals: Vec<_> =
                        lines.iter().filter(|(total, _)| *total).filter_map(|(_, all)| all.iter().rfind(|b| is_money(&b.text)).cloned()).collect();
                    cost_of(&amounts, &totals)
                } else if matches!(field, Some(Field::Shop | Field::Station)) {
                    shop_from(&filled.iter().map(|v| v.0.clone()).collect::<Vec<_>>())
                } else if field == Some(Field::Detail) {
                    Bit { text: filled.iter().map(|v| v.0.text.as_str()).collect::<Vec<_>>().join(" "), sure: 1. }
                } else if field
                    .map_or_else(|| filled.iter().any(|v| is_words(&v.0.text)), |f| matches!(f, Field::What | Field::Notes | Field::Kind | Field::Parts))
                {
                    let mut items = vec![];
                    for &(bit, kind) in &filled {
                        if is_part(&bit.text, kind) { parts.push(bit.clone()) } else { items.push(bit.clone()) }
                    }
                    items_from(&items, wide[index])
                } else {
                    first.cloned().unwrap_or_else(empty_bit)
                };
                let value = if let (Some(day), Some(bit)) = (&block.day, first)
                    && column_at(borders, (day.left + day.right) / 2.) == index
                {
                    Bit { text: in_full(&bit.text, day), sure: bit.sure }
                } else {
                    value
                };
                visit.insert(column.text.clone(), value);
            }
            if !parts.is_empty() {
                visit.insert("Parts".into(), parts_from(&parts));
            }
            visit
        })
        .collect()
}
static CODE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^[A-Z\d*#./-]{1,8}(?: [A-Z\d*#./-]{1,6})?$", ""));
/// 'Tread (32nds)' above '11', and 'Result' above 'PASS'
static MEASURE: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:tread|depth|psi|pressure|mm|32nds?|volts?|qts?|quarts?|results?)\b", "i"));
/// A company with many cars has a number of its own for each order.
static PURCHASE: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*(?:p[./]?o\.?|purchase order)\W*(?:#|no\.?|number)?\W*$", "i"));
/// Shops number everything. Of all that, only the number of the invoice or of the order helps to find a paper again.
fn is_useful(column: &Column, cells: &[&str]) -> bool {
    let share = |is: &dyn Fn(&str) -> bool| cells.iter().filter(|s| is(s)).count() as f64 / cells.len() as f64;
    let field = column.field;
    let text = &column.text;
    if cells.is_empty() || share(&|s| KIND.test(s)) > 0.5 {
        return false;
    }
    if field.is_none() && (share(&is_money) > 0.3 || names_thing(text) || MEASURE.test(text) || PURCHASE.test(text)) {
        return true;
    }
    if matches!(field, None | Some(Field::By | Field::Kind | Field::Status | Field::Shop)) {
        return share(&|s| re!(r"^\W*\w{1,2}\W*$").test(s) && !is_owner(s)) < 0.5
            && (share(&|s| CODE.test(s) && !is_owner(s)) < 0.7 || share(&|s| re!(r"\d").test(s)) < 0.1 && field.is_some());
    }
    field != Some(Field::Detail) || NUMBERED.test(text) || PURCHASE.test(text) || MEASURE.test(text) || share(&|s| CODE.test(s)) < 0.7
}

// Lists without headings

static LABEL: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^([A-Za-z][A-Za-z #./&]{0,22}?) ?[:#] ?(\S.*)$", ""));
/// 'Invoice 118-20441'
static NUMBER_OF: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^((?:invoice|inv|repair order|r[./]?o|work order|w[./]?o|ticket|receipt|order)(?: (?:no|number))?)\.? (?=\S*\d\S*$)(\S+)$", "i")
});
/// 'Opened 03/02/24'
static ON: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^([A-Za-z][A-Za-z ]{1,20}?) (?=\S*\d)([A-Za-z]{0,9}\.? ?[\d/., -]{4,12})$", ""));
/// 'Total $186.20'
static PAID: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^([A-Za-z][A-Za-z .]{2,20}?)[ :=]*(\p{Sc} ?[\d,]+(?:\.\d\d)?|[\d,]+\.\d\d)$", "u"));
static TIME: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*\d{1,2}:\d\d(?::\d\d)?(?: ?[ap]\.?m\.?)?\W*$", "i"));
/// What an app has around its list says nothing about a visit.
static AROUND: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^\W*(?:visit|service|completed?|paid|closed|done|view(?: \w+)?|(?:see )?(?:more |all )?details|receipt|download|print(?:ed)?|invoice|(?:service|maintenance|repair|vehicle) (?:history|log|records?)|»|›|>)\W*$",
        "i",
    )
});
/// 'Advisor 411'
static STAFF: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^\W*(?:(?:service )?(?:advis[eo]r|tech(?:nician)?|writer)|cashier|clerk|bay|stall|hat|tag|operator)\W*(?:#|no\.?)?\W*\d{1,6}\W*$", "i")
});
static NO_CHARGE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*(?:free|no (?:charge|cost)|n\/c)\W*$", "i"));
type Position = (isize, usize);
fn day_index(block: &Block) -> isize {
    block.lines.iter().position(|l| block.day.as_ref().is_some_and(|day| day.line == *l)).map_or(-1, |i| i as isize)
}

fn visits_on_cards(blocks: &[Block]) -> Vec<Visit> {
    // Where most visits have the name of a shop, the others have one as well.
    let mut places: IndexMap<Position, usize> = IndexMap::new();
    for block in blocks {
        let day_at = day_index(block);
        for (at, line) in block.lines.iter().enumerate() {
            let day = block.day.as_ref().filter(|d| d.line == *line);
            for (index, bit) in parts_of(line, day).iter().enumerate() {
                if is_shop_name(&bit.text) {
                    *places.entry((at as isize - day_at, index)).or_default() += 1
                }
            }
        }
    }
    let shop_at = places.into_iter().min_by_key(|(_, n)| std::cmp::Reverse(*n)).filter(|(_, n)| n * 3 >= blocks.len()).map(|v| v.0);
    blocks.iter().map(|block| visit_on_card(block, shop_at)).collect()
}

fn empty_bit() -> Bit {
    Bit { text: String::new(), sure: 1. }
}
fn visit_on_card(block: &Block, shop_at: Option<Position>) -> Visit {
    let mut visit = Visit::new();
    let (mut items, mut parts, mut amounts, mut totals) = (vec![], vec![], vec![], vec![]);
    let day = block.day.as_ref();
    let date = day.map_or_else(empty_bit, |d| Bit { text: in_full(slice(&d.line.text, d.from as isize, Some(d.to as isize)), d), sure: clearness(&d.place) });
    visit.insert("Date".into(), date);
    let mut set = |head: &str, bit: Bit| {
        visit.entry(head.into()).or_insert(bit);
    };
    let day_at = day_index(block);
    for (at, line) in block.lines.iter().enumerate() {
        let pieces = parts_of(line, day.filter(|_| at as isize == day_at));
        let kind = pieces.iter().find(|b| KIND.test(&b.text)).map(|b| b.text.as_str());
        let is_total = TOTAL.test(&line.text);
        let named = pieces.iter().map(|b| b.text.as_str()).filter(|s| re!(r"\S \S").test(s) && is_work(s)).collect::<Vec<_>>().join("; ");
        for (index, bit) in pieces.iter().enumerate() {
            let text = &bit.text;
            let found = [&LABEL, &NUMBER_OF, &ON, &PAID].iter().find_map(|r| r.exec(text));
            let (label, value) = found.as_ref().map_or(("", ""), |m| (m.or(1), m.or(2)));
            let field = if label.is_empty() { None } else { head_of(label).means.first().copied() };
            if [&KIND, &TIME, &AROUND, &STAFF].iter().any(|r| r.test(text)) || is_address(text) {
                continue;
            }
            let stand = if field == Some(Field::Odometer) { Some(value.to_owned()) } else { stand_in(text) };
            let with = |text: String| Bit { text, sure: bit.sure };
            if let Some(stand) = stand.filter(|s| !s.is_empty()) {
                set("Mileage", with(stand))
            } else if is_money(text) || NO_CHARGE.test(text) {
                if is_total { totals.push(bit.clone()) } else { amounts.push(bit.clone()) }
            } else if field == Some(Field::Cost) && is_money(value) {
                totals.push(with(value.into()))
            } else if field.is_some_and(|f| if f == Field::Day { is_day(value) } else { !matches!(f, Field::What | Field::Notes) }) {
                set(if re!(r"^date$", "i").test(label) { "Other date" } else { label }, with(value.into()))
            } else if is_owner(text) {
                set("By", bit.clone())
            } else if is_reporter(text) {
                set("Source", bit.clone())
            } else if kind.is_none() && (is_shop_name(text) || (shop_at == Some((at as isize - day_at, index)) && is_name(text))) {
                set("Shop", with(name_of(&without_town(text))))
            } else if is_whole_car(text) {
                set("Vehicle", with(without_trim(text)))
            } else if re!(r"[A-Za-z]{2}").test(text) && !is_short_for(text, &named) {
                if is_part(text, kind) { parts.push(bit.clone()) } else { items.push(bit.clone()) }
            }
        }
    }
    let cost = cost_of(&amounts, &totals);
    if !items.is_empty() {
        visit.insert("Description".into(), items_from(&items, f64::INFINITY));
    }
    if !parts.is_empty() {
        visit.insert("Parts".into(), parts_from(&parts));
    }
    if !cost.text.is_empty() {
        visit.insert("Total".into(), cost);
    }
    visit
}
fn is_day(text: &str) -> bool {
    day_of(text).is_some_and(|d| d.date.is_some() || d.pair.is_some())
}
/// Shops have a short name for each of their jobs: 'BRKF' next to 'Replace front brake pads', and 'LOF' next to 'Lube, oil and filter'
fn is_short_for(text: &str, named: &str) -> bool {
    if named.is_empty() || !re!(r"^[A-Z\d]{2,6}$").test(text) {
        return false;
    }
    if named.to_uppercase().contains(text) {
        return true;
    }
    if is_work(text) {
        return false;
    }
    let jobs = work_in(named).jobs;
    work_in(text).jobs.iter().all(|j| jobs.contains(j))
}
fn is_whole_car(text: &str) -> bool {
    let car = read_name(text);
    car.year.is_some() && car.make.is_some() && !car.model.is_empty() && len(text) < 50
}

/// 'Date of service: ' or 'Closed ' before the day. Every letter stays where it is, because that tells how well it was read.
fn without_label(before: &str) -> String {
    let found = re!(r"(?:^|\t)([^\t:]{0,24}?)(:?) ?$").exec(before);
    let (all, words, colon) = found.as_ref().map_or(("", "", ""), |m| (m.all(), m.or(1), m.or(2)));
    let is_label = head_of(words).means.contains(&Field::Day) || AROUND.test(words) || (!colon.is_empty() && !is_work(words) && work_in(words).jobs.is_empty());
    if is_label && !all.is_empty() {
        format!("{}\t{}", &before[..before.len() - all.len()], " ".repeat(len(all) - 1))
    } else {
        re!(r"\bon $", "i").replace(before, "\t  ").into_owned()
    }
}

/// What stands between its tabs and dots, and before each new label. The day is known already.
fn parts_of(line: &Line, day: Option<&Spot>) -> Vec<Bit> {
    let text = if let Some(d) = day {
        let before = without_label(slice(&line.text, 0, Some(d.from as isize)));
        format!("{before}\t{}{}", " ".repeat(d.to.saturating_sub(d.from).saturating_sub(1)), slice(&line.text, d.to as isize, None))
    } else {
        line.text.clone()
    };
    let mut from = 0;
    // 'On 3/14/2024 at 131,220 miles we changed the oil'
    let text = re!(r"((?:^|\t)\s*(?:at|@) [\d,.]+ ?(?:miles|mi|kms?|k)\b,?) ", "i").replace(&text, "$1\t");
    re!(r"(\t| +[·•|–—] +|[·•|]|(?<=\S) +(?=[A-Z][A-Za-z #.]{1,20}: ))")
        .split_with(&text)
        .into_iter()
        .enumerate()
        .filter_map(|(i, part)| {
            let part = part?;
            let start = from;
            from += len(part);
            if i % 2 == 1 || trim(part).is_empty() {
                return None;
            }
            let here = place(line, start, from);
            Some(Bit { text: trim(part).into(), sure: if is_words(part) { legibility(&here) } else { clearness(&here) } })
        })
        .collect()
}

// What both have in common

/// '3/14' below the heading '2021', or '14' below 'March 2021'
fn in_full(text: &str, day: &Spot) -> String {
    let clear = text.replacen(slice(&day.line.text, day.from as isize, Some(day.to as isize)), &day_at(&day.place), 1);
    if day.is_number == Some(true) {
        day.value.clone()
    } else if let Some(year) = day.year.filter(|&y| y != 0.) {
        let sep = re!(r"\d([/.-])\d").exec(&clear).and_then(|m| m.get(1)).unwrap_or(" ");
        format!("{}{sep}{}", re!(r"\W+$").replace(&clear, ""), Num(year))
    } else {
        clear
    }
}

/// Whether a line of an invoice is about the work or about a part.
static KIND: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*(?:labou?r|lbr|parts?|prt|sublet|materials?)\W*$", "i"));
fn is_item(line: &Line) -> bool {
    line.cells.iter().any(|c| KIND.test(&c.text))
}
fn is_done(text: &str) -> bool {
    re!(r"\b(?:topped|installed|replaced|flush(?:ed)?|changed|added|serviced|performed|recharged?)\b", "i").test(text)
}
fn is_part(text: &str, kind: Option<&str>) -> bool {
    re!(r"^\W*(?:part|prt|material)", "i").test(kind.unwrap_or_default()) && !is_done(text)
}
/// Lines that only say where a part of the price comes from.
fn is_fee(text: &str) -> bool {
    re!(r"[a-z]+", "g").all(&text.to_lowercase()).all(|m| FEES.contains(&m.all()))
}
const FEES: &[&str] = &[
    "ro",
    "grand",
    "invoice",
    "shop",
    "supplies",
    "sales",
    "tax",
    "taxes",
    "discount",
    "discounts",
    "coupon",
    "coupons",
    "hazmat",
    "hazardous",
    "waste",
    "environmental",
    "disposal",
    "fee",
    "fees",
    "core",
    "charge",
    "charges",
    "returned",
    "return",
    "deposit",
    "misc",
    "miscellaneous",
    "total",
    "labor",
    "labour",
    "parts",
    "subtotal",
    "sum",
    "due",
    "paid",
    "cash",
    "card",
    "visa",
    "and",
];

/// The total, or the sum of all amounts if there is none.
fn cost_of(amounts: &[Bit], totals: &[Bit]) -> Bit {
    let value = |b: &Bit| amount_of(&b.text, false).map(|a| a.value);
    let values: Vec<_> = amounts.iter().map(|b| value(b).unwrap_or(0.)).collect();
    let sum = round(values.iter().sum::<f64>() * 100.) / 100.;
    // On a tilted photo, the total of the next visit can get in between.
    if let Some(total) = totals.iter().find(|b| value(b) == Some(sum)).or_else(|| totals.last()) {
        let paid = value(total);
        if totals.iter().any(|b| value(b) != paid) && paid != Some(sum) {
            return Bit { text: total.text.clone(), sure: 0.7 };
        }
        // Tax and fees make it more, but nothing makes it less unless there is a discount.
        let sure = if amounts.len() > 1 && values.iter().all(|&v| v >= 0.) && sum > paid.unwrap_or(0.) + 0.005 { 0.7f64.min(total.sure) } else { total.sure };
        return Bit { text: total.text.clone(), sure };
    }
    if amounts.len() < 2 {
        return amounts.first().cloned().unwrap_or_else(empty_bit);
    }
    if amounts.len() > 2 && (sum - 2. * values[values.len() - 1]).abs() < 0.005 {
        return amounts[amounts.len() - 1].clone();
    }
    Bit { text: to_fixed(sum, 2), sure: amounts.iter().map(|b| b.sure).fold(0.7, f64::min) }
}

/// Their names can take two lines, and the address follows.
fn shop_from(bits: &[Bit]) -> Bit {
    let end = bits.iter().position(|b| is_address(&b.text)).filter(|&i| i >= 1).unwrap_or(bits.len());
    let own = &bits[..end];
    let name = own.iter().map(|b| b.text.as_str()).collect::<IndexSet<_>>().into_iter().collect::<Vec<_>>().join(" ");
    Bit { text: name_of(&without_town(&name)), sure: own.iter().map(|b| b.sure).fold(1., f64::min) }
}
/// '4040610 Battery replacement'
static OPERATION: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^\d{5,8} +(?=[A-Za-z]{3})(?!(?:miles?|kms?|kilomet\w+|hours?)\b)", "i"));
static COURTESY: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:courtesy|complimentary|free) (?:car )?(?:wash|vacuum)\b", "i"));
static BULLET: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^[\s•·*▪◦‣+–—-]+(?=\S)", ""));

/// Whether a text goes on in the next line, because there was no more room.
fn is_cut(text: &str, next: &str, wide: f64) -> bool {
    if BULLET.test(next) {
        return false;
    }
    re!(r"(?:[,+&/–—-]|\b(?:and|with|of|for|the|to|in|on|a|at|incl|w\/))$", "i").test(text) || (re!(r"^[a-z(]").test(next) && len(text) as f64 > 0.75 * wide)
}

/// All items of a visit, with a semicolon between those that have a line of their own.
fn items_from(bits: &[Bit], wide: f64) -> Bit {
    let mut items: Vec<String> = vec![];
    for (i, bit) in bits.iter().enumerate() {
        if i > 0 && is_cut(&bits[i - 1].text, &bit.text, wide) {
            let previous = items.pop().unwrap_or_default();
            items.push(trim(&format!("{previous} {}", bit.text)).to_owned());
        } else {
            items.push(bit.text.clone())
        }
    }
    let told: Vec<_> = items
        .iter()
        .map(|item| sentence_of(&OPERATION.replace(&BULLET.replace(item, ""), "")))
        .filter(|s| !s.is_empty() && !is_fee(s) && (items.len() == 1 || !COURTESY.test(s)))
        .collect();
    Bit { text: told.join("; "), sure: bits.iter().map(|b| b.sure).fold(1., f64::min) }
}
fn parts_from(bits: &[Bit]) -> Bit {
    let told: Vec<_> = bits.iter().filter(|b| !is_fee(&b.text)).collect();
    Bit { text: told.iter().map(|b| sentence_of(&b.text)).collect::<Vec<_>>().join(", "), sure: told.iter().map(|b| b.sure).fold(1., f64::min) }
}

bridge! {
    "gridOf" => |given| say(grid_of(&given.get::<Vec<Section>>(0)?, &given.get::<Vec<Line>>(1)?, &given.get(2)?)),
    "READABLE" => |given| say(READABLE),
    "blurredIn" => |given| say_set(blurred_in(&given.get::<Vec<Line>>(0)?)),
}
