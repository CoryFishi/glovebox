//! Turns the lines of a spreadsheet or a printed history into entries of the log. Nobody wants to look over hundreds of them.
use super::{
    filing::{filled_up, is_same_sum},
    paper::Listed,
    twins::{Read, number_in, number_on, twin_of},
};
use crate::sort::InOrder;
use crate::{
    days::{days_between, is_day},
    js::{
        Date,
        num::number,
        text::{len, locale_compare, slice, trim},
    },
    mileage::Stand,
    name::first_year,
    now::CarNow,
    records::{self, Auto, Entry, Kind, Paper, free_moment, new_entry_of, parse_record},
    same::Same,
};
use indexmap::{IndexMap, IndexSet};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
#[derive(Serialize, Default)]
pub struct FiledList {
    /// All that has to be saved, new and changed ones.
    pub entries: Vec<Entry>,
    pub added: usize,
    /// Lines that the log had already.
    pub known: usize,
    /// Lines that can't be right for this car.
    pub left: Vec<Listed>,
}
fn day_in(one: &Listed) -> Option<&str> {
    one.filled.on().filter(|s| !s.is_empty())
}

/// Wrong are those whose mileage can't be right. Of a reading alone, nothing is left then.
pub struct SortedOut {
    pub possible: Vec<usize>,
    pub wrong: IndexSet<usize>,
    pub left: Vec<usize>,
}
pub fn sorted_out(listed: &[Listed], now: &CarNow) -> SortedOut {
    let first = first_year(&now.car.name).unwrap_or(0.);
    let possible = listed
        .iter()
        .map(|one| day_in(one).is_none_or(|on| is_day(on) && on <= now.care.today.as_str() && number(slice(on, 0, Some(4))) >= first))
        .collect::<Vec<_>>();
    let wrong = outliers(listed.iter().enumerate().filter(|(i, _)| possible[*i]), &now.care.mileage.stands);
    let (possible, left) = (0..listed.len()).partition(|&i| possible[i] && !(listed[i].kind() == Kind::Mileage && wrong.contains(&i)));
    SortedOut { possible, wrong, left }
}
pub fn file_listed(listed: &[Listed], papers: &[String], now: &CarNow, at: Date) -> Result<FiledList, String> {
    let SortedOut { mut possible, wrong, left } = sorted_out(listed, now);
    // What happened first also gets the earliest moment, so that two entries of one day keep their order.
    let mut moments = HashMap::new();
    let mut next_moment = |kind| {
        let free = free_moment(now.entries.iter().map(Entry::id), kind, &now.car.id, Some(*moments.get(&kind).unwrap_or(&at)), -1);
        moments.insert(kind, Date(free.0 - 1000));
        free
    };
    let mut result = FiledList { left: left.into_iter().map(|i| listed[i].clone()).collect(), ..Default::default() };
    let mut changes = IndexMap::new();
    possible.reverse();
    possible.order_by(|&a, &b| locale_compare(day_in(&listed[b]).unwrap_or("9"), day_in(&listed[a]).unwrap_or("9")));
    for i in possible {
        let one = &listed[i];
        let is_wrong = wrong.contains(&i);
        let mut unsure = one.unsure.iter().flatten().cloned().collect::<IndexSet<_>>();
        if is_wrong {
            unsure.insert("odometer".into());
        }
        let filled = if is_wrong {
            match &one.filled {
                Entry::Work(w) => Entry::Work(w.with(|w| w.odometer = None)),
                Entry::Fuel(f) => Entry::Fuel(f.with(|f| f.odometer = None)),
                Entry::Noticed(n) => Entry::Noticed(n.with(|n| n.odometer = None)),
                other => other.clone(),
            }
        } else {
            one.filled.clone()
        };
        if let Some(twin) = known_as(one, now, &[]) {
            result.known += 1;
            let latest = changes.get(twin.id()).unwrap_or(&twin);
            if !matches!(latest, Entry::Work(_) | Entry::Fuel(_)) || latest.kind() != one.kind() {
                continue;
            }
            let fuller = filled_up(latest, records::filled_in(&filled), papers, &[])?;
            if says_more(&fuller, latest) {
                changes.insert(twin.id().to_owned(), fuller);
            }
            continue;
        }
        let mut filled = filled.with_papers(Some(papers.to_vec()));
        if !unsure.is_empty() {
            filled = filled.with_auto(Some(Auto { unsure: Some(unsure.into_iter().collect()), ..Default::default() }))
        }
        let entry = new_entry_of(&now.car.id, &filled, Some(next_moment(one.kind())));
        if parse_record(serde_json::to_value(&entry).map_err(|e| e.to_string())?).is_none() {
            result.left.push(one.clone());
            continue;
        }
        result.added += 1;
        result.entries.push(entry);
    }
    result.entries.extend(changes.into_values());
    result.left.order_by(|a, b| a.line.zip(b.line).map_or(std::cmp::Ordering::Equal, |(a, b)| a.total_cmp(&b)));
    Ok(result)
}
/// A list only goes to the entries that it adds something to.
pub fn says_more(after: &Entry, before: &Entry) -> bool {
    fn said(entry: &Entry) -> String {
        let mut value = serde_json::to_value(entry).unwrap_or_default();
        if let Some(fields) = value.as_object_mut() {
            fields.shift_remove("at");
            fields.shift_remove("papers");
        }
        value.to_string()
    }
    said(after) != said(before)
}
/// The entry of the log that says the same, so that the same export can be read in again every month. Papers can tell its invoice number.
pub fn known_as(one: &Listed, now: &CarNow, papers: &[Same<Paper>]) -> Option<Entry> {
    fn same_text(a: &str, b: &str) -> bool {
        !a.is_empty() && !b.is_empty() && trim(a).to_lowercase() == trim(b).to_lowercase()
    }
    if let Entry::Work(w) = &one.filled {
        let read = Read { is_typed: true, ..Read::from(&**w) };
        let invoice = number_in(w.text.as_deref()).or_else(|| number_on(papers));
        return twin_of(&read, invoice.as_ref(), &now.entries, &now.papers).map(Entry::Work);
    }
    now.entries
        .iter()
        .find(|e| match (&one.filled, e) {
            (Entry::Fuel(a), Entry::Fuel(b)) => a.on == b.on && ((a.liters - b.liters).abs() < 0.2 || is_same_sum(b.cost.as_ref(), a.cost.as_ref())),
            (Entry::Mileage(a), b) => b.on() == Some(&a.on) && b.odometer().is_some_and(|km| (km - a.odometer).abs() <= 2.),
            (Entry::Note(a), Entry::Note(b)) => same_text(&a.text, &b.text),
            (Entry::Todo(a), Entry::Todo(b)) => {
                same_text(&a.text, &b.text)
                    || (a.done.as_deref().is_none_or(str::is_empty)
                        && b.done.as_deref().is_none_or(str::is_empty)
                        && b.job.as_ref().is_some_and(|s| !s.is_empty())
                        && a.job == b.job)
            }
            (Entry::Noticed(a), Entry::Noticed(b)) => {
                a.on == b.on
                    && ((b.symptom.as_ref().is_some_and(|s| !s.is_empty()) && b.symptom == a.symptom)
                        || a.text.as_deref().zip(b.text.as_deref()).is_some_and(|(a, b)| same_text(a, b)))
            }
            _ => false,
        })
        .cloned()
}
/// Nobody drives more than this day after day.
const TOO_FAST: f64 = 1500.;
/// The log weighs more than a line of a file, because the owner or the car itself said it.
const LOGGED: usize = 3;
/// Lines whose mileage can't be right, because an odometer never runs backwards. As few as possible are called wrong.
fn outliers<'a>(listed: impl Iterator<Item = (usize, &'a Listed)>, stands: &[Stand]) -> IndexSet<usize> {
    struct Reading {
        day: f64,
        km: f64,
        one: Option<usize>,
        weight: usize,
    }
    let day = |on: &str| days_between("1970-01-01", on);
    let mut all = listed
        .filter_map(|(i, one)| {
            let on = day_in(one).filter(|s| len(s) == 10)?;
            Some(Reading { day: day(on), km: one.filled.odometer()?, one: Some(i), weight: 1 })
        })
        .collect::<Vec<_>>();
    let read = all.iter().filter_map(|r| r.one).collect::<Vec<_>>();
    all.extend(stands.iter().filter(|s| len(&s.on) == 10).map(|s| Reading { day: day(&s.on), km: s.km, one: None, weight: LOGGED }));
    all.order_by(|a, b| a.day.total_cmp(&b.day).then_with(|| a.km.total_cmp(&b.km)));
    // For each reading, the best row of readings that ends with it and never goes down.
    let mut best = all.iter().map(|r| (r.weight, None)).collect::<Vec<_>>();
    let mut top = None;
    for (i, stand) in all.iter().enumerate() {
        for (j, from) in all[..i].iter().enumerate() {
            let steady = from.km <= stand.km && stand.km - from.km <= TOO_FAST * (stand.day - from.day + 1.);
            if steady && best[j].0 + stand.weight > best[i].0 {
                best[i] = (best[j].0 + stand.weight, Some(j))
            }
        }
        if top.is_none_or(|j: usize| best[i].0 > best[j].0) {
            top = Some(i)
        }
    }
    let mut kept = HashSet::new();
    while let Some(i) = top {
        if let Some(one) = all[i].one {
            kept.insert(one);
        }
        top = best[i].1
    }
    read.into_iter().filter(|i| !kept.contains(i)).collect()
}

