//! Tells a list of many visits from a paper about a single one, which can have just as many days on it.
use super::{
    history_beside::{is_remark, wishes_on},
    history_heads::{Bit, Column, bits_of, borders_of, column_at, headings_at, headings_in, is_across, is_words},
    history_words::{is_money, is_owner, is_shop_name, stand_in},
    paper::About,
    table_blocks::DITTO,
    table_days::{Day, day_of, month_in},
    table_groups::group_by,
    table_heads::{Field, head_of},
    table_items::year_in,
    table_work::is_work,
    visit_day::days_in,
    visit_lines::{Line, Place, place, says, x_of},
};
use crate::sort::InOrder;
use crate::{
    days::days_between,
    js::{
        Re,
        num::number,
        text::{len, locale_compare, slice},
    },
    name::read_name,
    same::Same,
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::{
    collections::{BTreeSet, HashSet},
    ops::Deref,
    sync::LazyLock,
};

/// What a list says about one day: the line with the day, and those that belong to it.
#[skip_serializing_none]
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Block {
    /// Missing if there is one that nobody could read.
    pub day: Option<Spot>,
    pub lines: Vec<Line>,
}
pub type Spot = Same<DaySpot>;
#[skip_serializing_none]
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DaySpot {
    #[serde(flatten)]
    pub place: Place,
    /// '2019-02-09', or only '2019-02'
    pub value: String,
    /// From a heading above it, because the day itself has none.
    pub year: Option<f64>,
    /// Only its number stands there, and the month above it.
    pub is_number: Option<bool>,
    pub left: f64,
    pub right: f64,
    /// What the words next to it say, from 5 for the day of a visit down to 0 for one that is only due.
    pub rank: f64,
}
impl Deref for DaySpot {
    type Target = Place;
    fn deref(&self) -> &Place {
        &self.place
    }
}
/// It is next to words such as 'next', 'due' or 'printed', or hasn't come yet.
fn is_other(s: &Spot) -> bool {
    s.rank <= 1.
}
/// When the car came in, or was promised. If the paper also says when it was ready, that is the day.
fn is_before(s: &Spot) -> bool {
    s.rank < 2.
}

/// A part of a page whose columns stay the same.
#[derive(Clone, Debug, PartialEq, Default, Serialize, Deserialize)]
pub struct Section {
    /// Empty if it has no headings.
    pub columns: Vec<Column>,
    pub borders: Vec<f64>,
    pub blocks: Vec<Block>,
    /// Lines between the visits and below them.
    pub others: Vec<Line>,
    /// A list of what is still to do, with its heading.
    pub wishes: Vec<Line>,
}

struct Page {
    page: Vec<Line>,
    wishes: Vec<Line>,
    own: Vec<Spot>,
    top: Vec<Line>,
    tables: Vec<Section>,
}

/// The visits of a list. Nothing if the paper is about one visit, or about something else.
pub fn sections_of(lines: &[Line], about: &About) -> Option<Vec<Section>> {
    let periods = periods_in(lines);
    let spots = spots_of(lines, &periods, about);
    let dated = spots.iter().map(|s| s.line.clone()).collect::<Vec<_>>();
    let mut wished = HashSet::new();
    let pages = pages_of(lines, &spots)
        .into_iter()
        .map(|all| {
            let wishes = wishes_on(&all, &dated);
            wished.extend(wishes.iter().map(|l| l.at));
            let page = all.into_iter().filter(|l| !wished.contains(&l.at)).collect::<Vec<_>>();
            let within = page.iter().map(|l| l.at).collect::<HashSet<_>>();
            let own = spots.iter().filter(|s| within.contains(&s.line.at)).cloned().collect::<Vec<_>>();
            let (top, tables) = tables_on(&page);
            let tables = sections_in(tables, &own, &periods);
            Page { page, wishes, own, top, tables }
        })
        .collect::<Vec<_>>();
    let lead = lead_of(&pages);
    let mut sections: Vec<Section> = vec![];
    for (index, p) in pages.iter().enumerate() {
        let before = pages[..index].iter().rev().find_map(|p| p.tables.last());
        // Only one page may have headings, or only one where they could be read.
        let like = before.or_else(|| pages[index + 1..].iter().find_map(|p| p.tables.first()));
        let section = if !p.tables.is_empty() {
            before.and_then(|b| rest_of(b, &p.top, &p.own, &periods))
        } else {
            like.and_then(|l| going_on(l, &p.page, &p.own, &periods)).or_else(|| list_of(&p.page, &p.own, lead, &periods))
        };
        let start = sections.len();
        sections.extend(section);
        sections.extend(p.tables.iter().cloned());
        if let Some(first) = p.wishes.first() {
            let index = sections[start..]
                .iter()
                .rposition(|s| s.blocks.first().and_then(|b| b.lines.first()).is_some_and(|l| l.at < first.at))
                .map_or(start, |i| i + start);
            let at = index.min(sections.len().saturating_sub(1));
            if let Some(s) = sections.get_mut(at) {
                s.wishes.extend_from_slice(&p.wishes)
            }
        }
    }
    for s in &mut sections {
        end_above_paid(s)
    }
    for i in 1..sections.len() {
        let (before, current) = sections.split_at_mut(i);
        go_on_above(&mut current[0], &mut before[i - 1], lines)
    }
    let relevant = lines.iter().filter(|l| !wished.contains(&l.at)).cloned().collect::<Vec<_>>();
    let spots = spots.into_iter().filter(|s| !wished.contains(&s.line.at)).collect::<Vec<_>>();
    is_list(&sections, &relevant, &spots).then_some(sections)
}

/// What stands below headings without any days is about no visit.
fn sections_in(tables: Vec<Table>, spots: &[Spot], periods: &[Period]) -> Vec<Section> {
    let mut sections = vec![];
    for table in tables {
        if let Some(section) = table_of(&table, spots, periods) {
            sections.push(section)
        } else if let Some(last) = sections.last_mut() {
            last.others.extend(table.lines)
        }
    }
    sections
}

/// The pages. If a paper has the visits of several cars below each other, what is about one car is like a page of its own.
fn pages_of(lines: &[Line], spots: &[Spot]) -> Vec<Vec<Line>> {
    let dated = spots.iter().map(|s| s.line.at).collect::<HashSet<_>>();
    let cars = lines
        .iter()
        .filter_map(|line| {
            if dated.contains(&line.at) || len(&line.text) >= 100 || MONEY.test(&line.text) {
                return None;
            }
            let car = read_name(&re!(r"^(?:vehicle|car|unit)\W+", "i").replace(&line.cells.first()?.text, ""));
            let model = re!(r"^\S*").exec(&car.model)?;
            (!car.model.is_empty()).then_some((line.at, format!("{} {} {}", car.year?, car.make?, model.all())))
        })
        .collect::<Vec<_>>();
    // An app can say with each visit which car it was.
    let is_above = cars.iter().map(|(_, name)| name).collect::<HashSet<_>>().len() > 1
        && (cars.len() * 2 <= dated.len() || cars.iter().all(|(at, _)| lines.iter().skip(at + 1).take(3).any(|l| headings_in(l).is_some())));
    let mut number = 0;
    group_by(lines.iter().cloned(), |l, _| {
        if is_above && cars.iter().any(|(at, _)| *at == l.at) {
            number += 1
        }
        (l.page.to_bits(), number)
    })
    .into_values()
    .collect()
}

/// What only the last visit has is about the whole paper: 'Paid by cash. Thank you!'
fn end_above_paid(section: &mut Section) {
    let Some((last, earlier)) = section.blocks.split_last_mut() else { return };
    if let Some((end, _)) = last.lines.iter().enumerate().skip(1).find(|(_, l)| is_paid(l))
        && !earlier.iter().any(|b| b.lines.iter().any(is_paid))
    {
        section.others.extend(last.lines.drain(end..))
    }
}

/// A visit at the end of a page can go on at the top of the next one.
fn go_on_above(section: &mut Section, before: &mut Section, lines: &[Line]) {
    let Some(last) = before.blocks.last_mut() else { return };
    let Some(first) = section.blocks.first().and_then(|b| b.lines.first()) else { return };
    let Some(top) = last.lines.first() else { return };
    if first.page == top.page {
        return;
    }
    let seen = lines.iter().filter(|l| l.page == top.page).map(|l| &l.text).collect::<HashSet<_>>();
    let above = lines.iter().take(first.at).filter(|l| l.page == first.page).collect::<Vec<_>>();
    let from = above
        .iter()
        .rposition(|l| !(is_work(&l.text) || MONEY.test(&l.text)) || seen.contains(&l.text) || FOOT.test(&l.text) || headings_in(l).is_some())
        .map_or(0, |i| i + 1);
    let own = &above[from..];
    section.others.retain(|l| !own.contains(&l));
    // On a photo, the columns of the next page stand somewhere else.
    for &line in own {
        if section.columns.len() != before.columns.len() {
            last.lines.push(line.clone());
            continue;
        }
        last.lines.push(line.with(|l| {
            for piece in &mut l.pieces {
                let at = column_at(&section.borders, piece.x + piece.width / 2.);
                *piece = piece.with(|p| p.x = p.x + before.columns.get(at).map_or(0., |c| c.left) - section.columns.get(at).map_or(0., |c| c.left))
            }
        }))
    }
}
static MONEY: LazyLock<Re> = LazyLock::new(|| Re::new(r"\d[.,]\d\d(?!\d)", ""));

/// A year or a month that stands above the lines about it, as a heading of its own.
struct Period {
    line: Line,
    year: f64,
    month: Option<f64>,
}
fn period_above<'a>(line: &Line, periods: &'a [Period]) -> Option<&'a Period> {
    periods.iter().rev().find(|p| p.line.at < line.at)
}
fn is_period(line: &Line, periods: &[Period]) -> bool {
    line.cells.len() == 1 && periods.iter().any(|p| p.line == *line)
}

