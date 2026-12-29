//! Which car, entry or cause is meant. Guessing would change the wrong one, so in doubt these ask.
use glovebox_core::{
    find::rank,
    js::text,
    re,
    records::{CarRecord, Entry},
    same::Same,
};
use glovebox_files::Done;
use std::path::Path;

/// The items with some of these words, the best first. Endings and small typos don't matter.
pub fn with_some<T: Clone>(typed: &str, items: &[T], name: impl Fn(&T) -> String) -> Vec<T> {
    let words = items.iter().map(name).enumerate().collect::<Vec<_>>();
    rank(typed, &words, |(_, s)| vec![(s.as_str(), 1.)]).into_iter().map(|(i, _)| items[i].clone()).collect()
}
/// Only the items with all of these words.
pub fn with_every<T: Clone>(typed: &str, items: &[T], name: impl Fn(&T) -> String) -> Vec<T> {
    let words = re!(r"\s+").split(typed);
    items.iter().filter(|item| words.iter().all(|word| !with_some(word, std::slice::from_ref(*item), &name).is_empty())).cloned().collect()
}
/// The items that a few words stand for.
pub fn meant<T: Clone>(typed: &str, items: &[T], name: impl Fn(&T) -> String) -> Vec<T> {
    let same: Vec<_> = items.iter().filter(|one| name(one).to_lowercase() == text::trim(typed).to_lowercase()).cloned().collect();
    if !same.is_empty() {
        return same;
    }
    // 'Front pads' is only one of two kinds of pads, although some of it fits both.
    let all = with_every(typed, items, &name);
    if all.is_empty() { with_some(typed, items, name) } else { all }
}
/// What the tools call an entry: its id without the car.
pub fn key_of(id: &str) -> &str {
    id.split_once('/').map_or(id, |(_, key)| key)
}
/// The one entry that a key or words from its name stand for. `what` is what the list holds: 'open problem'.
pub fn pick(wanted: &str, entries: &[Entry], name: impl Fn(&Entry) -> String, what: &str) -> Done<Entry> {
    let list = |entries: &[Entry]| entries.iter().map(|e| format!("“{}” (key {})", name(e), key_of(e.id()))).collect::<Vec<_>>().join(", ");
    if let Some(e) = entries.iter().find(|e| [key_of(e.id()), e.id()].contains(&text::trim(wanted))) {
        return Ok(e.clone());
    }
    if entries.is_empty() {
        return Err(format!("This car has no {what}.").into());
    }
    let matches = meant(wanted, entries, &name);
    match matches.as_slice() {
        [] => Err(format!("No {what} fits “{wanted}”. There is: {}.", list(entries)).into()),
        [one] => Ok(one.clone()),
        _ => Err(format!("“{wanted}” fits several: {}. Use the key of the right one, and ask the owner if that isn’t clear.", list(&matches)).into()),
    }
}
pub fn empty_text(root: &Path) -> String {
    format!(
        "No cars in {} yet. In Glovebox, add a car. If there is one already, it is kept in another folder: choose this one under “Your data”.",
        root.display()
    )
}
/// `wanted` may be missing if there is only one car.
pub fn car_named(wanted: Option<&str>, cars: &[Same<CarRecord>], root: &Path) -> Done<Same<CarRecord>> {
    let names = |cars: &[Same<CarRecord>]| {
        cars.iter()
            .map(|c| match c.nickname.as_deref().filter(|s| !s.is_empty()) {
                Some(n) => format!("{} (“{n}”)", c.name),
                None => c.name.clone(),
            })
            .collect::<Vec<_>>()
            .join(", ")
    };
    let Some(first) = cars.first() else { return Err(empty_text(root).into()) };
    let Some(wanted) = wanted else {
        return if cars.len() == 1 { Ok(first.clone()) } else { Err(format!("There are several cars, so say which one is meant: {}.", names(cars)).into()) };
    };
    let typed = text::trim(wanted).to_lowercase();
    let words = re!(r"[^\p{L}\p{N}]+", "u").split(&typed);
    let mut matches: Vec<_> = cars
        .iter()
        .filter(|c| c.id == typed || c.name.to_lowercase() == typed || c.nickname.as_ref().is_some_and(|n| n.to_lowercase() == typed))
        .cloned()
        .collect();
    if matches.is_empty() {
        matches = cars
            .iter()
            .filter(|c| {
                let both = format!("{} {}", c.name, c.nickname.as_deref().unwrap_or_default()).to_lowercase();
                words.iter().all(|word| both.contains(word))
            })
            .cloned()
            .collect();
    }
    match matches.as_slice() {
        [] => Err(format!("There is no car called “{wanted}” in {}. Cars: {}.", root.display(), names(cars)).into()),
        [one] => Ok(one.clone()),
        _ => Err(format!("“{wanted}” fits several cars: {}. Use the full name.", names(&matches)).into()),
    }
}