/// The lines of each car that a file is about, by what it calls the car.
pub fn by_car(listed: &[Listed]) -> IndexMap<Option<String>, Vec<Listed>> {
    let mut cars = IndexMap::<_, Vec<_>>::new();
    for one in listed {
        cars.entry(one.car.clone()).or_default().push(one.clone())
    }
    cars
}
bridge! {
    "sortedOut"=>|g|{
        let listed:Vec<Listed>=g.get(0)?;
        let SortedOut{possible,wrong,left}=sorted_out(&listed,&g.get(1)?);
        let at=|i:usize|&listed[i];
        Ok(serde_json::json!({"possible":say(possible.into_iter().map(at).collect::<Vec<_>>())?,"wrong":say_set(wrong.into_iter().map(at))?,"left":say(left.into_iter().map(at).collect::<Vec<_>>())?}))
    },
    "fileListed"=>|g|say(file_listed(&g.get::<Vec<_>>(0)?,&g.get::<Vec<_>>(1)?,&g.get(2)?,g.get(3)?)?),
    "saysMore"=>|g|say(says_more(&g.get(0)?,&g.get(1)?)),
    "knownAs"=>|g|or_undefined(known_as(&g.get(0)?,&g.get(1)?,&g.get::<Option<Vec<_>>>(2)?.unwrap_or_default())),
    "byCar"=>|g|say_map(by_car(&g.get::<Vec<_>>(0)?).into_iter().map(|(name,listed)|(name.map(serde_json::Value::from).unwrap_or_else(||serde_json::json!({"$undef":true})),listed))),
}