fn periods_in(lines: &[Line]) -> Vec<Period> {
    // On a crooked photo, they can stand in one line with the words beside them.
    let beside =
        lines.iter().filter(|l| l.cells.len() > 1 && re!(r"^(?:19|20)\d\d$").test(&l.cells[0].text) && day_of(&l.cells[1].text).is_none()).collect::<Vec<_>>();
    let group = beside.iter().map(|l| &l.cells[0].text).collect::<HashSet<_>>().len() > 1
        && beside.iter().all(|l| (l.cells[0].left - beside[0].cells[0].left).abs() < 0.02);
    let mut years = lines
        .iter()
        .filter(|l| l.cells.len() == 1 && year_in(&l.text).is_some() || group && beside.contains(l))
        .filter_map(|l| Some(Period { line: l.clone(), year: year_in(&l.cells.first()?.text)?, month: None }))
        .collect::<Vec<_>>();
    let months = lines
        .iter()
        .filter(|l| l.cells.len() <= 1)
        .filter_map(|l| {
            let day = day_of(&l.text);
            let month = match day {
                Some(d) if d.date.is_none() && d.pair.is_none() => d.month,
                _ => month_in(&l.text),
            }?;
            let year = day.and_then(|d| d.year).or_else(|| period_above(l, &years).map(|p| p.year))?;
            Some(Period { line: l.clone(), year, month: Some(month) })
        })
        .collect::<Vec<_>>();
    // Without numbers below it, a month is the day of a visit by itself.
    let days =
        lines.iter().filter_map(|l| day_below(&l.cells.first()?.text, period_above(l, &months))).filter(|d| d.is_number).map(|d| d.value).collect::<Vec<_>>();
    if days.iter().map(|d| slice(d, 0, Some(7))).collect::<HashSet<_>>().len() > 1 && is_steady(&days, false) {
        years.extend(months);
        years.order_by_key(|p| p.line.at)
    }
    years
}

/// '14' or 'Sat 14'
static NUMBER_ONLY: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*[.,]? )?(\d{1,2})(?:st|nd|rd|th|\.)?$", "i"));

