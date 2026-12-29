use super::{
    paper::{About, Listed, Listing, OpenQuestion},
    table_about::{Beside, beside_in, is_about_cars},
    table_beside::with_cars_read,
    table_blocks::{Blocks, Line, blocks_in},
    table_cars::{Called, Rank, called_above, called_in, car_in},
    table_cells::{Place, reading_of},
    table_codes::with_codes_read,
    table_columns::{Sheet, sheet_of},
    table_days::{Dated, Order, Told, day_of, days_of, order_of},
    table_entries::{entries_of, in_pieces},
    table_facts::{Facts, app_of, cars_listed, facts_of, is_checklist, is_garage, with_kinds},
    table_groups::group_by,
    table_heads::Field::*,
    table_items::{Item, Items, cell_of, items_in},
    table_line::{list_in, sheet_of_lines, with_stands_apart, with_words_read},
    table_numbers::{Distance, has_commas},
    table_sections::{Part, Reading, cars_of},
    table_turned::{by_car, by_kind},
    table_work::work_in,
};
use crate::sort::InOrder;
use crate::{
    days::days_between,
    js::{
        num::number,
        text::{len, slice, trim},
    },
    records::{self, Entry},
    vin::without_vin,
};
use std::{
    cell::RefCell,
    collections::{HashMap, HashSet},
};

