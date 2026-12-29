//! What fits a car, what is on its shopping list and where to get it, in whole lines for Claude.
use super::{
    fits::{Fit, Known, car_text, fit_text, fits_of, is_none, needs_engine, only_text, others_text, shared_cars, together, values_of},
    last::{LastTime, ReadLog, history_of},
    list::{Wanted, all_in, bought_since, listed_on, on_list, shopping_list, supply_named},
    offers::{store_car, stores_for},
    supplies::{Supply, find_supplies, jobs_taking, supplies_for, supply_of},
    supply_list::ANY_BRAND,
    takes::due_takes,
};
use crate::{
    care::{CareState, due_text},
    days::format_on,
    for_claude::{quoted, sentences},
    format::{Units, format_distance},
    jobs::job_of,
    js::text::trim,
    now::CarNow,
    records::Writer,
    words::{listed, lower},
};
use indexmap::IndexMap;
/// '- Oil filter: ACDelco PF47. On the list since Dec 20, 2026.' None if there is nothing to buy.
pub fn shopping_text(now: &CarNow, units: Units) -> Option<String> {
    let lines: Vec<_> = shopping_list(&now.entries, &Known::from(&now.care), units)
        .into_iter()
        .map(|i| {
            let name = i.fits.as_deref().map_or_else(|| i.name.clone(), |f| format!("{}: {}", i.name, or_others(f, i.others.as_deref())));
            format!(
                "- {}",
                sentences(&[
                    name,
                    format!("On the list since {}", format_on(&listed_on(&i.todo.id))),
                    if i.todo.by == Writer::Claude { "Put there by Claude" } else { "" }.into()
                ])
            )
        })
        .collect();
    (!lines.is_empty()).then(|| lines.join("\n"))
}
/// Everything for one car. The addresses of the stores are left out here, because there are some for each part.
pub fn parts_text(now: &CarNow, units: Units) -> String {
    let care = &now.care;
    let known = Known::from(care);
    let due: Vec<_> = due_takes(&now.looks, care)
        .into_iter()
        .map(|d| {
            let parts = d
                .takes
                .iter()
                .map(|t| {
                    [Some(lower(t.supply.name)), fit_text(t.supply, &t.fits, units), state_of(t.supply, now)]
                        .into_iter()
                        .flatten()
                        .collect::<Vec<_>>()
                        .join(", ")
                })
                .collect::<Vec<_>>()
                .join("; ");
            format!("- {} ({}): {parts}.", d.item.job.name, lower(&due_text(&d.item, care, units)))
        })
        .collect();
    let supplies = supplies_for(&now.looks);
    let fits: Vec<_> = supplies
        .iter()
        .filter_map(|s| {
            let all = fits_of(s, &known, None);
            let text = fit_text(s, &all, units)?;
            Some(format!("- {}", sentences(&[format!("{}: {}", s.name, or_others(&text, others_text(s, &all).as_deref()))])))
        })
        .collect();
    let read = ReadLog::new(&now.entries, &now.looks, care.model);
    let before: Vec<_> = supplies.iter().filter_map(|s| read.history(s).last.map(|last| format!("- {}: {}", s.name, last_text(&last, units)))).collect();
    let mut parts = vec![format!("**Shopping list**\n{}", shopping_text(now, units).unwrap_or_else(|| "Nothing is on it.".into()))];
    if !due.is_empty() {
        parts.push(format!("**What the owner needs for the jobs that are due now or soon**, without those for a shop\n{}", due.join("\n")))
    }
    parts.push(if fits.is_empty() {
        NOBODY.into()
    } else {
        format!("**What fits this car**, as its owner’s manual or a maker’s catalog says\n{}", fits.join("\n"))
    });
    if !before.is_empty() {
        parts.push(format!("**What was put in last time**, as the log has it\n{}", before.join("\n")))
    }
    parts.extend(engine_text(now));
    parts.push("Ask for one part to get who says so, what to check before paying and the addresses of the stores. Glovebox knows no prices.".into());
    parts.join("\n\n")
}
/// One part, by its id, its name, a number or whatever the owner calls it.
pub fn part_text(words: &str, now: &CarNow, units: Units) -> String {
    let exact = supply_of(words).or_else(|| supply_named(words));
    let found = exact.map_or_else(|| find_supplies(words, &now.looks, |s| values_of(s, now.care.model)), |s| vec![s]);
    let Some((&s, rest)) = found.split_first() else {
        return format!(
            "**{}**\nThis isn’t one of the parts Glovebox knows, so nobody has written down which one fits.\n{}",
            trim(words),
            stores_text(&Wanted::Words(words.into()), now)
        );
    };
    let fits = fits_of(s, &Known::from(&now.care), None);
    let mut lines = vec![format!("**{}**", s.name)];
    let bullet = |line: String| format!("- {}", sentences(&[line]));
    if is_none(&fits) {
        lines.extend(sources_text(&fits).into_iter().map(bullet));
        return lines.join("\n");
    }
    let history = history_of(s, &now.entries, &now.looks, now.care.model);
    let others: Vec<_> = rest
        .iter()
        .filter(|s| all_in(words, &std::iter::once(s.name).chain(s.words.unwrap_or_default().iter().copied()).collect::<Vec<_>>().join(" ")))
        .take(5)
        .map(|s| lower(s.name))
        .collect();
    let mut parts = vec![];
    parts.extend(s.what.map(String::from));
    if fits.is_empty() {
        parts.push(unknown_text(s, now))
    } else {
        parts.extend(sources_text(&fits))
    }
    if needs_engine(&fits, now.care.model) {
        parts.extend(engine_text(now))
    }
    parts.extend(shared_text(&fits));
    if let Some(last) = &history.last {
        parts.push(format!("Last time: {}", last_text(last, units)))
    }
    if let Some(w) = history.silent {
        parts.push(format!("{} on {}, but the log doesn’t say which one", if history.last.is_some() { "Since then" } else { "Last time" }, format_on(&w.on)))
    }
    parts.push(state_of(s, now).map_or_else(|| "Not on the shopping list".into(), |state| format!("The owner has it {state}")));
    parts.extend(jobs_text(s, now, units));
    parts.push(format!("Check before paying: {}", s.check.join(" ")));
    lines.extend(parts.into_iter().filter(|s| !s.is_empty()).map(bullet));
    lines.push(stores_text(&Wanted::Supply(s), now));
    if !others.is_empty() {
        lines.push(format!("“{}” can also mean: {}.", trim(words), others.join(", ")))
    }
    lines.join("\n")
}
const NOBODY: &str = "Nobody has written down what fits this car, so don’t name a part number from memory as if it were certain.";
fn unknown_text(s: &Supply, now: &CarNow) -> String {
    if s.tell == Some(ANY_BRAND) {
        return ANY_BRAND.into();
    }
    [NOBODY, s.tell.unwrap_or_default(), &pick_text(now)].into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" ")
}
/// 'ACDelco PF47, or PF47E or WIX 51040'
fn or_others(f: &str, o: Option<&str>) -> String {
    o.map_or_else(|| f.into(), |o| format!("{f}, or {o}"))
}
/// 'on the list since Dec 20, 2026'
fn state_of(s: &'static Supply, now: &CarNow) -> Option<String> {
    if let Some(t) = on_list(&Wanted::Supply(s), &now.entries) {
        return Some(format!("on the shopping list since {}", format_on(&listed_on(&t.id))));
    }
    bought_since(s, &now.entries).map(|d| format!("bought already, on {}", format_on(&d)))
}
fn last_text(last: &LastTime, units: Units) -> String {
    let at = last.work.odometer.map_or_else(String::new, |n| format!(" at {}", format_distance(n, units)));
    format!("{} on {}{at}.", quoted(&last.text), format_on(&last.work.on))
}
/// One line for each source, because it says how far it can be trusted.
fn sources_text(fits: &[Fit]) -> Vec<String> {
    let all: Vec<_> = fits.iter().flat_map(|f| std::iter::once((f, "")).chain(f.or.iter().flatten().map(|o| (o, f.value.as_str())))).collect();
    let sources: IndexMap<_, _> = all.iter().map(|(f, _)| (&f.source.name, &f.source.url)).collect();
    sources
        .into_iter()
        .map(|(name, url)| {
            let own: Vec<_> = all.iter().filter(|(f, _)| &f.source.name == name).collect();
            let one = own.iter().all(|(f, _)| &f.source.url == url);
            let values = own
                .iter()
                .map(|(f, other)| {
                    let mut parts = vec![];
                    if let Some(n) = &f.name {
                        parts.push(format!("{}:", lower(n)))
                    }
                    parts.push(f.amount.as_ref().map_or_else(|| f.value.clone(), |a| together(a, &f.value)));
                    if !other.is_empty() {
                        parts.push(format!("in place of {other}"))
                    } else if let Some(only) = only_text(f.only.as_deref()) {
                        parts.push(lower(&only))
                    }
                    if let Some(note) = &f.note {
                        parts.push(format!("({})", lower(note.strip_suffix('.').unwrap_or(note))))
                    }
                    if !one && !f.source.url.is_empty() {
                        parts.push(f.source.url.clone())
                    }
                    parts.join(" ")
                })
                .collect::<Vec<_>>()
                .join("; ");
            format!("From {name}{}: {values}", if one && !url.is_empty() { format!(" ({url})") } else { String::new() })
        })
        .collect()
}
fn shared_text(fits: &[Fit]) -> Option<String> {
    let lists = shared_cars(fits);
    let texts: Vec<_> = lists
        .iter()
        .map(|l| {
            let label = if lists.len() > 1 { format!("{}: ", listed(&l.labels.iter().map(|s| lower(s)).collect::<Vec<_>>())) } else { String::new() };
            format!("{label}{}", l.cars.iter().map(car_text).collect::<Vec<_>>().join(", "))
        })
        .collect();
    (!texts.is_empty()).then(|| format!("Cars that take the very same part: {}", texts.join("; ")))
}
fn engine_text(now: &CarNow) -> Option<String> {
    let model = now.care.model?;
    if model.engines.len() < 2 || model.engines.iter().any(|e| Some(e.id) == now.care.plan.as_ref().and_then(|p| p.engine.as_deref())) {
        return None;
    }
    Some(format!(
        "The owner hasn’t said which engine it has, so ask first. {}",
        model.engines.iter().map(|e| format!("{}: {}", e.name, e.tell)).collect::<Vec<_>>().join(" ")
    ))
}
fn jobs_text(s: &Supply, now: &CarNow, units: Units) -> Option<String> {
    let names: Vec<_> = jobs_taking(s)
        .into_iter()
        .filter_map(|id| {
            let mut parts = vec![lower(job_of(id)?.name)];
            if let Some((_, when)) = s.maybe.unwrap_or_default().iter().find(|(k, _)| *k == id) {
                parts.push(format!("only {}", lower(when)))
            }
            if let Some(i) = now.care.items.iter().find(|i| i.job.id == id)
                && !matches!(i.state, CareState::NoRecord | CareState::Off)
            {
                parts.push(lower(&due_text(i, &now.care, units)))
            }
            Some(parts.join(", "))
        })
        .collect();
    (!names.is_empty()).then(|| format!("Jobs that take it: {}", names.join("; ")))
}
/// 'A store finds it by year 2008, make Pontiac, model Torrent. Ask the owner for the engine.'
fn pick_text(now: &CarNow) -> String {
    let c = store_car(&now.car, &Known::from(&now.care));
    let mut known = vec![];
    let mut open = vec![];
    for (name, value) in [("year", c.year.as_deref()), ("make", c.make.as_deref()), ("model", c.model.as_deref()), ("engine", c.engine.flatten())] {
        if let Some(v) = value {
            known.push(format!("{name} {v}"))
        } else if name != "engine" || c.engine.is_some() {
            open.push(format!("the {name}"))
        }
    }
    let mut parts = vec![];
    if !known.is_empty() {
        parts.push(format!("A store finds it by {}", known.join(", ")))
    }
    if !open.is_empty() {
        parts.push(format!("Ask the owner for {}", listed(&open)))
    }
    sentences(&parts)
}
fn stores_text(w: &Wanted, now: &CarNow) -> String {
    let offers = stores_for(w, &now.car, &Known::from(&now.care))
        .into_iter()
        .map(|o| format!("  - {} {}", sentences(&[format!("{}: {}", o.store.name, lower(o.store.what)), o.store.tip.unwrap_or_default().into()]), o.link))
        .collect::<Vec<_>>();
    format!("- Stores, each with the address of its own search for this. Glovebox knows no prices:\n{}", offers.join("\n"))
}
bridge! {
"shoppingText"=>|g|say(shopping_text(&g.get(0)?,g.get(1)?)),
"partsText"=>|g|say(parts_text(&g.get(0)?,g.get(1)?)),
"partText"=>|g|say(part_text(&g.get::<String>(0)?,&g.get(1)?,g.get(2)?)),
}