/// A day as it stands there. If that is none, its numbers are what they look like: '4/Z/2020' on a photo is '4/2/2020'.
pub fn day_at(p: &Place) -> String {
    let text = slice(&p.line.text, p.from as isize, Some(p.to as isize));
    if day_of(text).is_some() { text } else { slice(&p.line.digits, p.from as isize, Some(p.to as isize)) }.into()
}
struct Written {
    value: String,
    year: Option<f64>,
    is_number: bool,
}
/// What a day leaves out, the heading above it says: the year of '3/14', and the month of '14'.
fn day_below(text: &str, period: Option<&Period>) -> Option<Written> {
    if let Some(day) = day_of(text)
        && (day.month.is_some() || day.year.is_some() || day.pair.is_some())
    {
        let year = period.map(|p| p.year);
        return Some(Written { value: written_of(day, year), year: if day.year.is_some() { None } else { year }, is_number: false });
    }
    let period = period?;
    let month = period.month?;
    let date = number(NUMBER_ONLY.exec(text)?.or(1));
    (1.0..=31.).contains(&date).then(|| Written {
        value: written_of(Day { month: Some(month), date: Some(date), ..Default::default() }, Some(period.year)),
        is_number: true,
        year: None,
    })
}
fn spot(p: Place, d: Written, rank: f64) -> Spot {
    DaySpot { left: x_of(&p.line, p.from), right: x_of(&p.line, p.to), place: p, value: d.value, year: d.year, is_number: d.is_number.then_some(true), rank }
        .into()
}
fn spots_of(lines: &[Line], periods: &[Period], about: &About) -> Vec<Spot> {
    let mut spots = days_in(lines, about)
        .into_iter()
        .map(|d| spot(d.place.clone(), Written { value: d.value.clone(), year: None, is_number: false }, d.rank))
        .collect::<Vec<_>>();
    let seen = spots.iter().map(|s| s.line.at).collect::<HashSet<_>>();
    // 'Oct 2021' is enough for a list, and so is '3/14' below '2021', but not on a receipt.
    for line in lines.iter().filter(|l| !seen.contains(&l.at) && !is_period(l, periods)) {
        for (index, c) in line.cells.iter().take(2).enumerate() {
            let p = place(line, c.from, c.to);
            let text = day_at(&p);
            let Some(d) = day_below(&text, if index == 0 { period_above(line, periods) } else { None }) else { continue };
            if d.is_number || d.year.is_some() || day_of(&text).is_some_and(|day| day.year.is_some() && day.month.is_some() && day.date.is_none()) {
                let rank = if d.value > about.today { 0. } else { UNTOLD };
                spots.push(spot(p, d, rank))
            }
        }
    }
    spots.order_by_key(|s| (s.line.at, s.from));
    spots
}
/// The rank of a day without any words next to it.
const UNTOLD: f64 = 3.;
/// Only good enough to compare days. Which number is the month, all of them tell together.
fn written_of(day: Day, above: Option<f64>) -> String {
    let (first, second) = match day.pair {
        Some([a, b]) if a > 12. => (b, Some(a)),
        Some([a, b]) => (a, Some(b)),
        None => (day.month.unwrap_or(1.), day.date),
    };
    let year = day.year.or(above).map_or_else(|| "0000".to_owned(), |y| y.to_string());
    let mut value = format!("{year}-{first:02}");
    if let Some(d) = second.filter(|d| *d != 0.) {
        value.push_str(&format!("-{d:02}"))
    }
    value
}
pub fn has_year(day: &Spot) -> bool {
    !day.value.starts_with("0000")
}
/// The days right below each other that are the most. Days beside them say when something was ordered or is due again.
fn column_of(spots: &[Spot]) -> Option<Vec<Spot>> {
    let mut columns: Vec<Vec<Spot>> = vec![];
    for spot in spots {
        if let Some(some) = columns.iter_mut().find(|c| is_below(c, spot.left, spot.right)) {
            if some.last().is_none_or(|s| s.line != spot.line) {
                some.push(spot.clone())
            }
        } else {
            columns.push(vec![spot.clone()])
        }
    }
    let possible = columns
        .into_iter()
        .filter(|c| c.iter().filter(|s| is_other(s)).count() * 3 <= c.len())
        .map(|c| {
            let early = c.iter().filter(|s| is_before(s)).count() * 2 > c.len();
            (early, count_of(c.iter()), c)
        })
        .collect::<Vec<_>>();
    let most = possible.iter().map(|(_, n, _)| *n).max()?;
    possible
        .into_iter()
        .filter(|(_, n, _)| *n as f64 >= 0.8 * most as f64)
        .min_by(|a, b| a.0.cmp(&b.0).then(b.1.cmp(&a.1)).then(a.2[0].left.total_cmp(&b.2[0].left)))
        .map(|(_, _, c)| c)
}
fn count_of<'a>(spots: impl Iterator<Item = &'a Spot>) -> usize {
    spots.filter(|s| !is_other(s)).map(|s| &s.value).collect::<HashSet<_>>().len()
}
fn is_below(column: &[Spot], left: f64, right: f64) -> bool {
    let last = &column[column.len().saturating_sub(5)..];
    let from = last.iter().map(|s| s.left).sum::<f64>() / last.len() as f64;
    let to = last.iter().map(|s| s.right).sum::<f64>() / last.len() as f64;
    to.min(right) - from.max(left) > 0.5 * (to - from).min(right - left)
}

struct Table {
    columns: Vec<Column>,
    lines: Vec<Line>,
}
/// Top is what stands above the first headings.
fn tables_on(page: &[Line]) -> (Vec<Line>, Vec<Table>) {
    let mut tables: Vec<Table> = vec![];
    let mut top = vec![];
    let mut next = 0;
    for (index, line) in page.iter().enumerate() {
        if index < next {
            continue;
        }
        let heads = headings_at(page, index).filter(|h| !tables.last().is_some_and(|last| is_going_on(last, line, &h.columns)));
        let above = tables.last_mut().map_or(&mut top, |t| &mut t.lines);
        if let Some(h) = heads {
            if h.from < index {
                above.pop();
            }
            tables.push(Table { columns: h.columns, lines: vec![] });
            next = h.to + 1;
        } else {
            above.push(line.clone())
        }
    }
    (top, tables)
}
/// A name can take two lines, and then 'Group' stands next to 'Recommended maintenance', with nothing below the days.
fn is_going_on(table: &Table, line: &Line, found: &[Column]) -> bool {
    let Some(day) = table.columns.iter().position(|c| c.field == Some(Field::Day)) else { return false };
    let from = table.columns[day].left;
    let to = table.columns.get(day + 1).map_or(1., |c| c.left);
    !table.lines.is_empty() && found.len() < 3 && line.cells.iter().all(|c| c.right < from || c.left > to - 0.02)
}
/// The table of one page can end at the top of the next one, where another one begins below it.
fn rest_of(before: &Section, top: &[Line], spots: &[Spot], periods: &[Period]) -> Option<Section> {
    let from = before.blocks.iter().rev().find_map(|b| b.day.as_ref())?.left;
    let own = spots
        .iter()
        .filter(|s| top.contains(&s.line) && s.from == 0 && (s.left - from).abs() < 0.05 && !TIMED.test(slice(&s.line.text, s.to as isize, None)))
        .cloned()
        .collect::<Vec<_>>();
    going_on(before, top, &own, periods)
}
/// What a browser prints above and below a page: '12/27/26, 10:14 AM'
static TIMED: LazyLock<Re> = LazyLock::new(|| Re::new(r"^,? *\d{1,2}:\d\d", ""));
/// The table of one page goes on in another. On a photo, it can have moved to the side.
fn going_on(section: &Section, page: &[Line], spots: &[Spot], periods: &[Period]) -> Option<Section> {
    let days = column_of(spots)?;
    let before = section.blocks.iter().rev().find_map(|b| b.day.as_ref())?;
    let by = days[0].left - before.left;
    if by.abs() > 0.15 {
        return None;
    }
    let from = page.iter().position(|l| l == &days[0].line)?;
    let columns = section.columns.iter().map(|c| Column { left: c.left + by, right: c.right + by, ..c.clone() }).collect();
    table_of(&Table { columns, lines: page[from..].to_vec() }, spots, periods)
}

