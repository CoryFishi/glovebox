//! Finds out which car a paper is about, so that the owner doesn't have to say it.
use super::{
    made_out::{Known, rows_in},
    paper::{Listed, Visit},
    stack::read_in,
    visit_lines::lines_of,
    visit_vin::vin_end_of,
};
use crate::sort::InOrder;
use crate::{
    days::{days_between, may_be_same},
    js::{
        num::number,
        text::{nfkd, slice},
    },
    mileage::{Driving, Stand, contradicts, driving_of, km_on},
    name::{first_year, name_from, read_name, with_end},
    now::CarNow,
    records::{Paper, Piece, car_id},
    same::Same,
};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::collections::{HashMap, HashSet};

/// What a paper gives away about its car.
#[skip_serializing_none]
#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Traces {
    pub vin_end: Option<String>,
    pub named: Option<Named>,
    /// Its name can't be misread.
    pub is_clear: Option<bool>,
    /// What the odometer showed.
    pub stands: Vec<Stand>,
    pub days: Vec<String>,
    /// Ids of the cars whose log tells of it already.
    pub in_log_of: Option<Vec<String>>,
}
#[skip_serializing_none]
#[derive(Clone, Default, Serialize, Deserialize)]
pub struct Named {
    pub year: Option<String>,
    pub make: Option<String>,
    pub model: Option<String>,
    pub from: Option<Vec<Piece>>,
}
#[skip_serializing_none]
#[derive(Clone, Serialize)]
pub struct WhichCar {
    pub ask: &'static str,
    /// Ids, the likeliest first.
    pub choices: Vec<String>,
    /// The car on the paper, if it is none of these: '2012 Honda CR-V'
    pub other: Option<String>,
}
/// By the ids of the cars, or the names of those that aren't in the log yet.
pub type VinEnds = HashMap<String, HashSet<String>>;
#[derive(Clone, Serialize)]
#[serde(untagged)]
pub enum Which<'a> {
    Car(&'a CarNow),
    Ask(Same<WhichCar>),
}
impl PartialEq for Which<'_> {
    fn eq(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::Car(a), Self::Car(b)) => std::ptr::eq(*a, *b),
            (Self::Ask(a), Self::Ask(b)) => a.is(b),
            _ => false,
        }
    }
}
/// How the VIN of each car ends. The car says it itself, and so do its papers. The rest of a VIN is never kept: '…0417'
fn vin_ends_of(cars: &[CarNow]) -> VinEnds {
    let (mut seen, mut twice) = (HashSet::new(), HashSet::new());
    for paper in cars.iter().flat_map(|now| &now.papers) {
        if !seen.insert(&paper.hash) {
            twice.insert(&paper.hash);
        }
    }
    // A file about two cars lies with both of them.
    cars.iter()
        .map(|now| {
            let car = &now.car;
            let mut ends: HashSet<_> = car.vin_end.iter().cloned().chain(ends_in(&car.name)).collect();
            for p in now.papers.iter().filter(|p| !twice.contains(&p.hash)) {
                ends.extend(ends_on(p));
            }
            (car.id.clone(), ends)
        })
        .collect()
}
fn ends_on(paper: &Same<Paper>) -> Vec<String> {
    thread_local! {static KNOWN:Known<Paper,Option<Vec<String>>>=Known::default();}
    KNOWN.with(|known| {
        known.get(paper, || {
            let read = read_in(paper);
            let rows = rows_in(&read.pieces);
            let mut ends =
                rows.chunk_by(|a, b| a.page == b.page).filter_map(|group| vin_end_of(&lines_of(group)).filter(|s| s.sure).map(|s| s.value)).collect::<Vec<_>>();
            let mut clear = read.pieces.iter().filter(|p| p.sure.unwrap_or(1.) > CLEAR).map(|p| p.text.as_str());
            // The number of a payment can be as long as a VIN, and the end of a card looks just like it.
            if clear.clone().any(|s| re!(r"\bv\W?i\W?n\b|vehicle id|serial", "i").test(s)) {
                ends.extend(clear.by_ref().filter(|s| !re!(r"card|visa|amex|discover|acc(?:oun)?t", "i").test(s)).flat_map(ends_in));
            }
            ends
        })
    })
}
fn ends_in(text: &str) -> impl Iterator<Item = String> + '_ {
    re!(r"(?<![.…])…(\d{4})(?![\d.,])", "g").all(text).map(|m| m.or(1).into())
}
const CLEAR: f64 = 0.9;
fn present(s: &Option<String>) -> Option<&str> {
    s.as_deref().filter(|s| !s.is_empty())
}

