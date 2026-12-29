//! The tools for parts: which one fits, where to get it, and the shopping list.
use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![
        tool(
            "get_parts",
            "Find the part that fits",
            "Tells which parts fit a car and where to get them. Without part, it returns the shopping list, what the jobs that are due take, everything that is known to fit, and what was put in last time. With part, it returns that one in full: what fits and who says so, what to check before paying, and for each store the address of its own search with the car filled in. Use it before you name any part number, because one from memory may be for another engine or year. Where nobody has written down what fits, say so as well. Glovebox knows no prices. If the owner wants to compare them, open those addresses if you can, and give each price with its store and the day you saw it. Where a store doesn’t let you in, give the owner its address instead. Paying is always up to them.",
            Looks,
            &[],
            json!({
                "car": car(),
                "part": described(words(200), "Only this part: its name, its number or whatever the owner calls it, such as “oil filter”")
            }),
        ),
        tool(
            "add_to_shopping_list",
            "Put a part on the shopping list",
            "Puts something to buy on the car’s shopping list, which the owner takes along to the store. Glovebox adds by itself what fits, if it knows that. Only for what the owner wants to buy. It is ticked off by the receipt for it, by log_work for the job it was bought for, or by finish_to_do. Returns the item and its key.",
            Adds,
            &["part"],
            json!({
                "car": car(),
                "part": described(words(100), "Its name as in get_parts, or what the owner calls it"),
                "fits": described(words(200), "What the store has to be asked for, such as “WIX 51040”, instead of what Glovebox would add. Only if the owner wants this one, or if get_parts doesn’t know what fits and you found it in a source you can name to them."),
                "job": described(job(), "The job it is for, if there is one")
            }),
        ),
    ]
}

use crate::{
    answers::{effect_text, saved_text},
    finding::key_of,
    garage::{Found, Tell},
    pen::Pen,
};
use glovebox_core::{
    finder::{
        fits::{Known, fits_of, is_none, values_of},
        for_claude::{part_text, parts_text},
        list::{Wanted, Wish, all_in, item_of, new_items, on_list, supply_named},
        supplies::{find_supplies, supplies_for, supply_of},
    },
    for_claude::entry_line,
    records::{Kind, Todo},
    same::Same,
    words::{listed, lower},
};
use glovebox_files::Done;

pub fn get_parts(now: &Found, a: &Args) -> String {
    if let Some(part) = a.get("part") { part_text(part, now, now.units) } else { format!("# Parts for the {}\n\n{}", now.car.name, parts_text(now, now.units)) }
}
pub fn add_part(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let job = a.get("job").map(str::to_owned);
    check(now, None, None, job.as_slice(), &[], false, None)?;
    let wanted = meant_by(a.s("part"), now)?;
    if let Some(known) = on_list(&wanted, &now.entries) {
        return Ok(Box::new(move |_, after| {
            Ok(format!(
                "This is on the shopping list already, so nothing was saved:\n- {}\nKey: {}",
                entry_line(&known.clone().into(), after, after.units),
                key_of(&known.id)
            ))
        }));
    }
    let name = match &wanted {
        Wanted::Words(w) => w.clone(),
        Wanted::Supply(s) => lower(s.name),
    };
    let items = new_items(&[Wish { wanted, job }], &now.car.id, &now.entries, &Known::from(&now.care), now.units, None);
    let item = items.first().ok_or("This is on the shopping list already, so nothing was saved.")?;
    let mut buy = item.buy.clone().unwrap_or_default();
    let text = if let Some(fits) = a.get("fits") {
        buy.fits = Some(fits.into());
        format!("Buy {name} ({fits})")
    } else {
        item.text.clone()
    };
    let entry = pen.add(Kind::ToDo, json!({"text": text, "job": item.job, "buy": buy}))?;
    Ok(Box::new(move |before, after| Ok(paragraphs!(saved_text(&entry, after, &[]), effect_text(before, after, after.units, &[])))))
}
/// One of the parts Glovebox knows, if the words can only mean that one. Otherwise they stand on the list as they are.
fn meant_by(words: &str, now: &Found) -> Done<Wanted> {
    let values = |s| values_of(s, now.care.model);
    let found = if let Some(exact) = supply_of(words).or_else(|| supply_named(words)) {
        vec![exact]
    } else {
        find_supplies(words, &now.looks, values)
            .into_iter()
            .filter(|s| {
                let mut names = vec![s.name.to_owned()];
                names.extend(s.words.unwrap_or_default().iter().map(|s| s.to_string()));
                names.extend(values(s));
                all_in(words, &names.join(" "))
            })
            .collect()
    };
    let Some(&s) = found.first() else { return Ok(Wanted::Words(words.into())) };
    if found.len() > 1 {
        return Err(
            format!("“{words}” can mean several parts, so say which one: {}.", found.iter().map(|s| lower(s.name)).collect::<Vec<_>>().join(", ")).into()
        );
    }
    if !supplies_for(&now.looks).iter().any(|one| one.id == s.id) {
        return Err(format!(
            "Glovebox has no such part for this car: {}. It goes by the body and the engine that the owner chose, or else by the car’s name.",
            lower(s.name)
        )
        .into());
    }
    if is_none(&fits_of(s, &Known::from(&now.care), None)) {
        return Err(format!("This car doesn’t take that, so nothing was saved.\n{}", part_text(s.id, now, now.units)).into());
    }
    Ok(Wanted::Supply(s))
}
/// 'Ticked off on the shopping list: oil filter and engine oil.'
pub fn bought_text(items: &[Same<Todo>], now: &Found) -> String {
    let care = Known::from(&now.care);
    when!(
        !items.is_empty(),
        format!("Ticked off on the shopping list: {}.", listed(&items.iter().map(|t| lower(&item_of(t.clone(), &care, now.units).name)).collect::<Vec<_>>()))
    )
}
