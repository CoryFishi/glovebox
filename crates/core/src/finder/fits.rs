//! What fits a car, as far as its manual or a maker's catalog says so. Nothing here is a guess from a similar car.
use super::{
    numbers::{NUMBERS, PartNumber},
    supplies::Supply,
};
use crate::sort::InOrder;
use crate::{
    care::Care,
    find::rank,
    format::Units,
    js::Num,
    models::{Drive, Fact, Model, Tells, value::fact_parts},
    records::Plan,
    words::{listed, lower},
};
use indexmap::{IndexMap, IndexSet};
use serde::{Deserialize, Serialize};
#[serde_with::skip_serializing_none]
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Fit {
    /// 'ACDelco PF47'
    pub value: String,
    /// As in the facts of the manual. Missing for what the store has to be asked for.
    pub tells: Option<Tells>,
    /// What it is for, where the name of the part doesn't say it: 'Driver', 'Amount with a new filter'.
    pub name: Option<String>,
    /// What the car has to have for it, as long as nobody knows whether it does: 'the 3.4-liter V6', 'all-wheel drive'.
    pub only: Option<Vec<String>>,
    /// How many to buy, if the catalog says that the car takes several at once: '2'
    pub amount: Option<String>,
    pub note: Option<String>,
    /// What fits just as well: its new number, or what another brand has for it.
    pub or: Option<Vec<Fit>>,
    /// Every car that takes this very number.
    pub shared_with: Option<Vec<SharedCar>>,
    pub source: Source,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum From {
    Manual,
    Catalog,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Source {
    pub is: From,
    pub name: String,
    pub url: String,
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SharedCar {
    pub make: String,
    pub model: String,
    pub from: f64,
    pub to: f64,
    pub engine: Option<String>,
}
#[derive(Deserialize, Default)]
pub struct Known {
    pub model: Option<&'static Model>,
    pub plan: Option<crate::same::Same<Plan>>,
}
impl std::convert::From<&Care> for Known {
    fn from(c: &Care) -> Self {
        Known { model: c.model, plan: c.plan.clone() }
    }
}
/// What is known about a part for this car, what to ask for first. With a job, only what the manual says there counts.
pub fn fits_of(supply: &Supply, care: &Known, job: Option<&str>) -> Vec<Fit> {
    let Some(model) = care.model else { return vec![] };
    let chosen = care.plan.as_ref().and_then(|p| p.engine.as_deref());
    let known = model.engines.iter().any(|e| Some(e.id) == chosen);
    let goes = |engine: Option<&str>| engine.is_none() || !known || engine == chosen;
    let only_with = |engine: Option<&str>, drive: Option<Drive>| {
        let mut only = vec![];
        if !known && let Some(e) = model.engines.iter().find(|e| Some(e.id) == engine) {
            only.push(format!("the {}", e.name))
        }
        // Nobody can tell Glovebox yet which wheels are driven.
        if let Some(d) = drive {
            only.push(
                match d {
                    Drive::TwoWheel => "two-wheel drive",
                    Drive::FourWheel => "all-wheel drive",
                }
                .into(),
            )
        }
        (!only.is_empty()).then_some(only)
    };
    let manual = Source { is: From::Manual, name: format!("the owner’s manual of the {}", model.name), url: model.manual.url.into() };
    let mut own: Vec<_> = facts_about(supply, model, job)
        .into_iter()
        .filter(|f| goes(f.engine))
        .map(|f| Fit {
            value: f.value.into(),
            tells: f.tells,
            name: name_of(f, supply),
            only: only_with(f.engine, f.drive),
            source: manual.clone(),
            amount: None,
            note: None,
            or: None,
            shared_with: None,
        })
        .collect();
    for one in NUMBERS.iter().find(|(k, _)| *k == model.name).into_iter().flat_map(|(_, v)| v.iter()).filter(|n| n.supply == supply.id && goes(n.engine)) {
        let fit = Fit { only: only_with(one.engine, one.drive), ..from_catalog(one) };
        let same = own.iter_mut().find(|f| {
            f.tells.is_none()
                && match one.instead_of {
                    Some(id) => f.value == id,
                    None => f.name == fit.name && f.only == fit.only,
                }
        });
        if let Some(same) = same {
            // Of another brand, the car takes just as many.
            if same.amount.is_none() {
                same.amount.clone_from(&fit.amount)
            }
            same.or.get_or_insert_default().push(fit);
        } else {
            own.push(fit)
        }
    }
    own.order_by_key(|f| f.tells.is_some());
    own
}
fn from_catalog(n: &PartNumber) -> Fit {
    let src = n.sources.first();
    Fit {
        value: n.value.into(),
        name: n.r#where.map(Into::into),
        amount: n.amount.map(Into::into),
        note: n.note.map(Into::into),
        tells: None,
        only: None,
        or: None,
        shared_with: n.shared_with.map(|cars| {
            cars.iter().map(|c| SharedCar { make: c.make.into(), model: c.model.into(), from: c.from, to: c.to, engine: c.engine.map(Into::into) }).collect()
        }),
        source: Source { is: From::Catalog, name: src.map_or("the catalog of its maker", |s| s.name).into(), url: src.map_or("", |s| s.url).into() },
    }
}
/// What the manual says about it, each thing once. An amount only goes for the job it stands at.
fn facts_about(s: &Supply, m: &Model, job: Option<&str>) -> Vec<&'static Fact> {
    let names = |f: &&Fact| f.supply.is_some_and(|a| a.list().contains(&s.id));
    if let Some((_, facts)) = m.facts.iter().find(|(id, _)| Some(*id) == job) {
        let here: Vec<_> = facts.iter().filter(names).collect();
        if !here.is_empty() {
            return here;
        }
    }
    let mut seen = IndexSet::new();
    m.facts
        .iter()
        .flat_map(|(_, facts)| facts.iter())
        .filter(names)
        .filter(|f| seen.insert((f.value, f.name, f.engine)) && (job.is_none() || f.tells != Some(Tells::Amount)))
        .collect()
}
/// 'Filter' says nothing new about an oil filter, but 'Driver' does about wiper blades.
fn name_of(f: &Fact, s: &Supply) -> Option<String> {
    if f.tells.is_none() && f.name == "Size" {
        return None;
    }
    (f.tells == Some(Tells::Amount) || !re!(r"[^\w-]+").split(f.name).iter().all(|word| !rank(word, &[s.name], |t| vec![(*t, 1.)]).is_empty()))
        .then(|| f.name.into())
}
/// What to ask for.
fn wanted(fits: &[Fit]) -> impl Iterator<Item = &Fit> {
    fits.iter().filter(|f| f.tells.is_none())
}
/// 'With the 3.4-liter V6 and all-wheel drive'
pub fn only_text(only: Option<&[String]>) -> Option<String> {
    only.filter(|l| !l.is_empty()).map(|l| format!("With {}", l.join(" and ")))
}
/// 'Inner, with the 3.4-liter V6'. None if there is only the one.
pub fn label_of(name: Option<&str>, only: Option<&[String]>) -> Option<String> {
    let needs = only_text(only);
    match (name, needs) {
        (Some(n), Some(v)) if !n.is_empty() => Some(format!("{n}, {}", lower(&v))),
        (Some(n), _) => Some(n.into()),
        (_, v) => v,
    }
}
/// What to ask the store for, if nothing about it is open: 'ACDelco PF47', '24 in (driver) and 19 in (passenger)'.
/// None if nobody knows, or if any of it depends on the engine or on which of several lights it is.
pub fn clear_fit(s: &Supply, fits: &[Fit]) -> Option<String> {
    let sure = sure_ones(fits);
    match sure.as_slice() {
        [first] => Some(first.value.clone()),
        // A job that takes a new one every time takes all of them. For any other, the owner knows which one is broken.
        [_, ..] if !s.jobs.is_empty() => Some(listed(&sure.iter().map(|f| named(&f.value, f.name.as_deref())).collect::<Vec<_>>())),
        _ => None,
    }
}
/// One for each place it goes to. None at all if one of them is open: the outer tie rod end alone would hide that there is an inner one.
fn sure_ones(fits: &[Fit]) -> Vec<&Fit> {
    let names: IndexSet<_> = wanted(fits).map(|f| &f.name).collect();
    // Of the ones with the same name, the first is enough, because the others do the same.
    names.into_iter().map(|name| wanted(fits).find(|f| f.name == *name && f.only.is_none())).collect::<Option<Vec<_>>>().unwrap_or_default()
}
fn named(value: &str, name: Option<&str>) -> String {
    name.filter(|n| !n.is_empty()).map_or_else(|| value.into(), |name| format!("{value} ({})", lower(name)))
}
/// 'ACDelco '
fn brand_of(v: &str) -> &str {
    re!(r"^[\p{L}-]+ (?=\S*\d)", "u").exec(v).map_or("", |m| m.or(0))
}
/// What the store can give instead, if it is clear what fits: 'PF47E or WIX 51040'
pub fn others_text(s: &Supply, fits: &[Fit]) -> Option<String> {
    clear_fit(s, fits)?;
    let own = sure_ones(fits);
    // A brand that has only the driver's side is no replacement for both.
    let complete = own.iter().map(|f| f.or.as_ref().map_or(0, Vec::len)).min()?;
    let others: Vec<_> = (0..complete)
        .map(|i| {
            listed(
                &own.iter()
                    .filter_map(|f| {
                        let other = &f.or.as_ref()?.get(i)?.value;
                        Some(named(other.strip_prefix(brand_of(&f.value)).unwrap_or(other), f.name.as_deref()))
                    })
                    .collect::<Vec<_>>(),
            )
        })
        .collect();
    (!others.is_empty()).then(|| others.join(" or "))
}
/// '4.0 qt', or '6' if it is a number of pieces.
pub fn amount_in(amount: &str, units: Units) -> String {
    said_as(amount, units).large
}
/// How much of it to buy, if nothing about that is open: '4.0 qt (3.8 L)', '6'
pub fn amount_of(fits: &[Fit]) -> Option<&str> {
    if let Some(f) = fits.iter().find(|f| f.tells == Some(Tells::Amount) && f.only.is_none()) {
        return Some(&f.value);
    }
    let mut all = wanted(fits);
    let first = all.next()?;
    if first.only.is_none() && all.next().is_none() { first.amount.as_deref() } else { None }
}
struct Asked<'a> {
    asked: Vec<(&'a Fit, Option<&'a str>)>,
    amounts: Vec<&'a Fit>,
}
/// What to ask for, each with how much of it goes in, and the amounts that stand for themselves.
fn asked_in(fits: &[Fit]) -> Asked<'_> {
    let amounts: Vec<_> = fits.iter().filter(|f| f.tells == Some(Tells::Amount)).collect();
    let all: Vec<_> = wanted(fits).collect();
    // Nobody can say how the amount spreads over a driver's and a passenger's one.
    let same = all.windows(2).all(|p| p[0].name == p[1].name);
    let mut used = IndexSet::new();
    let asked = all
        .into_iter()
        .map(|fit| {
            let told = if same { amounts.iter().position(|a| a.only == fit.only).or_else(|| amounts.iter().position(|a| a.only.is_none())) } else { None };
            let amount = told
                .map(|i| {
                    used.insert(i);
                    amounts[i].value.as_str()
                })
                .or(fit.amount.as_deref());
            (fit, amount)
        })
        .collect();
    Asked { asked, amounts: amounts.into_iter().enumerate().filter_map(|(i, a)| (!used.contains(&i)).then_some(a)).collect() }
}
/// What to say for one part in one line: '4.0 qt of SAE 5W-30 that meets GM6094M'. None if nobody has written anything down.
pub fn fit_text(s: &Supply, fits: &[Fit], units: Units) -> Option<String> {
    let Asked { asked, amounts } = asked_in(fits);
    let with_amount = |what: String, a: Option<&str>| match a {
        Some(a) if !a.is_empty() => together(&amount_in(a, units), &what),
        _ => what,
    };
    if let Some(clear) = clear_fit(s, fits) {
        let mut text = with_amount(clear, asked.first().and_then(|(_, a)| *a));
        if !amounts.is_empty() {
            text.push_str(", ");
            text.push_str(&either(amounts.iter().map(|f| (*f, amount_in(&f.value, units)))))
        }
        return Some(text);
    }
    if !asked.is_empty() {
        return Some(either(asked.iter().map(|(f, a)| (*f, with_amount(named(&f.value, f.name.as_deref()), *a)))));
    }
    if let Some(p) = fits.iter().find(|f| f.tells == Some(Tells::Where)) {
        return Some(p.name.as_ref().map_or_else(|| p.value.clone(), |n| format!("{n} {}", lower(&p.value))));
    }
    if let Some(n) = fits.iter().find(|f| f.tells == Some(Tells::None)) {
        return Some(n.value.clone());
    }
    let a = amounts.iter().find(|f| f.only.is_none())?;
    Some(format!("{} {}", a.name.as_deref()?, amount_in(&a.value, units)))
}
/// One thing to ask for, in two sizes.
#[derive(Serialize, Deserialize)]
pub struct Said {
    /// What to read out: 'ACDelco PF47', '4.0 qt of SAE 5W-30'. Empty if all of it reads as a sentence.
    pub large: String,
    /// What belongs to it: 'that meets GM6094M', 'Driver', 'With the 3.4-liter V6'.
    pub small: String,
}
/// The same as in fit_text, for the eye. Nothing if nobody has written anything down.
pub fn said_of(s: &Supply, fits: &[Fit], units: Units) -> Vec<Said> {
    let Asked { asked, amounts } = asked_in(fits);
    if asked.is_empty() {
        return fit_text(s, fits, units).into_iter().map(|small| Said { large: String::new(), small }).collect();
    }
    let mut seen = IndexSet::new();
    asked
        .into_iter()
        .filter(|(f, _)| seen.insert((&f.name, &f.only)))
        .map(|(f, a)| in_sizes(f, a, units))
        .chain(amounts.into_iter().map(|f| Said {
            large: amount_in(&f.value, units),
            small: lower(only_text(f.only.as_deref()).as_deref().or(f.name.as_deref()).unwrap_or_default()),
        }))
        .collect()
}
/// A text that somebody noted, in the same two sizes.
pub fn said_as(text: &str, units: Units) -> Said {
    let p = fact_parts(text, units);
    Said { large: if p.unit.is_empty() { p.head } else { format!("{} {}", p.head, p.unit) }, small: p.rest }
}
fn in_sizes(f: &Fit, amount: Option<&str>, units: Units) -> Said {
    let Said { large, small } = said_as(&f.value, units);
    let more = [Some(small.as_str()), f.name.as_deref(), only_text(f.only.as_deref()).as_deref()]
        .into_iter()
        .flatten()
        .filter(|s| !s.is_empty())
        .map(lower)
        .collect::<Vec<_>>()
        .join(", ");
    let Some(a) = amount.filter(|a| !a.is_empty()) else { return Said { large, small: more } };
    let a = amount_in(a, units);
    if large.is_empty() { Said { large: a, small: format!("of {more}") } } else { Said { large: together(&a, &large), small: more } }
}
/// '4.0 qt of SAE 5W-30', '6 × ACDelco 41-101'
pub fn together(amount: &str, what: &str) -> String {
    if !re!(r"^\d+$").test(amount) {
        format!("{amount} of {what}")
    } else if amount == "1" {
        what.into()
    } else {
        format!("{amount} × {what}")
    }
}
/// '4.0 qt with the 3.4-liter V6 or 5.5 qt with the 3.6-liter V6 (GXP)'
fn either<'a>(parts: impl Iterator<Item = (&'a Fit, String)>) -> String {
    parts
        .map(|(f, text)| [text, lower(&only_text(f.only.as_deref()).unwrap_or_default())].into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" "))
        .collect::<Vec<_>>()
        .join(" or ")
}
/// It has none, or nobody can change it alone, whatever engine it is.
pub fn is_none(fits: &[Fit]) -> bool {
    wanted(fits).next().is_none() && fits.iter().any(|f| f.tells == Some(Tells::None) && f.only.is_none())
}
/// What every version of it needs: with 'all-wheel drive' in here, a car without it has no such part.
pub fn common_needs(fits: &[Fit]) -> Vec<String> {
    let Some(first) = wanted(fits).next() else { return vec![] };
    first.only.iter().flatten().filter(|n| wanted(fits).skip(1).all(|f| f.only.as_ref().is_some_and(|l| l.contains(n)))).cloned().collect()
}
/// Whether the engine has to be known to say what fits.
pub fn needs_engine(fits: &[Fit], model: Option<&Model>) -> bool {
    model.is_some_and(|m| {
        m.engines.iter().any(|e| {
            let name = format!("the {}", e.name);
            fits.iter().any(|f| f.only.as_ref().is_some_and(|l| l.contains(&name)))
        })
    })
}
#[derive(Serialize)]
pub struct Shared<'a> {
    pub labels: Vec<String>,
    pub cars: &'a [SharedCar],
}
/// The cars that take the very same number. Where several places have different lists, labels says which one is for what.
pub fn shared_cars(fits: &[Fit]) -> Vec<Shared<'_>> {
    let mut lists: Vec<Shared> = vec![];
    for f in fits {
        let Some(cars) = &f.shared_with else { continue };
        let label = label_of(f.name.as_deref(), f.only.as_deref()).unwrap_or_else(|| f.value.clone());
        if let Some(l) = lists.iter_mut().find(|l| l.cars == cars) { l.labels.push(label) } else { lists.push(Shared { labels: vec![label], cars }) }
    }
    lists
}
/// '2005–2009 Chevrolet Equinox with the 3.4-liter V6'
pub fn car_text(c: &SharedCar) -> String {
    let year = if c.from == c.to { Num(c.from).to_string() } else { format!("{}–{}", Num(c.from), Num(c.to)) };
    format!("{year} {} {}{}", c.make, c.model, c.engine.as_ref().map_or_else(String::new, |e| format!(" with the {e}")))
}
/// Everyone who says so, once.
pub fn sources_of(fits: &[Fit]) -> Vec<&Source> {
    fits.iter().map(|f| (&f.source.name, &f.source)).collect::<IndexMap<_, _>>().into_values().collect()
}
/// Every number that fits, of all brands.
pub fn right_ones(fits: &[Fit]) -> Vec<String> {
    wanted(fits).flat_map(|f| std::iter::once(f.value.clone()).chain(f.or.iter().flatten().map(|o| o.value.clone()))).collect()
}
/// Everything known for the cars of this model, whatever engine they have. For the search and for reading receipts.
pub fn values_of(s: &Supply, model: Option<&'static Model>) -> Vec<String> {
    right_ones(&fits_of(s, &Known { model, plan: None }, None))
}
#[derive(Deserialize)]
struct Label {
    name: Option<String>,
    only: Option<Vec<String>>,
}
bridge! {
"fitsOf"=>|g|say(fits_of(g.get(0)?,&g.get(1)?,g.get::<Option<String>>(2)?.as_deref())),
"onlyText"=>|g|say(only_text(g.get::<Label>(0)?.only.as_deref())),
"labelOf"=>|g|{let l=g.get::<Label>(0)?;say(label_of(l.name.as_deref(),l.only.as_deref()))},
"clearFit"=>|g|say(clear_fit(g.get(0)?,&g.get::<Vec<_>>(1)?)),
"othersText"=>|g|say(others_text(g.get(0)?,&g.get::<Vec<_>>(1)?)),
"amountIn"=>|g|say(amount_in(&g.get::<String>(0)?,g.get(1)?)),
"amountOf"=>|g|say(amount_of(&g.get::<Vec<_>>(0)?)),
"fitText"=>|g|say(fit_text(g.get(0)?,&g.get::<Vec<_>>(1)?,g.get(2)?)),
"saidOf"=>|g|say(said_of(g.get(0)?,&g.get::<Vec<_>>(1)?,g.get(2)?)),
"saidAs"=>|g|say(said_as(&g.get::<String>(0)?,g.get(1)?)),
"together"=>|g|say(together(&g.get::<String>(0)?,&g.get::<String>(1)?)),
"isNone"=>|g|say(is_none(&g.get::<Vec<_>>(0)?)),
"commonNeeds"=>|g|say(common_needs(&g.get::<Vec<_>>(0)?)),
"needsEngine"=>|g|say(needs_engine(&g.get::<Vec<_>>(0)?,g.get::<Known>(1)?.model)),
"sharedCars"=>|g|say(shared_cars(&g.get::<Vec<_>>(0)?)),
"carText"=>|g|say(car_text(&g.get(0)?)),
"sourcesOf"=>|g|say(sources_of(&g.get::<Vec<_>>(0)?)),
"rightOnes"=>|g|say(right_ones(&g.get::<Vec<_>>(0)?)),
"valuesOf"=>|g|say(values_of(g.get(0)?,g.get::<Known>(1)?.model)),
}