/// in_view is the car on whose page the paper came in.
pub fn car_for<'a>(t: &Traces, cars: &'a [CarNow], in_view: Option<&str>, ends: Option<&VinEnds>) -> Which<'a> {
    let own;
    let ends = if let Some(ends) = ends {
        ends
    } else {
        own = vin_ends_of(cars);
        &own
    };
    let judged = judge(t, cars, in_view, ends);
    if let Some(end) = present(&t.vin_end) {
        let by_vin = judged
            .iter()
            .filter(|j| j.now.car.vin_end.as_deref() == Some(end) || (j.name != Fit::No && ends.get(&j.now.car.id).is_some_and(|known| known.contains(end))))
            .collect::<Vec<_>>();
        if let [one] = by_vin[..] {
            return Which::Car(one.now);
        }
    }
    let possible = judged.iter().filter(|j| j.possible).collect::<Vec<_>>();
    let named = possible.iter().copied().filter(|j| j.name == Fit::Yes).collect::<Vec<_>>();
    // Next to a Camry of 2023, one of 2022 is no slip.
    let exact = named
        .iter()
        .copied()
        .filter(|j| t.is_clear == Some(true) && read_name(&j.now.car.name).year.as_ref() == t.named.as_ref().and_then(|n| n.year.as_ref()))
        .collect::<Vec<_>>();
    let rest = if !exact.is_empty() {
        &exact
    } else if !named.is_empty() {
        &named
    } else {
        &possible
    };
    let by_miles = rest.iter().copied().filter(|j| j.miles == Fit::Yes).collect::<Vec<_>>();
    if let [one] = by_miles[..]
        && rest.iter().all(|j| j.miles != Fit::Unknown)
    {
        return Which::Car(one.now);
    }
    // A single trace against a car is enough to ask, because nothing speaks for it but that it was in view.
    let likely = rest.iter().copied().filter(|j| j.name != Fit::Doubt && (j.miles != Fit::No || j.name == Fit::Yes)).collect::<Vec<_>>();
    // On the page of a car that it can't be about, it doesn't go to another one without a word.
    let only = likely.iter().copied().find(|j| j.here).or_else(|| match likely.as_slice() {
        [one] if in_view.is_none_or(str::is_empty) || one.name == Fit::Yes || one.miles == Fit::Yes => Some(*one),
        _ => None,
    });
    let other = t.named.as_ref().and_then(|n| present(&n.model)).is_some() && named.is_empty();
    if let Some(one) = only
        && !other
    {
        return Which::Car(one.now);
    }
    Which::Ask(WhichCar { other: other.then(|| new_name_for(t, cars)), ..asking(&judged) }.into())
}
struct Judged<'a> {
    now: &'a CarNow,
    name: Fit,
    miles: Fit,
    here: bool,
    possible: bool,
}
fn judge<'a>(t: &Traces, cars: &'a [CarNow], in_view: Option<&str>, ends: &VinEnds) -> Vec<Judged<'a>> {
    cars.iter()
        .map(|now| {
            let car = &now.car;
            let name = name_fits(&car.name, t.named.as_ref());
            Judged {
                now,
                name,
                miles: miles_fit(&now.care.mileage, &t.stands),
                here: Some(car.id.as_str()) == in_view,
                possible: name != Fit::No && !is_other_vin(t, ends.get(&car.id)) && !is_too_early(&car.name, t),
            }
        })
        .collect()
}
fn is_other_vin(t: &Traces, ends: Option<&HashSet<String>>) -> bool {
    present(&t.vin_end).zip(ends).is_some_and(|(end, set)| !set.is_empty() && !set.contains(end))
}
fn asking(judged: &[Judged]) -> WhichCar {
    let mut possible = judged.iter().filter(|j| j.possible).collect::<Vec<_>>();
    if possible.is_empty() {
        possible.extend(judged)
    }
    possible.order_by_key(|j| {
        std::cmp::Reverse(i32::from(j.name == Fit::Yes) * 8 + i32::from(j.miles == Fit::Yes) * 4 + i32::from(j.here) * 2 - i32::from(j.miles == Fit::No))
    });
    WhichCar { ask: "car", choices: possible.iter().map(|j| j.now.car.id.clone()).collect(), other: None }
}
/// Another car of the same year and model can only be told apart by its VIN.
fn new_name_for(t: &Traces, cars: &[CarNow]) -> String {
    let name = t.named.as_ref().map(full_name).unwrap_or_default();
    if let Some(end) = present(&t.vin_end)
        && cars.iter().any(|now| now.car.id == car_id(&name))
    {
        with_end(&name, end)
    } else {
        name
    }
}
fn full_name(n: &Named) -> String {
    name_from(n.year.as_deref(), n.make.as_deref(), n.model.as_deref())
}