/// What was meant to be a day where only days stand: '2-919' or '0ct 2O21'
pub fn is_nearly_day(text: &str) -> bool {
    NEARLY_DAY.test(text) || is_garbled_day(text)
}
/// The same anywhere: 'e2/24/201z'
pub fn is_garbled_day(text: &str) -> bool {
    garbled_in(text).any(|(from, to)| from == 0 && to == len(text))
}
static NEARLY_DAY: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^(?=.*\d)(?:[\dOoQDIl|SBZ][\dOoQDIl|SBZ\s.,/:'’-]{3,9}|[A-Za-z0]{3,9}[.,]? ?[\dOoIl|SB]{1,2}[.,]? ?[\dOoIl|SB'’]{2,5})$", ""));
static GARBLED: LazyLock<Re> = LazyLock::new(|| {
    let sign = r"[\da-z|?]";
    let month = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
    Re::new(
        format!(
            r"(?:(?<![\w.,/-])|(?<=\bdate))(?:{sign}{{1,2}} ?([/.-]) ?{sign}{{1,2}} ?\1 ?{sign}{{2,4}}|{month}\.? ?{sign}{{1,2}}(?:,? ?['’]?{sign}{{2,4}})?)(?![\w/-])"
        ),
        "gi",
    )
});
/// Where something has the form of a day, whether or not anybody can read it. A month needs a number, unless there is nothing else beside it: 'Nov B', but not 'may be'.
fn garbled_in(text: &str) -> impl Iterator<Item = (usize, usize)> + '_ {
    GARBLED
        .all(text)
        .filter(move |m| {
            let sign = m.get(1).is_some();
            m.all().bytes().filter(u8::is_ascii_digit).count() > if sign { 2 } else { 1 }
                || (!sign && re!(r"(?:^|\t)$").test(&text[..m.start()]) && re!(r"^(?:\t|$)").test(&text[m.end()..]))
        })
        .map(move |m| {
            let from = len(&text[..m.start()]);
            (from, from + len(m.all()))
        })
}
static NUMBER: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*\d[\d,. ]*(?: ?(?:mi|miles|km))?\W*$", "i"));
static FOOT: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r"^\W*(?:continued|page \d|end of (?:report|list|history)|(?:report|grand) totals?\b|totals? (?:for|of)\b|\d{1,3}(?:-\d{1,3})?\W*$)", "i")
});
pub static TOTAL: LazyLock<Re> = LazyLock::new(|| Re::new(r"\btotals?\b", "i"));

fn table_of(table: &Table, spots: &[Spot], periods: &[Period]) -> Option<Section> {
    let Table { columns, lines } = table;
    let borders = borders_of(columns, lines);
    let read = lines.iter().map(|l| bits_of(l, &borders)).collect::<Vec<_>>();
    let days_at = (0..columns.len())
        .map(|column| {
            lines
                .iter()
                .zip(&read)
                .map(|(line, bits)| {
                    spots
                        .iter()
                        .find(|s| s.line == *line && column_at(&borders, (s.left + s.right) / 2.) == column)
                        .cloned()
                        .or_else(|| vague_day(line, &bits.get(column)?.text, periods))
                })
                .collect::<Vec<_>>()
        })
        .collect::<Vec<_>>();
    let counts = days_at.iter().map(|ds| count_of(ds.iter().flatten())).collect::<Vec<_>>();
    let named = columns.iter().enumerate().position(|(i, c)| c.field == Some(Field::Day) && counts[i] > 0);
    // The heading can be misread as well.
    let most = columns.iter().enumerate().filter(|(_, c)| matches!(c.field, None | Some(Field::Day))).map(|(i, _)| counts[i]).max().unwrap_or(0);
    let at = named.or_else(|| if most > 1 { counts.iter().position(|&c| c == most) } else { None })?;
    let mut days = days_at.into_iter().nth(at)?;
    for i in 1..days.len() {
        if days[i].is_none()
            && let Some(before) = &days[i - 1]
            && DITTO.test(&read[i][at].text)
        {
            days[i] = Some(before.with(|d| {
                d.place = place(&lines[i], 0, 0);
                d.year = None
            }))
        }
    }
    let stands = columns.iter().position(|c| c.field == Some(Field::Odometer));
    let usual = percentile(lines.windows(2).map(|w| w[1].middle - w[0].middle), 0.9);
    let under = (1..days.len()).filter(|&i| days[i - 1].is_some() && days[i].is_none() && !read[i][at].text.is_empty()).count();
    let dated = days.iter().flatten().count();
    let habit = under as f64 > 0.4 * dated as f64;
    let besides = |bits: &[Bit]| bits.iter().enumerate().filter(|(i, b)| *i != at && !b.text.is_empty()).count();
    // A line of a photo that has as much as the others, except for a day. If many are like that, they go on with what stands above them.
    let full = 3f64.max(percentile(read.iter().enumerate().filter(|(i, _)| days[*i].is_some()).map(|(_, b)| besides(b) as f64), 0.5) - 1.);
    let dayless = (0..lines.len())
        .filter(|&i| lines[i].is_photo && days[i].is_none() && read[i][at].text.is_empty() && besides(&read[i]) as f64 >= full)
        .collect::<HashSet<_>>();
    let rare = dayless.len() * 3 <= dated;
    let mut section = Section { columns: columns.clone(), borders, ..Default::default() };
    if section.columns[at].field != Some(Field::Day) {
        section.columns[at].field = Some(Field::Day);
        section.columns[at].text = "Date".into()
    }
    let mut open = false;
    for (i, day) in days.into_iter().enumerate() {
        let line = &lines[i];
        let bits = &read[i];
        let text = &bits[at].text;
        let lost = rare && dayless.contains(&i)
            || besides(bits) > 1
                && (is_nearly_day(text) || !is_words(text) && stands.is_some_and(|s| re!(r"\d{2}").test(&bits[s].text) && NUMBER.test(&bits[s].text)));
        if day.is_some() || lost {
            section.blocks.push(Block { day, lines: vec![line.clone()] });
            open = true;
            continue;
        }
        let near = i == 0 || line.middle - lines[i - 1].middle < 1.5 * usual;
        open = open
            && near
            && !FOOT.test(&line.text)
            && !is_across(line, &section.borders)
            && (text.is_empty() || habit && !(line.cells.len() == 1 && is_remark(line)));
        if open && let Some(last) = section.blocks.last_mut() { last.lines.push(line.clone()) } else { section.others.push(line.clone()) }
    }
    Some(section)
}
/// '3/14' or 'spring 2019', as people write it in their own lists.
fn vague_day(line: &Line, text: &str, periods: &[Period]) -> Option<Spot> {
    if text.is_empty() || is_period(line, periods) {
        return None;
    }
    let from = line.text.find(text).map_or(0, |i| len(&line.text[..i]));
    let p = place(line, from, from + len(text));
    let d = day_below(&day_at(&p), period_above(line, periods))?;
    Some(spot(p, d, UNTOLD))
}
fn percentile(values: impl Iterator<Item = f64>, share: f64) -> f64 {
    let mut values = values.collect::<Vec<_>>();
    values.order_by(f64::total_cmp);
    values.get((values.len() as f64 * share).floor() as usize).copied().unwrap_or(f64::INFINITY)
}
fn position(page: &[Line], line: &Line) -> usize {
    page.iter().position(|l| l == line).unwrap_or(0)
}

