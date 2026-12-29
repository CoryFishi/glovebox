//! The shopping list of a car. An item is a reminder with a buy field, and it is bought when it is done.
use super::{
    fits::{Fit, Known, Said, amount_in, amount_of, clear_fit, fit_text, fits_of, others_text, said_as, said_of, together, values_of},
    supplies::{ALL_SUPPLIES, Supply, supply_of},
};
use crate::sort::InOrder;
use crate::{
    days::day_of_text,
    find::rank,
    format::Units,
    js::{
        Date,
        text::{locale_compare, trim, upper_first},
    },
    records::{Buy, CarRecord, Entry, Kind, Todo, Work, free_moment, new_entry, only},
    same::Same,
    words::lower,
};
use serde::{Deserialize, Serialize};
#[derive(Serialize, Deserialize)]
pub struct Item {
    pub todo: Same<Todo>,
    /// None for what the owner typed, and for a part that only a newer version knows.
    pub supply: Option<&'static Supply>,
    /// 'Oil filter', or what the owner typed.
    pub name: String,
    /// '4.0 qt of SAE 5W-30 that meets GM6094M'. None if nobody knows.
    pub fits: Option<String>,
    /// The same for the eye.
    pub said: Vec<Said>,
    /// What fits just as well: 'PF47E or WIX 51040'
    pub others: Option<String>,
}
pub fn is_shopping(t: &Todo) -> bool {
    t.buy.is_some()
}
/// The day it was put on the list. The timestamp moves with every change, but the id keeps the first moment.
pub fn listed_on(id: &str) -> String {
    day_of_text(&re!(r"^.*\/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z-.*$").replace(id, "$1-$2-$3T$4:$5:$6Z"))
}
fn items_of(entries: &[Entry], done: bool) -> Vec<Same<Todo>> {
    let mut all: Vec<_> = only::<Todo>(entries).into_iter().filter(|t| is_shopping(t) && t.done.as_deref().is_some_and(|s| !s.is_empty()) == done).collect();
    all.order_by(|a, b| locale_compare(&a.id, &b.id));
    all
}
/// What still has to be bought, in the order it was put on the list.
pub fn open_items(entries: &[Entry]) -> Vec<Same<Todo>> {
    items_of(entries, false)
}
pub fn bought_items(entries: &[Entry]) -> Vec<Same<Todo>> {
    items_of(entries, true)
}
pub fn shopping_list(entries: &[Entry], care: &Known, units: Units) -> Vec<Item> {
    open_items(entries).into_iter().map(|t| item_of(t, care, units)).collect()
}
pub fn item_of(todo: Same<Todo>, care: &Known, units: Units) -> Item {
    let supply = todo.buy.as_ref().and_then(|b| b.supply.as_deref()).and_then(supply_of);
    let noted = todo.buy.as_ref().and_then(|b| b.fits.clone());
    if let Some(s) = supply {
        let fits = fits_of(s, care, todo.job.as_deref());
        // Somebody may have said by now which engine it is, so what comes from the manual is looked up again.
        let own = noted.as_ref().is_some_and(|n| noted != clear_fit(s, &fits) && !values_of(s, care.model).contains(n));
        if !own {
            return Item { todo, supply, name: s.name.into(), fits: fit_text(s, &fits, units), said: said_of(s, &fits, units), others: others_text(s, &fits) };
        }
    }
    let name = supply.map_or_else(|| as_name(&re!(r"^Buy (?=\S)").replace(&todo.text, "")), |s| s.name.into());
    let said = noted.iter().filter(|n| !n.is_empty()).map(|n| said_as(n, units)).collect();
    Item { todo, supply, name, fits: noted, said, others: None }
}
/// 'roof rack' stands next to names such as 'Oil filter', but 'iPhone holder' stays.
pub fn as_name(typed: &str) -> String {
    if re!(r"^\p{Ll}+(?![\p{L}\p{N}])", "u").test(typed) { upper_first(typed) } else { typed.into() }
}
/// What somebody typed, if it is the name of a part: 'oil filter'
pub fn supply_named(words: &str) -> Option<&'static Supply> {
    let text = tidy(words).to_lowercase();
    ALL_SUPPLIES.iter().find(|s| s.name.to_lowercase() == text)
}
fn tidy(words: &str) -> String {
    re!(r"\s+", "g").replace(trim(words), " ").into_owned()
}
#[derive(Deserialize)]
#[serde(untagged)]
pub enum Wanted {
    Supply(&'static Supply),
    Words(String),
}
impl Wanted {
    fn supply(&self) -> Option<&'static Supply> {
        match self {
            Self::Supply(s) => Some(s),
            Self::Words(w) => supply_named(w),
        }
    }
}
/// The item on the list for this part or for these words, if there is one.
pub fn on_list(wanted: &Wanted, entries: &[Entry]) -> Option<Same<Todo>> {
    let supply = wanted.supply();
    let text = match wanted {
        Wanted::Words(w) => format!("Buy {}", tidy(w)).to_lowercase(),
        _ => String::new(),
    };
    open_items(entries).into_iter().find(|t| match supply {
        Some(s) => t.buy.as_ref().and_then(|b| b.supply.as_deref()) == Some(s.id),
        None => t.text.to_lowercase() == text,
    })
}
#[derive(Deserialize)]
pub struct Wish {
    /// A part, or what the owner typed.
    pub wanted: Wanted,
    /// The job it is for.
    pub job: Option<String>,
}
/// New items for the list, without what is on it already.
pub fn new_items(wishes: &[Wish], car: &str, entries: &[Entry], care: &Known, units: Units, at: Option<Date>) -> Vec<Same<Todo>> {
    let mut all = entries.to_vec();
    let mut made = vec![];
    let at = Some(at.unwrap_or_else(Date::now));
    for w in wishes {
        if on_list(&w.wanted, &all).is_some() {
            continue;
        }
        let todo = if let Some(s) = w.wanted.supply() {
            wanted_of(s, care, units, w.job.as_deref())
        } else if let Wanted::Words(text) = &w.wanted {
            Todo { text: format!("Buy {}", tidy(text)), buy: Some(Buy::default()), ..Default::default() }
        } else {
            continue;
        };
        let when = free_moment(all.iter().map(Entry::id), Kind::ToDo, car, at, 1);
        let one = Same::new(new_entry(car, todo, Some(when)));
        all.push(one.clone().into());
        made.push(one)
    }
    made
}
/// Older versions show only the text, so it has to say everything.
fn wanted_of(s: &Supply, care: &Known, units: Units, wished: Option<&str>) -> Todo {
    // Without a word about the job, there is only one that takes it, or nobody knows.
    let job = wished.or(match s.jobs {
        [only] => Some(*only),
        _ => None,
    });
    let fits = fits_of(s, care, job);
    let clear = clear_fit(s, &fits);
    let what = clear.as_ref().map_or_else(String::new, |c| format!(" ({})", clear_text(c, &fits, units)));
    Todo {
        text: format!("Buy {}{what}", lower(s.name)),
        job: job.map(Into::into),
        buy: Some(Buy { supply: Some(s.id.into()), fits: clear, ..Default::default() }),
        ..Default::default()
    }
}
fn clear_text(clear: &str, fits: &[Fit], units: Units) -> String {
    amount_of(fits).map_or_else(|| clear.into(), |a| together(&amount_in(a, units), clear))
}
/// For the way to the store: one line for each item, and the car first, because everybody there asks for it.
pub fn list_text(items: &[Item], car: &CarRecord, care: &Known) -> String {
    let engine = care
        .model
        .and_then(|m| m.engines.iter().find(|e| Some(e.id) == care.plan.as_ref().and_then(|p| p.engine.as_deref())))
        .map_or_else(String::new, |e| format!(" ({})", e.name));
    let mut lines = vec![format!("For my {}{engine}:", car.name)];
    for i in items {
        let mut line = format!("- {}", i.name);
        if let Some(f) = &i.fits {
            line.push_str(&format!(": {f}"));
            if let Some(o) = &i.others {
                line.push_str(&format!(" or {o}"))
            }
        }
        lines.push(line)
    }
    lines.join("\n")
}
/// Whether every word of the typed text stands in the line.
pub fn all_in(typed: &str, line: &str) -> bool {
    re!(r"[^\p{L}\p{N}]+", "u").split(typed).into_iter().filter(|s| !s.is_empty()).all(|w| !rank(w, &[line], |t| vec![(*t, 1.)]).is_empty())
}
/// When this part was last bought, if nobody has used it for its job since.
pub fn bought_since(s: &Supply, entries: &[Entry]) -> Option<String> {
    let last = only::<Work>(entries).into_iter().find(|w| w.jobs.iter().any(|id| s.jobs.contains(&id.as_str()))).map(|w| w.on.clone()).unwrap_or_default();
    bought_items(entries)
        .into_iter()
        .filter(|t| t.buy.as_ref().and_then(|b| b.supply.as_deref()) == Some(s.id))
        .filter_map(|t| t.done.clone())
        .filter(|day| day > &last)
        .max()
}
#[derive(Deserialize)]
struct ById {
    id: String,
}
#[derive(Deserialize)]
struct Log {
    #[serde(default)]
    entries: Vec<Entry>,
    #[serde(default)]
    care: Known,
}
#[derive(Deserialize)]
struct Car {
    car: CarRecord,
    care: Known,
    #[serde(default)]
    entries: Vec<Entry>,
}
bridge! {
"isShopping"=>|g|say(is_shopping(&g.get(0)?)),
"listedOn"=>|g|say(listed_on(&g.get::<ById>(0)?.id)),
"openItems"=>|g|say(open_items(&g.get::<Log>(0)?.entries)),
"boughtItems"=>|g|say(bought_items(&g.get::<Log>(0)?.entries)),
"shoppingList"=>|g|{let n=g.get::<Log>(0)?;say(shopping_list(&n.entries,&n.care,g.get(1)?))},
"itemOf"=>|g|say(item_of(g.get(0)?,&g.get::<Log>(1)?.care,g.get(2)?)),
"asName"=>|g|say(as_name(&g.get::<String>(0)?)),
"supplyNamed"=>|g|say(supply_named(&g.get::<String>(0)?)),
"onList"=>|g|say(on_list(&g.get(0)?,&g.get::<Log>(1)?.entries)),
"newItems"=>|g|{let n=g.get::<Car>(1)?;say(new_items(&g.get::<Vec<_>>(0)?,&n.car.id,&n.entries,&n.care,g.get(2)?,g.get(3)?))},
"listText"=>|g|{let n=g.get::<Car>(1)?;say(list_text(&g.get::<Vec<_>>(0)?,&n.car,&n.care))},
"allIn"=>|g|say(all_in(&g.get::<String>(0)?,&g.get::<String>(1)?)),
"boughtSince"=>|g|say(bought_since(g.get(0)?,&g.get::<Log>(1)?.entries)),
}