/// A car that a file is about, in the log or not.
struct Subject<'a> {
    which: Which<'a>,
    /// What the file knows about its mileage, next to the log.
    driving: Option<Driving>,
}
#[derive(Clone, Copy)]
enum By {
    Itself,
    Log,
    Mileage,
    File,
    Owner,
}
/// The car of each part of a file. named is the one that the file itself is named after. Next to parts that name their
/// car, one that names none doesn't go to the only car in the log, or to the one in view, without a word.
pub fn cars_for<'a>(given: &[Traces], cars: &'a [CarNow], named: Option<&str>, in_view: Option<&str>) -> Vec<Which<'a>> {
    let all = share_vin(given);
    let (found, ends) = one_by_one(&all, cars, named.or(in_view));
    let (naming, silent): (Vec<_>, Vec<_>) = (0..all.len()).partition(|&i| names_car(&all[i]));
    let mut told = IndexMap::new();
    // Goes by what was known before, so that the order of the parts makes no difference.
    let mut tell = |those: &[usize], by: By| {
        let about = subjects_of(&told, &all);
        let rest = cars
            .iter()
            .filter(|now| !about.iter().any(|s| s.which == Which::Car(now)))
            .map(|now| Subject { which: Which::Car(now), driving: None })
            .collect::<Vec<_>>();
        let now = those
            .iter()
            .copied()
            .filter(|i| !told.contains_key(i))
            .filter_map(|i| {
                let t = &all[i];
                let fits = |subjects: &[Subject<'a>]| {
                    subjects
                        .iter()
                        .filter_map(|s| {
                            let fit = can_be(s, t, &ends);
                            (fit != Fit::No).then(|| (s.which.clone(), fit))
                        })
                        .collect::<Vec<_>>()
                };
                let which = match by {
                    By::Itself => is_known(&found[i]).then(|| found[i].clone()),
                    By::Log => {
                        let [id] = t.in_log_of.as_deref()? else { return None };
                        if id.is_empty() || named.or(in_view).is_some_and(|hint| hint != id) {
                            return None;
                        }
                        fits(&about).into_iter().chain(fits(&rest)).find(|(which, _)| is_car(which, id)).map(|(which, _)| which)
                    }
                    By::Mileage => {
                        let mut fit = fits(&about).into_iter().chain(fits(&rest));
                        let (one, yes) = fit.next()?;
                        (yes == Fit::Yes && fit.next().is_none()).then_some(one)
                    }
                    By::File => {
                        let fit = fits(&about);
                        if let [(one, Fit::Yes)] = fit.as_slice() {
                            Some(one.clone())
                        } else {
                            let one = if let Some(view) = in_view.filter(|s| !s.is_empty()) {
                                fit.iter().find(|(w, _)| is_car(w, view))
                            } else if fit.len() == 1 {
                                fit.first()
                            } else {
                                None
                            };
                            let (one, _) = one?;
                            if fit.iter().skip(1).chain(fits(&rest).iter()).any(|(w, f)| w != one && *f == Fit::Yes) { None } else { Some(one.clone()) }
                        }
                    }
                    By::Owner => Some(Which::Ask(asking(&judge(t, cars, in_view, &ends)).into())),
                };
                which.map(|which| (i, which))
            })
            .collect::<Vec<_>>();
        told.extend(now)
    };
    tell(&silent, By::Log);
    if named.is_some_and(|n| !n.is_empty()) || naming.is_empty() {
        tell(&(0..all.len()).collect::<Vec<_>>(), By::Itself)
    } else {
        tell(&naming, By::Itself)
    }
    for by in [By::File, By::Log, By::Owner] {
        tell(&naming, by)
    }
    for by in [By::Mileage, By::File, By::Owner] {
        tell(&silent, by)
    }
    (0..all.len()).map(|i| told[&i].clone()).collect()
}

