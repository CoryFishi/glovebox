//! Cars that only the words of a line tell apart: 'Civic oil change', 'New battery (truck)'.
use super::{
    table_cars::{Rank, called_among_words, is_car_name, is_same_car, squash},
    table_columns::Sheet,
    table_groups::group_by,
    table_heads::{Field::*, Head},
    table_numbers::{amount_of, is_amount},
    table_work::{is_work, work_in},
    visit_words::Cache,
};
use crate::js::text::len;
use indexmap::{IndexMap, IndexSet};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;
/// Cars that only the words of a line tell apart: 'Civic oil change', 'New battery (truck)'.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Beside {
    pub name: String,
    /// The words without it.
    pub rest: String,
}
/// 'Truck' and 'Kim’s car' are cars, but 'Trailer hitch' and 'Dave’s tire shop' are about something else.
static KIND: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"(?:\b(?:truck|van|suv|pick-?up)|['’]s? car|\bcar ?#? ?\d)$", "i"));
/// What only sounds like a car.
static BRAND: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"\b(?:optima\b.*\bbatter|batter\w*\b.*\boptima|goodyear wrangler|michelin defender|liberty mutual|truck stop)", "i")
});
static EDGE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^[\s:–—,|/([-]+|[\s:–—,|/()[\]-]+$", "g"));
static PAID: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:gas|fuel|fill[- ]?up|payment|parking|tolls?|tickets?|loan|lease|tags?|title|plates?)\b", "i"));

/// Looking for a name takes long, and most lines have none.
fn can_name(word: &str) -> bool {
    static KNOWN: LazyLock<Cache<bool>> = LazyLock::new(Cache::default);
    KNOWN.get(word, |w| {
        re!(r"\b(?:truck|van|suv|pick-?up|car|grand|santa|monte|crown|town|park|range|model|series|cruiser|f)\b", "i").test(w)
            || is_car_name(&format!("{} x", EDGE.replace(w, "")))
    })
}
fn name_in(text: &str) -> Option<String> {
    let own = EDGE.replace(text, "");
    let own = re!("^(?:the|my|our) ", "i").replace(&own, "");
    // 'Silverado - front' isn't only a name.
    if re!(r"[:–—|,;(/]|\s-\s").test(&own) {
        return None;
    }
    let called = called_among_words(&own, false)?;
    (squash(&called.name) == squash(&own) && (called.is == Rank::Car || KIND.test(&own))).then_some(called.name)
}
/// The car at the beginning or at the end of a text, or if the text is nothing else.
pub fn car_beside(text: &str) -> Option<Beside> {
    if len(text) > 150 || !text.split(' ').any(can_name) || BRAND.test(text) {
        return None;
    }
    let words: Vec<_> = text.split(' ').collect();
    // 'Honda Civic' comes before 'Civic'.
    for n in (1..=5).rev() {
        let (start, after) = words.split_at(n.min(words.len()));
        let (before, end) = words.split_at(words.len().saturating_sub(n));
        for (own, others) in [(start, after), (end, before)] {
            if let Some(name) = name_in(&own.join(" ")) {
                let rest = EDGE.replace(&re!(" (?:for|on|in|to)$", "i").replace(&others.join(" "), ""), "").into_owned();
                return Some(Beside { name, rest });
            }
        }
    }
    None
}
/// Above the column with the cars from the words.
pub static BESIDE: LazyLock<Head> = LazyLock::new(Head::default);
/// Adds a column for the car if the words or the notes of a table name it.
pub fn with_cars_read(mut sheet: Sheet) -> Sheet {
    if sheet.has(Car) {
        return sheet;
    }
    let columns: Vec<_> = [What, Notes].into_iter().filter_map(|f| sheet.at(f)).collect();
    let beside: Vec<_> = sheet.lines.iter().map(|l| columns.iter().find_map(|&i| Some((i, car_beside(l.cell(i))?)))).collect();
    let names: IndexSet<_> = beside.iter().flatten().filter(|(_, c)| c.rest.is_empty() || is_about(&c.rest)).map(|(_, c)| c.name.as_str()).collect();
    // 'Civic' and '2012 Honda Civic' are the same one.
    let mut cars: IndexMap<&str, &str> = IndexMap::new();
    for name in names {
        let same = cars.values().copied().find(|car| car.to_lowercase() == name.to_lowercase() || is_same_car(car, name)).unwrap_or(name);
        cars.insert(name, same);
    }
    let said: Vec<_> = beside.iter().map(|p| cars.get(p.as_ref()?.1.name.as_str()).copied()).collect();
    let odometer = sheet.at(Odometer);
    let stands: Vec<_> = sheet
        .lines
        .iter()
        .map(|l| {
            let c = l.cell(odometer?);
            if is_amount(c) { Some(amount_of(c, false)?.value) } else { None }
        })
        .collect();
    let all: IndexSet<_> = cars.values().copied().collect();
    let several = are_several(&said, &stands);
    if all.is_empty() || (several != Some(true) && said.iter().flatten().count() * 2 < sheet.lines.len()) {
        return sheet;
    }
    // 'Truck' alone is what every truck is called.
    let named: Vec<_> = all.iter().copied().filter(|n| !KIND.test(n)).collect();
    let one = !several.unwrap_or(all.len() > 1);
    if one && named.len() != 1 {
        return sheet;
    }
    let width = sheet.heads.len();
    sheet.heads.push(BESIDE.clone());
    sheet.fields.push(Car);
    for (i, l) in sheet.lines.iter_mut().enumerate() {
        let mut cells = l.cells.clone();
        cells.resize(width, String::new());
        cells.push(if said[i].is_some() && one { named[0] } else { said[i].unwrap_or("") }.to_owned());
        if said[i].is_some()
            && let Some((j, car)) = &beside[i]
            && let Some(cell) = cells.get_mut(*j)
        {
            *cell = car.rest.clone()
        }
        *l = l.with_cells(cells)
    }
    sheet
}
fn is_about(text: &str) -> bool {
    PAID.test(text) || is_work(text) || !work_in(text).jobs.is_empty()
}
/// What the mileage says about it. 'Truck' between the lines about an F-150 is that one if all of it goes up. `undefined` if it doesn't say anything.
fn are_several(cars: &[Option<&str>], stands: &[Option<f64>]) -> Option<bool> {
    let read: Vec<_> = cars.iter().zip(stands).filter_map(|(&c, &s)| Some((c, s.filter(|&n| n != 0.)?))).collect();
    let changes = read.windows(2).filter(|p| p[0].0 != p[1].0).count();
    let steady = |some: &[(Option<&str>, f64)], way: f64| some.windows(2).all(|p| (p[1].1 - p[0].1) * way >= 0.);
    // The newest line can be the first one.
    let ways = [1., -1.];
    if ways.iter().any(|&w| steady(&read, w)) {
        return (changes > 2).then_some(false);
    }
    let own = group_by(read, |v, _| v.0);
    (changes > 1 && ways.iter().any(|&w| own.values().all(|s| steady(s, w)))).then_some(true)
}
bridge! {
    "carBeside" => |given| or_undefined(car_beside(&given.get::<String>(0)?)),
    "withCarsRead" => |given| say(with_cars_read(given.get(0)?)),

    "BESIDE" => |given| say(&*BESIDE),
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn car_at_either_end() {
        for (s, name, rest) in [("Civic oil change", "Civic", "oil change"), ("New battery (truck)", "Truck", "New battery")] {
            assert_eq!(car_beside(s), Some(Beside { name: name.into(), rest: rest.into() }))
        }
    }
}