/// Lists without headings.
fn list_of(page: &[Line], spots: &[Spot], lead: usize, periods: &[Period]) -> Option<Section> {
    let days = column_of(spots)?;
    let own = page.iter().filter(|l| !is_period(l, periods)).cloned().collect::<Vec<_>>();
    let cut_with = |lost: &[Line]| {
        let mut starts = days.iter().map(|s| (&s.line, Some(s))).chain(lost.iter().map(|l| (l, None))).collect::<Vec<_>>();
        starts.order_by_key(|(line, _)| line.at);
        cut_at(&own, &starts, lead)
    };
    // The first visit can be among them, so they are also looked for as many lines above as a visit has.
    let first = position(&own, &days[0].line);
    let reach = percentile(days.windows(2).map(|w| position(&own, &w[1].line) as f64 - position(&own, &w[0].line) as f64), 0.5);
    let from = first.saturating_sub(reach as usize);
    let mut garbled = garbled_on(&own[from..], &days, spots);
    let above = own[from..first].iter().filter(|l| !garbled.contains(l)).cloned().collect::<Vec<_>>();
    garbled.extend(dayless_in(&cut_with(&garbled), &above));
    let blocks = cut_with(&garbled);
    let within = blocks.iter().flat_map(|b| b.lines.iter().map(|l| l.at)).collect::<HashSet<_>>();
    let from = position(page, blocks.first()?.lines.first()?);
    let (columns, borders) = columns_of(&blocks).unwrap_or_default();
    let others = page[from..].iter().filter(|l| !within.contains(&l.at)).cloned().collect();
    Some(Section { columns, borders, blocks, others, wishes: vec![] })
}

/// If every visit takes one line, and everything in it stands right below the same thing in the others,
/// then these are columns. What stands in them tells their headings.
fn columns_of(blocks: &[Block]) -> Option<(Vec<Column>, Vec<f64>)> {
    if blocks.len() < 3 || blocks.iter().any(|b| b.lines.len() != 1) {
        return None;
    }
    let mut cells = blocks.iter().flat_map(|b| &b.lines[0].cells).collect::<Vec<_>>();
    cells.order_by(|a, b| a.left.total_cmp(&b.left));
    let mut columns: Vec<(f64, f64, Vec<&str>)> = vec![];
    for c in cells {
        if let Some((_, right, texts)) = columns.last_mut()
            && c.left <= *right
        {
            *right = right.max(c.right);
            texts.push(&c.text)
        } else {
            columns.push((c.left, c.right, vec![&c.text]))
        }
    }
    if columns.len() < 3 || columns.iter().any(|(_, _, texts)| texts.len() > blocks.len()) {
        return None;
    }
    let mut named = columns
        .into_iter()
        .map(|(left, right, texts)| {
            let typical = |test: fn(&str) -> bool| texts.iter().filter(|t| test(t)).count() as f64 > 0.6 * texts.len() as f64;
            let text = if typical(|s| day_of(s).is_some()) {
                "Date"
            } else if typical(is_money) {
                "Total"
            } else if typical(|s| stand_in(s).is_some()) {
                "Mileage"
            } else if typical(|s| is_owner(s) || is_shop_name(s)) {
                "Shop"
            } else {
                "Notes"
            };
            Column { text: text.into(), field: head_of(text).means.first().copied(), left, right }
        })
        .collect::<Vec<_>>();
    if named.iter().filter(|c| c.field == Some(Field::Day)).count() != 1 || !named.iter().any(|c| matches!(c.field, Some(Field::Odometer | Field::Cost))) {
        return None;
    }
    let words = named.iter_mut().find(|c| c.field == Some(Field::Notes))?;
    words.text = "Description".into();
    words.field = Some(Field::What);
    let borders = named.windows(2).map(|w| (w[0].right + w[1].left) / 2.).collect();
    Some((named, borders))
}

/// Every line goes with the day above it. The last one of a page only gets as many as the others have, because the foot of the page follows.
fn cut_at(page: &[Line], starts: &[(&Line, Option<&Spot>)], lead: usize) -> Vec<Block> {
    let begins = starts
        .iter()
        .enumerate()
        .map(|(i, (l, _))| {
            let least = if i > 0 { position(page, starts[i - 1].0) + 1 } else { 0 };
            least.max(position(page, l).saturating_sub(lead))
        })
        .collect::<Vec<_>>();
    let usual = percentile(begins.windows(2).map(|w| w[1] as f64 - w[0] as f64), 0.75);
    starts
        .iter()
        .enumerate()
        .map(|(i, (_, day))| {
            let start = begins[i];
            let stop = begins.get(i + 1).copied().unwrap_or_else(|| start + if usual.is_infinite() { 1 } else { usual as usize }).min(page.len());
            let lines = page.get(start..stop).unwrap_or_default();
            let end = lines.iter().position(|l| FOOT.test(&l.text)).filter(|&end| end > 0).unwrap_or(lines.len());
            Block { day: day.cloned(), lines: lines[..end].to_vec() }
        })
        .collect()
}