/// Which parts of a paper can be about the car that it lies with.
pub fn can_be_about(given: &[Traces], now: &CarNow) -> Vec<bool> {
    let (found, _) = one_by_one(&share_vin(given), std::slice::from_ref(now), None);
    let alone = !found.iter().any(|w| matches!(w,Which::Ask(a) if present(&a.other).is_some()));
    let here = Which::Car(now);
    let any = alone && found.contains(&here);
    found.iter().map(|w| *w == here || any).collect()
}
/// What each of them says by itself.
fn one_by_one<'a>(all: &[Traces], cars: &'a [CarNow], hint: Option<&str>) -> (Vec<Which<'a>>, VinEnds) {
    let mut ends = vin_ends_of(cars);
    let mut others = HashMap::new();
    let found = all
        .iter()
        .map(|t| {
            let one = car_for(t, cars, hint, Some(&ends));
            match &one {
                Which::Car(now) => {
                    // The next receipt in the same file can be for another car of the same model.
                    if let Some(end) = present(&t.vin_end) {
                        ends.entry(now.car.id.clone()).or_default().insert(end.into());
                    }
                    one
                }
                Which::Ask(ask) => {
                    let Some(name) = present(&ask.other) else { return one };
                    let other = if let Some(end) = present(&t.vin_end)
                        && is_other_vin(t, ends.get(name))
                    {
                        with_end(name, end)
                    } else {
                        name.into()
                    };
                    ends.entry(other.clone()).or_default().extend(present(&t.vin_end).map(String::from));
                    Which::Ask(others.entry(other.clone()).or_insert_with(|| ask.with(|a| a.other = Some(other))).clone())
                }
            }
        })
        .collect();
    (found, ends)
}
pub fn names_car(t: &Traces) -> bool {
    present(&t.vin_end).is_some() || t.named.as_ref().is_some_and(has_name)
}
fn has_name(n: &Named) -> bool {
    [&n.year, &n.make, &n.model].into_iter().any(|s| present(s).is_some())
}
fn is_known(w: &Which) -> bool {
    matches!(w, Which::Car(_)) || matches!(w,Which::Ask(a) if present(&a.other).is_some())
}
fn is_car(w: &Which, id: &str) -> bool {
    matches!(w,Which::Car(now) if now.car.id==id)
}
fn subjects_of<'a>(told: &IndexMap<usize, Which<'a>>, all: &[Traces]) -> Vec<Subject<'a>> {
    let mut groups: Vec<(Which, Vec<Stand>)> = vec![];
    for (&i, which) in told {
        if let Some((_, stands)) = groups.iter_mut().find(|(one, _)| one == which) {
            stands.extend_from_slice(&all[i].stands)
        } else {
            groups.push((which.clone(), all[i].stands.clone()))
        }
    }
    groups
        .into_iter()
        .map(|(which, mut stands)| {
            stands.order_by(|a, b| b.on.cmp(&a.on).then_with(|| b.km.total_cmp(&a.km)));
            Subject { which, driving: Some(driving_of(&stands)) }
        })
        .collect()
}
fn can_be(s: &Subject, t: &Traces, ends: &VinEnds) -> Fit {
    let (name, id, log) = match &s.which {
        Which::Car(now) => (now.car.name.as_str(), now.car.id.as_str(), Some(&now.care.mileage.driving)),
        Which::Ask(a) => {
            let name = a.other.as_deref().unwrap_or_default();
            (name, name, None)
        }
    };
    if matches!(name_fits(name, t.named.as_ref()), Fit::No | Fit::Doubt) || is_other_vin(t, ends.get(id)) || is_too_early(name, t) {
        return Fit::No;
    }
    let mut fit = Fit::Unknown;
    for one in log.into_iter().chain(&s.driving) {
        match miles_fit(one, &t.stands) {
            Fit::No => return Fit::No,
            Fit::Yes => fit = Fit::Yes,
            _ => {}
        }
    }
    fit
}
/// In a file with a single VIN, what names the same car without saying its VIN is about that very car.
fn share_vin(all: &[Traces]) -> std::borrow::Cow<'_, [Traces]> {
    let ends = all.iter().filter_map(|t| t.vin_end.as_deref()).collect::<HashSet<_>>();
    let name = all
        .iter()
        .find(|t| present(&t.vin_end).is_some() && t.named.as_ref().and_then(|n| present(&n.model)).is_some())
        .and_then(|t| t.named.as_ref())
        .map(full_name)
        .unwrap_or_default();
    let Some(&end) = ends.iter().next().filter(|s| !s.is_empty() && ends.len() == 1 && !name.is_empty()) else { return all.into() };
    let mut shared = std::borrow::Cow::Borrowed(all);
    for (i, t) in all.iter().enumerate() {
        if present(&t.vin_end).is_none() && name_fits(&name, t.named.as_ref()) == Fit::Yes {
            shared.to_mut()[i].vin_end = Some(end.into())
        }
    }
    shared
}