/// Nobody fills up every day for fifty years.
const LONGEST: usize = 20_000;
/// The entries of a spreadsheet or of what another app has exported. `null` if it isn't about a car.
pub fn table_in(cells: &[Vec<String>], about: &About) -> Option<Listing> {
    if cells.len() > LONGEST {
        return None;
    }
    let all = blocks_in(&without_hints(cells));
    let comma = has_commas(cells.iter().flatten());
    let shops = about.shops.as_deref().unwrap_or_default();
    let list = list_in(&all, shops);
    let blocks = if list.is_some() { Blocks::default() } else { all };
    let from = app_of(&blocks);
    let read: Vec<_> = blocks
        .tables
        .iter()
        .map(|table| {
            let table = if from.is_some() { table.clone() } else { with_codes_read(&with_stands_apart(by_car(by_kind(table.clone(), comma))), &blocks.loose) };
            sheet_of(table, comma)
        })
        .collect();
    let beside = if from.is_some() { Beside::default() } else { beside_in(&blocks.loose, shops) };
    let mut story = None;
    let sheets = if let Some(list) = list {
        vec![with_cars_read(list)]
    } else if from.is_some() {
        with_kinds(read)
    } else {
        let mut sheets: Vec<_> = read.into_iter().map(|s| with_cars_read(with_words_read(s, shops))).collect();
        if !beside.stories.is_empty() {
            story = Some(sheets.len());
            sheets.push(sheet_of_lines(&beside.stories, vec![], shops))
        }
        sheets
    };
    if !is_about_cars(&blocks, &sheets) {
        return None;
    }
    let mut logs: Vec<_> = sheets
        .iter()
        .enumerate()
        .filter_map(|(index, sheet)| {
            if is_garage(sheet, from) || if from.is_some() { is_beside(sheet) } else { is_checklist(sheet) || is_summary(sheet, &sheets) } {
                return None;
            }
            let rows = items_in(sheet, shops);
            let dated = rows.items.iter().map(|item| dated_of(item, sheet, comma)).collect();
            Some(Log { index, sheet, rows, dated, days: vec![] })
        })
        .collect();
    if logs.is_empty() && from.is_none() {
        return None;
    }
    let dated: Vec<_> = logs.iter().flat_map(|l| l.dated.iter().cloned()).collect();
    if is_recording(&dated) {
        return None;
    }
    let order = format_in(&blocks).unwrap_or_else(|| order_of(&dated, about));
    // Hardly anybody outside of the US writes 'March 14, 2024'.
    let named =
        logs.iter().any(|l| l.rows.items.iter().any(|item| re!(r"^\W*[a-z]{3,9}\.? \d{1,2}(?:,| ['’]?\d)", "i").test(cell_of(l.sheet, &item.cells, Day))));
    let facts = facts_of(&blocks, &sheets, about, if order.is_shown { Some(!order.day_first) } else { named.then_some(true) });
    let year = year_beside(&blocks);
    let days_in = |rows: &[Dated], likely: Option<f64>| {
        let days = days_of(rows, order.day_first, &about.today, likely.or(year));
        days.iter().enumerate().map(|(i, day)| day.clone().or_else(|| between(&days, i))).collect::<Vec<_>>()
    };
    for log in &mut logs {
        log.days = days_in(&log.dated, None)
    }
    let cars = if from.is_some() {
        logs.iter()
            .map(|l| {
                let name = l.sheet.titles.iter().rev().find_map(|s| car_in(s)).or_else(|| facts.car.clone());
                vec![name; l.rows.sections.len()]
            })
            .collect()
    } else {
        cars_in(&sheets, story, &logs, &facts, &blocks.loose)
    };

    let seen = RefCell::new(HashMap::new());
    let told = |words: &str| seen.borrow_mut().entry(words.to_string()).or_insert_with(|| work_in(words)).clone();
    let first = facts.car.as_ref().or_else(|| if from.is_none() { cars.iter().flatten().flatten().find(|s| !s.is_empty()) } else { None });
    let mut entries = vec![];
    if let Some(data) = beside.data {
        let mut note = Listed::new(records::Note { text: data.text, ..Default::default() }, None);
        note.car = first.filter(|s| !s.is_empty()).cloned();
        for mut e in in_pieces(note) {
            e.line = Some(data.at as f64);
            entries.push(e)
        }
    }
    let mut left = beside.left;
    for (log, cars) in logs.into_iter().zip(cars) {
        let Items { items, sections, left: unclear } = log.rows;
        let own: Vec<_> = items.iter().map(|item| cars.get(item.section).and_then(Option::as_deref)).collect();
        let days = if own.iter().collect::<HashSet<_>>().len() > 1 { days_apart(&own, &log.dated, days_in) } else { log.days };
        // 'Betsy' was a car, and 'Before the move' wasn't.
        let mut names = HashSet::new();
        let lines: HashSet<_> = items.iter().map(|item| item.at).collect();
        left.extend(unclear);
        for (i, section) in sections.iter().enumerate() {
            if let (Some(c), Some(at)) = (&section.called, section.at)
                && c.is == Rank::Maybe
            {
                if cars.get(i).and_then(Option::as_ref) == Some(&c.name) {
                    names.insert(at);
                } else if !lines.contains(&at) {
                    left.push(at)
                }
            }
        }
        for (i, item) in items.iter().enumerate() {
            if names.contains(&item.at) {
                continue;
            }
            let place = Place { sheet: log.sheet, facts: &facts, car: own[i], about, comma, told: &told };
            if let Some(found) = entries_of(item, days[i].as_ref(), &place) {
                for mut e in found {
                    e.line = Some(item.at as f64);
                    entries.push(e)
                }
            } else {
                left.push(item.at)
            }
        }
    }
    // Its first lines can stand apart from the rest of it. That doesn't make them a log that nobody can read.
    if entries.is_empty() && from.is_none() && sheets.iter().any(is_checklist) {
        return None;
    }
    let mut open = vec![];
    if facts.is_open {
        open.push(OpenQuestion::Units)
    }
    if order.is_open {
        open.push(OpenQuestion::Days)
    }
    left.order();
    Some(Listing {
        from: from.map(str::to_owned),
        entries: settled(entries, &about.today),
        left: left.into_iter().map(|n| n as f64).collect(),
        open: (!open.is_empty()).then_some(open),
    })
}
struct Log<'a> {
    index: usize,
    sheet: &'a Sheet,
    rows: Items,
    dated: Vec<Dated>,
    days: Vec<Option<Told>>,
}
const KM: f64 = 1.609344;
/// The car of each section of somebody's own tables. What is told above all of them goes with the first one.
fn cars_in(sheets: &[Sheet], story: Option<usize>, logs: &[Log], facts: &Facts, loose: &[Line]) -> Vec<Vec<Option<String>>> {
    let mut parts = vec![];
    let mut ranges = vec![];
    let mut all = logs.iter().peekable();
    for (i, s) in sheets.iter().enumerate() {
        if all.peek().is_none_or(|l| l.index != i) {
            // A table with nothing but one car in it is about those that follow.
            if is_garage(s, facts.from.as_deref())
                && let [(name, full)] = cars_listed(s).as_slice()
            {
                parts.push(Part {
                    called: Some(Called { name: if full.is_empty() { name } else { full }.clone(), is: Rank::Car }),
                    readings: vec![],
                    is_empty: true,
                })
            }
            continue;
        }
        let Some(log) = all.next() else { continue };
        if Some(i) == story {
            ranges.push(None);
            continue;
        }
        let unit = s.at(Odometer).and_then(|i| s.heads.get(i)?.distance).unwrap_or(facts.distance);
        let own = group_by(log.rows.items.iter().enumerate(), |(_, item), _| item.section);
        let from = parts.len();
        for (section, sec) in log.rows.sections.iter().enumerate() {
            let readings = own
                .get(&section)
                .into_iter()
                .flatten()
                .filter_map(|&(i, item)| {
                    let stand = log.dated[i].stand?;
                    let on = &log.days[i].as_ref()?.on;
                    (len(on) > 4 && cell_of(s, &item.cells, Car).is_empty())
                        .then(|| Reading { on: on.clone(), km: if unit == Distance::Mi { stand * KM } else { stand } })
                })
                .collect();
            parts.push(Part { called: sec.called.clone(), is_empty: !own.contains_key(&section), readings })
        }
        ranges.push(Some(from..parts.len()))
    }
    let above = if let Some(name) = &facts.car {
        vec![Called { name: name.clone(), is: if called_in(name).is_some_and(|c| c.is == Rank::Kind) { Rank::Kind } else { Rank::Car } }]
    } else {
        loose
            .iter()
            .filter_map(|l| {
                let mut cells = l.cells.iter().filter(|c| !c.is_empty());
                let first = cells.next()?;
                if cells.next().is_none() { called_above(std::slice::from_ref(first)) } else { None }
            })
            .collect()
    };
    let names = cars_of(&parts, &above);
    ranges
        .into_iter()
        .map(
            |range| {
                if let Some(r) = range {
                    names[r].to_vec()
                } else {
                    vec![facts.car.clone().or_else(|| names.iter().flatten().find(|s| !s.is_empty()).cloned())]
                }
            },
        )
        .collect()
}
/// The cars in one table don't explain each other's days, but the only year in it is likely that of all of them.
fn days_apart(cars: &[Option<&str>], rows: &[Dated], days_in: impl Fn(&[Dated], Option<f64>) -> Vec<Option<Told>>) -> Vec<Option<Told>> {
    let mut years = rows.iter().filter_map(|r| r.day.and_then(|d| d.year).or(r.year));
    let likely = years.next().filter(|&y| years.all(|v| v == y));
    let mut days = vec![None; rows.len()];
    for own in group_by(0..rows.len(), |&i, _| cars[i]).values() {
        let some: Vec<_> = own.iter().map(|&i| rows[i].clone()).collect();
        for (&i, d) in own.iter().zip(days_in(&some, likely)) {
            days[i] = d
        }
    }
    days
}
/// 'Dodge Ram' and '2025' next to each other above a list. That can also be the year of the truck, but no other is as likely.
fn year_beside(blocks: &Blocks) -> Option<f64> {
    let mut years = blocks.loose.iter().filter_map(|l| {
        let mut cells = l.cells.iter().filter(|s| !s.is_empty()).rev();
        let (last, before) = (cells.next()?, cells.next()?);
        (re!(r"^(?:19|20)\d\d$").test(last) && !re!(r"\byear\b", "i").test(before)).then(|| number(last))
    });
    let first = years.next()?;
    years.next().is_none().then_some(first)
}
/// Templates tell whoever fills them in what to do, beside the table and with an arrow to the line that is meant.
static HINT: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^\s*(?:[◄◀←⇐⇦⬅]|<-{1,3}\s|©|\(c\) ?(?:19|20)\d\d\b)", "i"));
fn without_hints(cells: &[Vec<String>]) -> Vec<Vec<String>> {
    let used: HashSet<_> = cells.iter().flat_map(|l| l.iter().enumerate().filter_map(|(i, s)| (!trim(s).is_empty()).then_some(i))).collect();
    cells
        .iter()
        .map(|l| {
            // The sheet that Drivvo gives people to fill in shows them how.
            if l.first().is_some_and(|s| s == "NameVehicle") {
                return vec![];
            }
            l.iter()
                .enumerate()
                .map(|(i, c)| {
                    if i > 0 && !used.contains(&(i - 1)) && HINT.test(c) {
                        String::new()
                    } else if len(c) < 17 {
                        c.clone()
                    } else {
                        without_vin(c)
                    }
                })
                .collect()
        })
        .collect()
}
fn dated_of(item: &Item, sheet: &Sheet, comma: bool) -> Dated {
    let stand = reading_of(cell_of(sheet, &item.cells, Odometer), comma).map(|a| a.value).filter(|&v| v != 0.);
    let car = cell_of(sheet, &item.cells, Car);
    Dated { day: item.day, year: item.year, stand, car: (!car.is_empty()).then(|| car.into()) }
}
/// What a device has written down every second of a drive.
fn is_recording(lines: &[Dated]) -> bool {
    let days = lines.iter().filter_map(|l| l.day);
    let count = days.clone().count();
    count > 50
        && count
            > 25 * days
                .map(|d| {
                    (d.year.map(f64::to_bits), d.month.map(f64::to_bits), d.date.map(f64::to_bits), d.pair.map(|p| p.map(f64::to_bits)), d.is_short, d.is_vague)
                })
                .collect::<HashSet<_>>()
                .len()
}
/// Lists that an export has besides its log: its kinds of costs, favorite gas stations and the like.
fn is_beside(s: &Sheet) -> bool {
    if re!("categor|station|picture|setting|driver|tire log", "i").test(s.titles.last().map_or("", String::as_str))
        || s.heads.iter().any(|h| h.words == "recurring")
    {
        return true;
    }
    !s.fields.iter().any(|f| matches!(f, Day | Date | Year | Status)) && !s.heads.iter().any(|h| h.words == "is equipped")
}
/// What people add up below their log, month by month.
fn is_summary(sheet: &Sheet, all: &[Sheet]) -> bool {
    let broad = |s: &Sheet| {
        s.lines
            .iter()
            .all(|l| !day_of(cell_of(s, &l.cells, Day)).is_some_and(|d| d.date.is_some() || d.pair.is_some()) && cell_of(s, &l.cells, Date).is_empty())
    };
    let words = sheet.fields.iter().any(|f| matches!(f, What | Notes | Shop));
    !words
        && all.iter().any(|s| !std::ptr::eq(s, sheet) && !broad(s))
        && (re!(r"\b(?:summary|totals?|stat(?:istic)?s|averages?|(?:per|by) (?:month|year)|monthly|yearly|annual)\b", "i")
            .test(sheet.titles.last().map_or("", String::as_str))
            || broad(sheet))
}
/// Some files tell how they write their days: 'MM/dd/yyyy'
fn format_in(blocks: &Blocks) -> Option<Order> {
    let mut cells = blocks
        .loose
        .iter()
        .flat_map(|l| &l.cells)
        .chain(blocks.tables.iter().flat_map(|t| t.heads.iter().map(|h| &h.text).chain(t.lines.iter().take(2).flat_map(|l| &l.cells))));
    let m = cells.find_map(|c| re!(r"(?:^|\()(?:(m{1,2})|d{1,2})[/. -](?:m{1,2}|d{1,2})[/. -]y{2,4}(?:\b|\))", "i").exec(c))?;
    Some(Order { day_first: m.get(1).is_none(), is_open: false, is_shown: true })
}
/// A line without a day lies between two others. If both are in the same month, it is as well.
fn between(days: &[Option<Told>], at: usize) -> Option<Told> {
    let before = days[..at].iter().rev().flatten().next()?;
    let after = days[at + 1..].iter().flatten().next()?;
    let shared = [7, 4].into_iter().map(|n| slice(&before.on, 0, Some(n))).find(|s| after.on.starts_with(s))?;
    (!shared.is_empty()).then(|| Told { on: shared.into(), is_sure: false })
}
/// So many days a noise can still be news. After that, or once somebody has worked on the car, it is a note.
const RECENT: f64 = 90.;
fn settled(entries: Vec<Listed>, today: &str) -> Vec<Listed> {
    let mut last = HashMap::<Option<String>, String>::new();
    for e in &entries {
        if let Entry::Work(w) = &e.filled {
            let on = last.entry(e.car.clone()).or_default();
            if w.on > *on {
                on.clone_from(&w.on)
            }
        }
    }
    let mut out = vec![];
    for e in entries {
        if let Entry::Noticed(v) = &e.filled
            && !(days_between(&v.on, today) <= RECENT && v.on.as_str() >= last.get(&e.car).map_or("", String::as_str))
        {
            if let Some(odometer) = v.odometer {
                out.push(Listed { filled: records::Mileage { on: v.on.clone(), odometer, ..Default::default() }.into(), ..e.clone() })
            }
            out.push(Listed { filled: records::Note { on: Some(v.on.clone()), text: v.text.clone().unwrap_or_default(), ..Default::default() }.into(), ..e })
        } else {
            out.push(e)
        }
    }
    out
}
bridge! {
    "tableIn" => |given| say(table_in(&given.get::<Vec<Vec<String>>>(0)?, &given.get(1)?)),
}