/// Where a visit begins on a photo whose day nobody can read. Without it, the visit above would get its work.
fn garbled_on(page: &[Line], days: &[Spot], spots: &[Spot]) -> Vec<Line> {
    let known = days.iter().map(|s| s.line.at).collect::<HashSet<_>>();
    page.iter()
        .filter(|l| {
            l.is_photo
                && !known.contains(&l.at)
                && garbled_in(&l.text)
                    .any(|(from, to)| !spots.iter().any(|s| s.line == **l && s.from < to && s.to > from) && is_below(days, x_of(l, from), x_of(l, to)))
        })
        .cloned()
        .collect()
}

/// The same if nothing is left of the day: below the mileage of a visit stands another one that fits between it and the next.
fn dayless_in(blocks: &[Block], above: &[Line]) -> Vec<Line> {
    let short = blocks.iter().filter(|b| b.lines.len() > 1).count() * 3 <= blocks.len();
    let Some(usual) = numbers_in(blocks.iter())
        .into_iter()
        .find(|n| n.offset == 0 && n.numbers.len() as f64 > 0.6 * blocks.len() as f64 && (short || is_steady(&n.values(), false)))
    else {
        return vec![];
    };
    let delta = usual.numbers[usual.numbers.len() - 1].1 - usual.numbers[0].1;
    let way = if delta == 0. { 0. } else { delta.signum() };
    let stand_on = |line: &Line| whole_in(line).find(|one| usual.right.min(one.right) > usual.left.max(one.left)).map(|one| one.value);
    let between = |before: Option<f64>, stand: Option<f64>, after: Option<f64>| {
        stand.is_some_and(|s| short || before.is_none_or(|b| (s - b) * way > 0.) && after.is_none_or(|a| (a - s) * way > 0.))
    };
    let stands = blocks.iter().map(|b| b.day.as_ref().and_then(|d| stand_on(&d.line))).collect::<Vec<_>>();
    let mut found = above.iter().filter(|l| l.is_photo && l.cells.len() > 1 && between(None, stand_on(l), stands[0])).cloned().collect::<Vec<_>>();
    for (i, b) in blocks.iter().enumerate() {
        if stands[i].is_none() {
            continue;
        }
        found.extend(
            b.lines
                .iter()
                .filter(|l| l.is_photo && b.day.as_ref().is_none_or(|d| d.line != **l) && between(stands[i], stand_on(l), stands.get(i + 1).copied().flatten()))
                .cloned(),
        )
    }
    found
}

/// How many lines stand above the day of a visit and belong to it. The gap between two visits is larger than those within one.
fn lead_of(pages: &[Page]) -> usize {
    let mut around = vec![];
    let mut between = vec![];
    let mut later = vec![];
    for p in pages.iter().filter(|p| p.tables.is_empty()) {
        let Some(days) = column_of(&p.own) else { continue };
        let mut prev = None;
        for d in days {
            let at = position(&p.page, &d.line);
            if let Some(before) = prev {
                between.push(at as f64 - before as f64 - 1.);
                later.push((p.page.as_slice(), at))
            }
            around.push((p.page.as_slice(), at));
            prev = Some(at)
        }
    }
    // It can't be more than there are between two days, but a photo can have lost one of them.
    let limit = percentile(between.iter().copied(), 0.1);
    let gaps = (0..=3)
        .filter(|&lead| lead as f64 <= limit)
        .map(|lead| {
            let gap = percentile(
                later.iter().filter_map(|(page, index)| {
                    let at = index.checked_sub(lead)?;
                    Some(page.get(at)?.middle - page.get(at.checked_sub(1)?)?.middle)
                }),
                0.5,
            );
            if gap.is_infinite() { 0. } else { gap }
        })
        .collect::<Vec<_>>();
    let best = (0..gaps.len()).min_by(|&a, &b| gaps[b].total_cmp(&gaps[a])).unwrap_or(0);
    if !gaps.is_empty() && gaps[best] > 1.35 * gaps[0] { best } else { lead_by_sides(&around, between.into_iter().fold(f64::INFINITY, f64::min)).unwrap_or(0) }
}

/// Without such a gap, the first and the last visit tell: one of them would have less than the others.
fn lead_by_sides(around: &[(&[Line], usize)], between: f64) -> Option<usize> {
    if around.len() < 3 || !(1.0..=3.).contains(&between) {
        return None;
    }
    let between = between as usize;
    let usual = |visit: usize, offset: isize| {
        let at = |i: usize| {
            let (page, index) = around[i];
            page.get(index.checked_add_signed(offset)?)
        };
        let Some(line) = at(visit) else { return false };
        (0..around.len()).filter(|&i| i != visit && at(i).is_some_and(|other| is_alike(line, other))).count() * 2 >= around.len() - 1
    };
    (0..=between).find(|&lead| (1..=lead).all(|n| usual(0, -(n as isize))) && (1..=between - lead).all(|n| usual(around.len() - 1, n as isize)))
}
/// Whether two lines say the same kind of thing at the same place.
fn is_alike(a: &Line, b: &Line) -> bool {
    [&*MONEY, re!(r"\d")].iter().all(|r| r.test(&a.text) == r.test(&b.text))
        && a.cells.len() == b.cells.len()
        && a.cells.first().zip(b.cells.first()).is_some_and(|(x, y)| (x.left - y.left).abs() < 0.03)
}
/// What is only on a receipt: how it was paid, and the thanks at its end.
static PAID: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "subtotal",
        "sub total",
        "amount due",
        "balance due",
        "total due",
        "please pay",
        "amount paid",
        "paid by",
        "tendered",
        "change due",
        "visa",
        "mastercard",
        "amex",
        "discover",
        "debit",
        "cash",
        "auth",
        "approval",
        "payment method",
        "card ending",
        "signature",
        "cashier",
        "your cashier",
        "thank you",
        "thanks for",
        "i hereby authorize",
        "authorized by",
        "ship to",
        "bill to",
        "sold to",
        "qty",
        "unit price",
        "invoice date",
        "mileage in",
        "odometer in",
        "promised",
    ])
});
static GAS: LazyLock<Re> = LazyLock::new(|| says(&["gallons", "gal", "fuel", "gas", "mpg", "liters"]));
static HISTORY: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "history",
        "service history",
        "maintenance log",
        "service log",
        "vehicle log",
        "maintenance record",
        "maintenance records",
        "service record",
        "service records",
        "past services",
        "past visits",
        "previous visits",
        "repair orders",
    ])
});
static INVOICE: LazyLock<Re> = LazyLock::new(|| says(&["invoice", "receipt", "estimate"]));
static NOTICES: LazyLock<Re> = LazyLock::new(|| says(&["recall", "recalls", "nhtsa", "bulletin", "bulletins", "tsb", "tsbs"]));
static EARLIER: LazyLock<Re> = LazyLock::new(|| says(&["previous", "prior", "earlier"]));
static RESULT: LazyLock<Re> = LazyLock::new(|| says(&["pass", "passed", "fail", "failed", "result", "results"]));
fn is_paid(l: &Line) -> bool {
    PAID.test(&l.shape)
}
/// What becomes of a parcel. The parts in it can lie in the garage for years.
static SENT: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*(?:delivered|shipped|returned|refunded|cancell?ed|in transit|out for delivery)\b", "i"));
/// 'P0420'. A scan tool says when it first saw each of its codes.
static FAULT: LazyLock<Re> = LazyLock::new(|| Re::new(r"\b[PBCU][0-3][\dA-F]{3}\b", ""));
static STAND: LazyLock<Re> = LazyLock::new(|| Re::new(r"\d ?(?:mi|miles|km)\b", "i"));
/// So many lines can make up the head of a paper.
const TOP: usize = 4;