pub fn traces_of(v: &Visit) -> Traces {
    let day = v.on.as_ref().filter(|s| s.sure).map(|s| s.value.clone());
    Traces {
        vin_end: v.vin_end.as_ref().filter(|s| s.sure).map(|s| s.value.clone()),
        named: v.car.as_ref().map(|c| Named { year: c.year.clone(), make: c.make.clone(), model: c.model.clone(), from: Some(c.from.clone()) }),
        is_clear: Some(v.car.as_ref().is_some_and(|c| c.from.iter().all(|p| p.sure.unwrap_or(1.) > CLEAR))),
        stands: day.clone().zip(v.odometer.as_ref().filter(|s| s.sure)).map(|(on, s)| Stand { on, km: s.value }).into_iter().collect(),
        days: day.into_iter().collect(),
        in_log_of: None,
    }
}
pub fn named_as(name: &str) -> Named {
    let n = read_name(name);
    Named { year: n.year, make: n.make, model: Some(n.model), from: None }
}
/// What a spreadsheet says about the one car that it calls by this name.
pub fn traces_in(entries: &[Listed], name: Option<&str>) -> Traces {
    let mut traces = Traces { named: name.filter(|s| !s.is_empty()).map(named_as), is_clear: Some(true), ..Traces::default() };
    for one in entries {
        if let Some(on) = one.filled.on().filter(|s| !s.is_empty()) {
            traces.days.push(on.into());
            if let Some(km) = one.filled.odometer() {
                traces.stands.push(Stand { on: on.into(), km })
            }
        }
    }
    traces
}
fn squash(text: &str) -> String {
    re!(r"[^a-z0-9]", "g").replace(&nfkd(text).to_lowercase(), "").into_owned()
}
fn make_of(make: &str) -> String {
    let make = squash(make);
    match make.as_str() {
        "chevy" => "chevrolet".into(),
        "vw" => "volkswagen".into(),
        "mercedesbenz" => "mercedes".into(),
        _ => make,
    }
}
/// Papers cut long names short: 'PONT', 'CHEV'.
fn is_same_make(a: &str, b: &str) -> bool {
    a.len() > 2 && b.len() > 2 && (a.starts_with(b) || b.starts_with(a))
}
/// 'Civic' for 'Civic Hybrid Sport', and 'Grand Cherokee' for 'Grand Cherokee Laredo'
fn head_of(model: &str) -> String {
    let mut parts = model.split(' ').map(squash).filter(|s| !s.is_empty());
    let first = parts.next().unwrap_or_default();
    // They begin the names of several models, so they tell nothing apart.
    if re!(r"^(model|grand|land|santa|monte|town|new|the|le|la|el|c|e|s|x|f)$").test(&first) { first + &parts.next().unwrap_or_default() } else { first }
}
/// The car that a file or a sheet is named after: 'Torrent oil change.pdf'. None if it could be several of them.
pub fn car_named_in<'a>(text: &str, cars: &'a [CarNow]) -> Option<&'a CarNow> {
    let mut named = cars.iter().filter(|now| is_named(text, &read_name(&now.car.name).model));
    let first = named.next()?;
    named.next().is_none().then_some(first)
}
/// Whether a model is named somewhere in a text. Some people write 'CR-V', others 'CRV' or 'cr v'.
fn is_named(text: &str, model: &str) -> bool {
    let text = nfkd(text).to_lowercase();
    let words = re!(r"[^a-z0-9]+").split(&text).into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>();
    let head = head_of(model);
    (0..words.len()).any(|start| (1..=3).any(|n| words[start..(start + n).min(words.len())].concat() == head))
}

#[derive(Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Fit {
    Yes,
    No,
    Doubt,
    Unknown,
}
fn name_fits(name: &str, said: Option<&Named>) -> Fit {
    let Some(said) = said.filter(|n| has_name(n)) else { return Fit::Unknown };
    let own = read_name(name);
    let years = present(&own.year).zip(present(&said.year)).map_or(0., |(a, b)| (number(a) - number(b)).abs());
    if let Some(model) = present(&said.model) {
        let same = squash(model).starts_with(&head_of(&own.model)) || squash(&own.model).starts_with(&head_of(model)) || is_named(model, &own.model);
        // One year is easily misread. More than that is another car of the same model.
        return if same && years <= 1. { Fit::Yes } else { Fit::No };
    }
    if let Some((a, b)) = present(&own.make).zip(present(&said.make))
        && !is_same_make(&make_of(a), &make_of(b))
    {
        return Fit::Doubt;
    }
    if years <= 1. { Fit::Yes } else { Fit::Doubt }
}

