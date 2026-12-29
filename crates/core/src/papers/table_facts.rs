//! What a file says as a whole: who wrote it, about which cars, and in which units.
use super::{
    paper::About,
    table_blocks::Blocks,
    table_cars::{car_in, is_car_name, is_same_car},
    table_columns::Sheet,
    table_heads::{Field, Field::*},
    table_items::cell_of,
    table_numbers::{Distance, Distance::*, Volume as Measure, Volume::*, amount_of, distance_in, volume_in},
};
use crate::{format::Units, name::name_from};
use indexmap::{IndexMap, IndexSet};
use serde::{Serialize, Serializer};
use std::{collections::HashMap, hash::Hash};
/// What a file says as a whole: who wrote it, about which cars, and in which units.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Facts {
    /// The app that wrote it.
    pub from: Option<String>,
    /// The full names of its cars, by what its lines call them.
    #[serde(serialize_with = "as_map")]
    pub cars: IndexMap<String, String>,
    /// The car that all of it is about. In somebody's own spreadsheet, only the lines above the tables tell here.
    pub car: Option<String>,
    pub distance: Distance,
    pub volume: Measure,
    /// Nothing in the file tells its units.
    pub is_open: bool,
}
fn as_map<S: Serializer>(cars: &IndexMap<String, String>, s: S) -> Result<S::Ok, S::Error> {
    serde_json::json!({"$map":cars.iter().collect::<Vec<_>>()}).serialize(s)
}
/// Headings and titles that only one app has.
pub fn app_of(blocks: &Blocks) -> Option<&'static str> {
    let words = blocks
        .loose
        .iter()
        .flat_map(|l| &l.cells)
        .chain(blocks.tables.iter().flat_map(|t| t.titles.iter().chain(t.heads.iter().map(|h| &h.words))))
        .filter(|s| !s.is_empty())
        .map(String::as_str)
        .collect::<Vec<_>>()
        .join("\n")
        .to_lowercase();
    [("Road Trip",re!(r"^road trip csv", "m")),
("aCar",re!(r"^acar version$|^fill-up records$", "m")),
("Fuelio",re!(r"^import csv date format$|^dist unit$", "m")),
("Drivvo",re!(r"^refuell?ing$", "m")),
("Fuel Log",re!(r"^make\nmodel\nnote\ndistance\nvolume\nconsumption$", "m")),
("Simply Auto",re!(r"^record desc$|^recurring\ndue miles$|^departure odo\narrival odo$", "m")),
("Fuelly",re!(r"^fuelup date$|^gas brand$", "m")),
("Spritmonitor",re!(r"^bc consumption$", "m")),
("LubeLogger",re!(r"^is fill to full$|^initial odometer$|^is equipped$|^part supplier$|^date\ndescription\ncost\nnotes\nodometer\ntags(?:\n|$)|^date created\ndate modified$", "m"))].into_iter().find(|(_,r)|r.test(&words)).map(|x|x.0)
}
/// A list of cars, as most exports have it in front. But 'Car' above somebody's own list of days is only what it is about.
pub fn is_garage(sheet: &Sheet, from: Option<&str>) -> bool {
    let days = sheet.fields.iter().any(|f| matches!(f, Day | Date | Month | Year | Due));
    (re!("^(?:vehicles?|cars?|my (?:vehicles?|cars?)|garage)$", "i").test(sheet.titles.last().map_or("", String::as_str)) && (from.is_some() || !days))
        || ((sheet.has(Make) || sheet.has(Model)) && !days)
        || is_fleet(sheet)
}
/// Each car once, with the day somebody bought it.
fn is_fleet(sheet: &Sheet) -> bool {
    let bought = sheet.at(Day).and_then(|i| sheet.heads.get(i)).is_some_and(|h| re!(r"\b(?:purchased?|bought|acquired|acquisition)\b").test(&h.words));
    // Without a column for the work, the remarks count as that.
    let log = sheet
        .fields
        .iter()
        .enumerate()
        .any(|(i, &f)| matches!(f, Odometer | Volume) || (f == What && sheet.heads.get(i).is_some_and(|h| h.means.contains(&What))));
    if !bought || log {
        return false;
    }
    let named: Vec<_> = (0..sheet.fields.len()).filter(|&i| matches!(sheet.fields[i], Car | Make | Model | CarYear)).collect();
    !named.is_empty()
        && sheet.lines.iter().map(|l| named.iter().map(|&i| l.cell(i)).collect::<Vec<_>>().join("\n")).collect::<IndexSet<_>>().len() == sheet.lines.len()
}
static INTERVAL: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^\W*(?:every |each )?(?:\d{1,3},?\d00 ?(?:mi(?:les?)?|kms?|kilomet(?:er|re)s?)|\d{1,3}k(?: ?mi(?:les)?)?|(?:\d+|two|three|four|six|twelve) ?(?:days|weeks|months|years?)|(?<=\b(?:every|each) )(?:day|week|month|year)|(?:bi-?|semi-?)?(?:daily|weekly|monthly|quarterly|yearly|annual(?:ly)?))\W*$",
        "i",
    )
});
/// What to do every month and every 5,000 miles, with a day here and there. It doesn't tell which of it was done on that day.
pub fn is_checklist(sheet: &Sheet) -> bool {
    let lines_with = |f, is: fn(&str) -> bool| sheet.lines.iter().filter(|l| is(cell_of(sheet, &l.cells, f))).count();
    let intervals = sheet.heads.iter().map(|h| &h.text).chain(sheet.lines.iter().flat_map(|l| &l.cells)).filter(|s| INTERVAL.test(s)).count();
    // With an interval in every line, it has a line for each job.
    intervals > 1 && lines_with(Every, |s| INTERVAL.test(s)) * 2 < sheet.lines.len() && lines_with(Day, |s| !s.is_empty()) * 3 < sheet.lines.len()
}
/// Fuelio numbers its kinds of costs and has their names in a list of its own.
pub fn with_kinds(mut sheets: Vec<Sheet>) -> Vec<Sheet> {
    let id = |s: &Sheet| s.heads.iter().position(|h| h.words == "cost type id");
    let mut names = HashMap::new();
    for sheet in sheets.iter().filter(|s| !s.has(Cost)) {
        if let (Some(i), Some(n)) = (id(sheet), sheet.heads.iter().position(|h| re!("^(?:cost type )?name$").test(&h.words))) {
            for line in &sheet.lines {
                if let Some(key) = line.cells.get(i) {
                    names.insert(key.clone(), line.cell(n).to_string());
                }
            }
        }
    }
    for sheet in sheets.iter_mut().filter(|s| s.has(Cost)) {
        if let Some(i) = id(sheet) {
            if let Some(f) = sheet.fields.get_mut(i) {
                *f = Kind
            }
            for l in &mut sheet.lines {
                if let Some(c) = l.cells.get(i) {
                    *l = l.with(|l| l.cells[i] = names.get(c).cloned().unwrap_or_default())
                }
            }
        }
    }
    sheets
}
/// What the lines of such a list call each car, and its full name.
pub fn cars_listed(sheet: &Sheet) -> Vec<(String, String)> {
    sheet
        .lines
        .iter()
        .filter_map(|l| {
            let get = |f| cell_of(sheet, &l.cells, f);
            let name = if get(Car).is_empty() { get(What) } else { get(Car) };
            // Some people call their car 'Toyota Camry' and write 'LE' as its model.
            let named = get(Make).is_empty() && is_car_name(name) && !is_car_name(get(Model));
            let full = if !get(Model).is_empty() && !named {
                name_from(Some(if get(Year).is_empty() { get(CarYear) } else { get(Year) }), Some(get(Make)), Some(get(Model)))
            } else {
                name.into()
            };
            (!name.is_empty() || !full.is_empty()).then(|| (if name.is_empty() { full.clone() } else { name.into() }, full))
        })
        .collect()
}
pub fn facts_of(blocks: &Blocks, sheets: &[Sheet], about: &About, month_first: Option<bool>) -> Facts {
    let from = app_of(blocks);
    let garages: Vec<_> = sheets.iter().filter(|s| is_garage(s, from)).collect();
    let mut cars: IndexMap<_, _> = garages.iter().flat_map(|s| cars_listed(s)).collect();
    let only = match cars.len() {
        1 => cars.values().next().cloned(),
        0 => car_above(blocks, from.is_some()),
        _ => None,
    };
    // 'Vehicle ID: 3' can tell cars apart, but it is no name.
    let numbers: IndexSet<_> = sheets
        .iter()
        .flat_map(|s| s.lines.iter().map(move |l| cell_of(s, &l.cells, Car)))
        .filter(|&name| re!(r"^\d+$").test(name) && !cars.contains_key(name))
        .collect();
    for &num in &numbers {
        cars.insert(num.to_owned(), if numbers.len() > 1 { format!("Car {num}") } else { only.clone().unwrap_or_default() });
    }
    let (distance, volume, is_open) = units_of(blocks, sheets, &garages, about, month_first);
    Facts { from: from.map(str::to_owned), cars, car: only, distance, volume, is_open }
}
/// 'Make: Pontiac' and 'Model: Torrent' in lines of their own, or '2008 Pontiac Torrent maintenance log'.
fn car_above(blocks: &Blocks, use_tables: bool) -> Option<String> {
    let mut said = HashMap::new();
    for line in &blocks.loose {
        for (i, c) in line.cells.iter().enumerate() {
            let Some(m) = re!(r"^(year|make|model|vehicle|car)(?:\s*:\s*(.*))?$", "i").exec(c) else { continue };
            let value = m.or(2);
            let next = if value.is_empty() && re!(r"^(?:[^:]*:|\w+)$").test(c) { line.cell(i + 1) } else { value };
            if !next.is_empty() {
                said.entry(m.or(1).to_lowercase()).or_insert(next);
            }
        }
    }
    let get = |k: &str| said.get(k).copied();
    if let Some(model) = get("model") {
        return Some(name_from(get("year").filter(|s| re!(r"^\d{4}$").test(s)), get("make"), Some(model)));
    }
    let texts = blocks.tables.iter().filter(|_| use_tables).flat_map(|t| &t.titles).chain(blocks.loose.iter().flat_map(|l| &l.cells));
    let mut names = texts.filter_map(|s| car_in(s));
    let name = names.next().or_else(|| get("vehicle").or_else(|| get("car")).map(str::to_owned))?;
    names.all(|n| is_same_car(&name, &n)).then_some(name)
}
fn units_of(blocks: &Blocks, sheets: &[Sheet], garages: &[&Sheet], about: &About, month_first: Option<bool>) -> (Distance, Measure, bool) {
    let heads: Vec<_> = sheets
        .iter()
        .flat_map(|s| {
            s.heads
                .iter()
                .enumerate()
                .filter_map(move |(i, h)| (s.fields.get(i) != Some(&Nothing) || re!("mpg|per (?:mi|km)|100 ?km").test(&h.words)).then_some(h))
        })
        .collect();
    let (distance, volume) = settings_in(garages, app_of(blocks));
    let beside = blocks.loose.iter().flat_map(|l| &l.cells).chain(blocks.tables.iter().flat_map(|t| &t.titles));
    let distance = distance
        .or_else(|| usual(heads.iter().filter_map(|h| h.distance).chain(heads.iter().filter_map(|h| by_economy(&h.words)))))
        .or_else(|| units_in(sheets, &[Odometer, Trip, Start, DistanceUnit], distance_in))
        .or_else(|| usual(beside.filter(|s| re!(r"\d|unit", "i").test(s)).filter_map(|s| distance_in(s))));
    let volume = volume
        .or_else(|| usual(heads.iter().filter_map(|h| h.volume)))
        .or_else(|| units_in(sheets, &[Volume, Price, VolumeUnit], volume_in))
        .or_else(|| by_price(sheets, &about.currency));
    let us = about.units == Units::Us;
    let british = about.currency == "GBP";
    if distance.is_some() || volume.is_some() {
        let d = distance.unwrap_or(if (volume == Some(L) && !british) || (volume == Some(Kwh) && !us) { Km } else { Mi });
        let v = volume.unwrap_or(if distance == Some(Km) || british { L } else { Gal });
        return (d, v, false);
    }
    // Hardly anybody outside of the US writes the month first, and hardly anybody there counts in kilometers.
    let told =
        if us { month_first == Some(true) || heads.iter().any(|h| re!(r"\bmil(?:e)?age\b").test(&h.words)) } else { month_first == Some(false) && !british };
    let numbers = sheets.iter().any(|s| s.fields.iter().any(|f| matches!(f, Odometer | Volume | Trip)));
    (if us { Mi } else { Km }, if us { Gal } else { L }, numbers && !told)
}
fn by_economy(w: &str) -> Option<Distance> {
    if re!(r"\bmpge?\b|mi(?:les?)? per").test(w) { Some(Mi) } else { re!(r"\bkm|100 ?km").test(w).then_some(Km) }
}
/// The unit most of them have.
fn usual<U: Hash + Eq>(units: impl IntoIterator<Item = U>) -> Option<U> {
    let mut counts = IndexMap::new();
    for u in units {
        *counts.entry(u).or_insert(0usize) += 1
    }
    counts.into_iter().min_by_key(|x| std::cmp::Reverse(x.1)).map(|x| x.0)
}
fn units_in<U: Hash + Eq>(sheets: &[Sheet], fields: &[Field], unit: fn(&str) -> Option<U>) -> Option<U> {
    let mut units = vec![];
    for s in sheets {
        for (i, _) in s.fields.iter().enumerate().filter(|(_, f)| fields.contains(f)) {
            units.extend(s.lines.iter().take(300).filter_map(|l| unit(&re!(r"\d", "g").replace(l.cell(i), " "))))
        }
    }
    usual(units)
}
/// Fuelio writes 0 for kilometers and liters, 1 for miles and gallons, and 2 for British gallons. Fuel Log starts with 1.
fn settings_in(garages: &[&Sheet], from: Option<&str>) -> (Option<Distance>, Option<Measure>) {
    let first = usize::from(from == Some("Fuel Log"));
    let said = |field, words: &str| {
        garages
            .iter()
            .find_map(|s| {
                let i = if first == 1 { s.heads.iter().position(|h| h.words == words) } else { s.at(field) }?;
                s.lines.first()?.cells.get(i).filter(|c| !c.is_empty())
            })
            .map_or("", String::as_str)
    };
    let (d, v) = (said(DistanceUnit, "distance"), said(VolumeUnit, "volume"));
    let code = |s: &str| s.parse::<usize>().ok().filter(|_| re!(r"^\d$").test(s))?.checked_sub(first);
    (code(d).and_then(|i| [Km, Mi].get(i).copied()).or_else(|| distance_in(d)), code(v).and_then(|i| [L, Gal, UkGal].get(i).copied()).or_else(|| volume_in(v)))
}
/// Gas costs more than 2.60 a gallon nearly everywhere, and hardly more than that a liter.
fn by_price(sheets: &[Sheet], currency: &str) -> Option<Measure> {
    if !matches!(currency, "USD" | "CAD" | "EUR") {
        return None;
    }
    let mut prices: Vec<_> = sheets
        .iter()
        .flat_map(|s| {
            s.lines.iter().filter_map(move |l| {
                let get = |f| amount_of(cell_of(s, &l.cells, f), false).map(|a| a.value).filter(|&n| n != 0.);
                let volume = get(Volume)?;
                get(Price).or_else(|| Some(get(Cost)? / volume))
            })
        })
        .collect();
    prices.sort_by(f64::total_cmp);
    let m = *prices.get(prices.len() >> 1)?;
    if m > 2.6 && m < 12. { Some(Gal) } else { (m < 0.95 && m > 0.3).then_some(L) }
}
bridge! {
    "appOf" => |given| or_undefined(app_of(&given.get(0)?)),
    "isGarage" => |given| say(is_garage(&given.get(0)?, given.get::<Option<String>>(1)?.as_deref())),
    "isChecklist" => |given| say(is_checklist(&given.get(0)?)),
    "withKinds" => |given| say(with_kinds(given.get(0)?)),
    "carsListed" => |given| say(cars_listed(&given.get(0)?)),
    "factsOf" => |given| say(facts_of(&given.get(0)?, &given.get::<Vec<Sheet>>(1)?, &given.get(2)?, given.get(3)?)),
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fleet_name_includes_make_and_year() {
        let line = super::super::table_blocks::TableLine { cells: ["Blue", "2015", "Honda", "Civic"].map(String::from).to_vec(), ..Default::default() };
        let mut sheet = Sheet { fields: vec![Car, CarYear, Make, Model], ..Default::default() };
        sheet.lines.push(line.into());
        assert_eq!(cars_listed(&sheet), [("Blue".into(), "2015 Honda Civic".into())]);
    }
}