/// A block whose day is known.
#[derive(Clone, Copy)]
struct Visit<'a> {
    day: &'a Spot,
    block: &'a Block,
    section: usize,
}
fn is_list(sections: &[Section], lines: &[Line], spots: &[Spot]) -> bool {
    let logbook = is_logbook(sections);
    let mut visits = vec![];
    let mut lost = vec![];
    let mut within = HashSet::new();
    for (section, s) in sections.iter().enumerate() {
        for block in &s.blocks {
            within.extend(block.lines.iter().map(|l| l.at));
            if let Some(day) = &block.day {
                if logbook || has_year(day) {
                    visits.push(Visit { day, block, section })
                }
            } else if let Some(first) = block.lines.first().filter(|l| l.is_photo) {
                lost.push(first)
            }
        }
    }
    let days = visits.iter().map(|v| v.day.value.as_str()).collect::<BTreeSet<_>>().into_iter().collect::<Vec<_>>();
    if days.len() < 2 {
        return false;
    }
    let last = days[days.len() - 1];
    let outside = lines.iter().filter(|l| !within.contains(&l.at)).collect::<Vec<_>>();
    let paid = outside.iter().filter(|l| is_paid(l)).count();
    let title = outside.iter().position(|l| len(&l.text) < 80 && HISTORY.test(&l.shape));
    let titled = title.is_some();
    let stands = has_column(sections, Field::Odometer);
    let what = has_column(sections, Field::What);
    // Below the title of a history, a later day only says when somebody printed it.
    let printed = |s: &Spot| (stands || what) && title.is_some_and(|i| i < TOP || outside.iter().position(|l| **l == s.line).is_some_and(|j| i <= j));
    if is_about_later(last, spots.iter().filter(|s| !within.contains(&s.line.at) && !printed(s)), &outside) {
        return false;
    }
    if !(is_enough(&visits, days.len(), &lost) || titled && paid == 0 && (stands || what)) {
        return false;
    }
    if is_invoice(sections, visits.len(), &outside) {
        return false;
    }
    let rising = numbers_in(visits.iter().map(|v| v.block)).into_iter().any(|mut n| {
        if n.numbers.len() <= 2 {
            return false;
        }
        n.numbers.order_by(|a, b| locale_compare(a.0, b.0));
        is_steady(&n.values(), true)
    });
    if !(is_in_order(&visits, days.len()) || rising && days.len() > 3) {
        return false;
    }
    let span = days_between(&whole(days[0]), &whole(last));
    if span
        < if rising {
            14.
        } else if lines.iter().any(|l| GAS.test(&l.shape)) {
            7.
        } else {
            45.
        }
    {
        return false;
    }

    // A letter about recalls says when each of them was announced, and so does a list of what mechanics should know about a model.
    let has_stands = stands || visits.iter().any(|v| v.block.lines.iter().any(|l| STAND.test(&l.text)));
    if !titled && !has_stands && outside.iter().any(|l| NOTICES.test(&l.shape)) {
        return false;
    }
    let mostly = |test: fn(&Visit) -> bool| visits.iter().filter(|v| test(v)).count() * 2 > visits.len();
    if mostly(|v| v.block.lines.iter().filter(|l| is_paid(l)).count() > 1)
        || mostly(|v| v.block.lines.iter().any(|l| l.cells.iter().any(|c| SENT.test(&c.text) || FAULT.test(&c.text))))
    {
        return false;
    }
    // A shop thanks its customers below a list as well.
    let said = title.is_some_and(|i| i < TOP) && stands && what;
    let share = if paid > 2 {
        0.6
    } else if paid > 0 && !said {
        0.35
    } else {
        0.15
    };
    if (within.len() as f64) < lines.len() as f64 * share {
        return false;
    }
    visits.iter().filter(|v| is_about_car(v, &sections[v.section])).count() * 3 >= visits.len()
}
fn has_column(sections: &[Section], field: Field) -> bool {
    sections.iter().any(|s| s.columns.iter().any(|c| c.field == Some(field)))
}
/// Hardly anybody writes the year next to every day of a logbook. A bank leaves it out as well, but there is no mileage in its lists.
fn is_logbook(sections: &[Section]) -> bool {
    sections.iter().any(|s| {
        has_column(std::slice::from_ref(s), Field::Odometer) && numbers_in(s.blocks.iter()).iter().any(|n| n.numbers.len() > 2 && is_steady(&n.values(), false))
    })
}
/// The paper is about a later day than those in its list: an inspection report can end with the earlier ones.
fn is_about_later<'a>(last: &str, mut others: impl Iterator<Item = &'a Spot>, outside: &[&Line]) -> bool {
    others.any(|s| s.value.as_str() > last && (s.rank >= 5. || s.rank >= 4. && outside.iter().any(|l| EARLIER.test(&l.shape) || RESULT.test(&l.shape))))
}
/// A stack of receipts has one or two of them on a page. The lost visits are those whose days nobody can read.
fn is_enough(visits: &[Visit], days: usize, lost: &[&Line]) -> bool {
    let pages = group_by(visits.iter().map(|v| &v.day.line).chain(lost.iter().copied()), |l, _| l.page.floor() as i64);
    days + lost.len() > 2 && pages.values().any(|p| p.len() > 2) && (visits.len() + lost.len()) as f64 >= 1.6 * pages.len() as f64
}
/// An invoice has amounts of its own, and can end with a list of what was last done and when that is due again.
fn is_invoice(sections: &[Section], visits: usize, outside: &[&Line]) -> bool {
    let amounts = outside.iter().filter(|l| MONEY.test(&l.text)).count();
    let reminder = sections.iter().all(|s| s.columns.iter().any(|c| c.field == Some(Field::Day) && re!(r"^last\b", "i").test(&c.text)));
    amounts >= visits.max(3) || reminder && (amounts > 0 || outside.iter().any(|l| is_paid(l) || INVOICE.test(&l.shape)))
}
/// Whether the days go one way, or those of each car if there are several. Boxes side by side are read from left to right.
fn is_in_order(visits: &[Visit], days: usize) -> bool {
    if days == 2 {
        return true;
    }
    let mut ordered = visits.to_vec();
    ordered.order_by(|a, b| {
        let (a, b) = (&a.day.line, &b.day.line);
        a.page.floor().total_cmp(&b.page.floor()).then_with(|| if a.page == b.page { std::cmp::Ordering::Equal } else { a.middle.total_cmp(&b.middle) })
    });
    let one_way = |some: &[Visit]| is_steady(&some.iter().map(|v| &v.day.value).collect::<Vec<_>>(), false);
    if one_way(&ordered) {
        return true;
    }
    let lists = group_by(ordered, |v, _| v.section);
    lists.values().any(|s| one_way(s)) && lists.values().all(|s| s.len() < 3 || one_way(s))
}
fn is_about_car(v: &Visit, s: &Section) -> bool {
    let at = s.columns.iter().position(|c| c.field == Some(Field::Odometer));
    v.block.lines.iter().any(|l| {
        is_work(&l.text)
            || GAS.test(&l.shape)
            || STAND.test(&l.text)
            || at.is_some_and(|i| bits_of(l, &s.borders).get(i).is_some_and(|b| re!(r"\d").test(&b.text)))
    })
}
fn whole(day: &str) -> String {
    if len(day) == 10 { day.into() } else { format!("{day}-15") }
}