/// Kilometers that a mileage may be away from what the log expects, and how much more for each day to its next reading.
const NEAR: (f64, f64) = (3000., 60.);
const FAR: (f64, f64) = (20_000., 150.);
/// Of a long list, this many readings say as much as all of them.
const ENOUGH: usize = 60;
pub fn miles_fit(mileage: &Driving, stands: &[Stand]) -> Fit {
    if stands.is_empty() || mileage.stands.is_empty() {
        return Fit::Unknown;
    }
    let (mut no, mut yes, mut count) = (0, 0, 0);
    for stand in stands.iter().step_by(stands.len().div_ceil(ENOUGH)) {
        let others = mileage.stands.iter().filter(|s| !may_be_same(&s.on, &stand.on));
        let before = others.clone().find(|s| s.on <= stand.on);
        let after = others.rev().find(|s| s.on > stand.on);
        let around = [mileage.stands.iter().find(|s| s.on <= stand.on), mileage.stands.iter().rfind(|s| s.on >= stand.on)];
        let days = around.into_iter().flatten().map(|s| days_between(&s.on, &stand.on).abs()).fold(f64::INFINITY, f64::min);
        let off = (stand.km - km_on(mileage, &stand.on).unwrap_or_default()).abs();
        let within = |(km, daily): (f64, f64)| off <= km + daily * days;
        if [before, after].into_iter().flatten().any(|s| contradicts(std::slice::from_ref(s), stand).is_some()) || !within(FAR) {
            no += 1
        } else if within(NEAR) {
            yes += 1
        }
        count += 1;
    }
    if no * 2 > count {
        Fit::No
    } else if yes * 2 >= count {
        Fit::Yes
    } else {
        Fit::Unknown
    }
}
/// Whether the car wasn't built yet. In a long list, a few days may be slips of the keys.
fn is_too_early(name: &str, t: &Traces) -> bool {
    first_year(name).is_some_and(|first| t.days.iter().filter(|day| number(slice(day, 0, Some(4))) < first).count() * 5 > t.days.len())
}
#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Hint {
    named: Option<String>,
    in_view: Option<String>,
}
#[derive(Deserialize)]
struct Ends {
    #[serde(rename = "$set")]
    values: HashSet<String>,
}
#[derive(Deserialize)]
struct Map {
    #[serde(rename = "$map")]
    pairs: Vec<(String, Ends)>,
}
bridge! {
    "carFor"=>|g|{
        let cars:Vec<CarNow>=g.get(1)?;
        let ends=g.get::<Option<Map>>(3)?.map(|m|m.pairs.into_iter().map(|(id,set)|(id,set.values)).collect());
        match car_for(&g.get(0)?,&cars,g.get::<Option<String>>(2)?.as_deref(),ends.as_ref()){
            Which::Car(now)=>Ok(serde_json::json!({"car":say(now)?})),
            Which::Ask(ask)=>say(ask)
        }
    },
    "carsFor"=>|g|{let h=g.get::<Option<Hint>>(2)?.unwrap_or_default();say(cars_for(&g.get::<Vec<_>>(0)?,&g.get::<Vec<_>>(1)?,h.named.as_deref(),h.in_view.as_deref()))},
    "canBeAbout"=>|g|say(can_be_about(&g.get::<Vec<_>>(0)?,&g.get(1)?)),
    "namesCar"=>|g|say(names_car(&g.get(0)?)),
    "tracesOf"=>|g|say(traces_of(&g.get(0)?)),
    "namedAs"=>|g|say(named_as(&g.get::<String>(0)?)),
    "tracesIn"=>|g|say(traces_in(&g.get::<Vec<_>>(0)?,g.get::<Option<String>>(1)?.as_deref())),
    "carNamedIn"=>|g|say(car_named_in(&g.get::<String>(0)?,&g.get::<Vec<_>>(1)?)),
    "milesFit"=>|g|say(miles_fit(&g.get(0)?,&g.get::<Vec<_>>(1)?)),
}