/// Whether nearly all of them go into the same direction, although one or the other was misread.
fn is_steady<T: PartialOrd>(values: &[T], rising: bool) -> bool {
    let own = values.iter().enumerate().filter(|(i, x)| *i == 0 || **x != values[i - 1]).map(|(_, x)| x).collect::<Vec<_>>();
    let longest = |up: bool| {
        let mut runs = Vec::with_capacity(own.len());
        for (i, value) in own.iter().enumerate() {
            let most = own[..i]
                .iter()
                .enumerate()
                .filter(|(_, before)| if up { value >= *before } else { value <= *before })
                .map(|(j, _)| runs[j])
                .max()
                .unwrap_or(0usize);
            runs.push(most + 1);
        }
        runs.into_iter().max().unwrap_or(0)
    };
    own.len() > 2 && (longest(true) as f64 >= 0.8 * own.len() as f64 || !rising && longest(false) as f64 >= 0.8 * own.len() as f64)
}
struct Numbers<'a> {
    /// How many lines below the day.
    offset: isize,
    left: f64,
    right: f64,
    numbers: Vec<(&'a str, f64)>,
}
impl Numbers<'_> {
    fn values(&self) -> Vec<f64> {
        self.numbers.iter().map(|n| n.1).collect()
    }
}
/// The numbers without cents that stand at the same place in every visit: mileages, or the numbers of the invoices.
fn numbers_in<'a>(blocks: impl Iterator<Item = &'a Block>) -> Vec<Numbers<'a>> {
    let mut columns: Vec<Numbers> = vec![];
    for b in blocks {
        let Some(day) = &b.day else { continue };
        let at = b.lines.iter().position(|l| l == &day.line).map_or(-1, |i| i as isize);
        for (i, line) in b.lines.iter().take(6).enumerate() {
            let offset = i as isize - at;
            for n in whole_in(line) {
                if *line == day.line && n.from < day.to && n.to > day.from {
                    continue;
                }
                let value = (day.value.as_str(), n.value);
                if let Some(c) = columns.iter_mut().find(|c| c.offset == offset && c.right.min(n.right) > c.left.max(n.left)) {
                    c.numbers.push(value)
                } else {
                    columns.push(Numbers { offset, left: n.left, right: n.right, numbers: vec![value] })
                }
            }
        }
    }
    columns
}
struct Whole {
    from: usize,
    to: usize,
    left: f64,
    right: f64,
    value: f64,
}
fn whole_in(line: &Line) -> impl Iterator<Item = Whole> + '_ {
    re!(r"(?<![\w$#.,/-])(?:\d{1,3}(?:[,.]\d{3})+|\d{2,7})(?![\w/-]|[.,]\d)", "g").all(&line.digits).map(move |m| {
        let from = len(&line.digits[..m.start()]);
        let to = from + m.all().len();
        Whole { from, to, left: x_of(line, from), right: x_of(line, to), value: number(&m.all().replace([',', '.'], "")) }
    })
}

#[test]
fn recognizes_misread_days() {
    assert!(is_garbled_day("e2/24/201z"));
    assert!(is_garbled_day("Nov B"));
    assert!(is_garbled_day("may be next"));
    assert!(!is_garbled_day("may be tomorrow"));
}

bridge! {
"sectionsOf"=>|g|say(sections_of(&g.get::<Vec<Line>>(0)?,&g.get(1)?)),
"dayAt"=>|g|say(day_at(&g.get(0)?)),
"hasYear"=>|g|say(has_year(&g.get(0)?)),
"isNearlyDay"=>|g|say(is_nearly_day(&g.get::<String>(0)?)),
"isGarbledDay"=>|g|say(is_garbled_day(&g.get::<String>(0)?)),
"TOTAL"=>|g|say(serde_json::json!({"$regex":[r"\btotals?\b","i"]})),
}
