//! Keeps the shopping list by itself: a receipt ticks off what was bought, and work that gets logged takes along what was
//! bought for it. What is ticked wrongly is missing at the store, so whatever isn't clear stays on the list.
use super::{
    fits::{Fit, Known, amount_of, clear_fit, fits_of, right_ones, values_of},
    last::{Logged, taken_by},
    list::{all_in, as_name, bought_items, item_of, listed_on, open_items},
    naming::{grade_in, numbers_for, supplies_in},
    supplies::{Supply, jobs_taking, supply_of},
};
use crate::{
    days::{add_days, days_between},
    format::Units,
    js::{Re, num::number, text::slice},
    models::{Tells, value::fact_parts},
    records::{Todo, Work, changed, only},
    same::Same,
    words::lower,
};
use indexmap::{IndexMap, IndexSet};
use serde::Deserialize;
#[derive(Deserialize)]
pub struct Paid {
    /// What stands on the receipt or in the field for parts, one thing in each.
    pub lines: Vec<String>,
    /// The jobs that this is for.
    pub jobs: Vec<String>,
    /// The day it was bought or done.
    pub on: String,
    /// These jobs are done, so nobody needs their parts any more, whether a line names them or not.
    pub done: bool,
}
/// Days. Who ticks things off in the store scans the receipt at home.
const SAME_TRIP: f64 = 3.;
/// The items of the list that this settles, ticked off. They only have to be saved. The words of the receipt replace what
/// the list asked for, because it may have asked for another brand. What was ticked off by hand on the same trip gets them too.
pub fn settled_items(p: &Paid, now: &Logged) -> Vec<Todo> {
    let ticked = bought_items(&now.entries).into_iter().filter(|t| t.done.as_ref().is_some_and(|d| days_between(d, &p.on).abs() <= SAME_TRIP));
    let items: Vec<_> = open_items(&now.entries).into_iter().chain(ticked).filter(|t| listed_on(&t.id) <= p.on).collect();
    let listed: Vec<_> = items.iter().filter_map(|t| supply_for(t).map(|s| s.id.to_string())).collect();
    let taken = taken_by(&p.jobs, &now.looks);
    // Money that comes back, a deposit, or something that a shop only talks about.
    let unsure = re!(
        r"\b(?:return(?:ed)?|refund(?:ed)?|void(?:ed)?|core|deposit|credit|recommend(?:ed)?|declined?|estimate|quote|coupon|discount|rebate|warranty)\b|(?:^|\s)-\s?\$?\d+\.\d\d\b|\d\.\d\d ?-(?:\s|$)",
        "i"
    );
    let bought: Vec<_> =
        p.lines.iter().filter(|l| !unsure.test(l)).map(|line| Line { line, names: supplies_in(line, &taken, numbers_for(now.care.model), &listed) }).collect();
    items
        .iter()
        .filter_map(|todo| {
            let words = slice(&counted(&lines_for(todo, &bought, &now.care)), 0, Some(200)).to_string();
            let news = if todo.done.is_some() {
                !words.is_empty() && Some(&words) != todo.buy.as_ref().and_then(|b| b.fits.as_ref())
            } else {
                !words.is_empty() || (p.done && is_for(todo, &p.jobs))
            };
            news.then(|| {
                changed(
                    &**todo,
                    |t| {
                        t.done.get_or_insert_with(|| p.on.clone());
                        if !words.is_empty()
                            && let Some(b) = &mut t.buy
                        {
                            b.fits = Some(words)
                        }
                    },
                    None,
                )
            })
        })
        .collect()
}
fn supply_for(t: &Todo) -> Option<&'static Supply> {
    supply_of(t.buy.as_ref()?.supply.as_deref()?)
}
fn is_for(t: &Todo, jobs: &[String]) -> bool {
    // Topping up doesn't use the oil that is on the list for a change.
    let usual = t.job.as_deref().or_else(|| supply_for(t)?.jobs.first().copied());
    usual.is_some_and(|id| jobs.iter().any(|j| j == id))
}
struct Line<'a> {
    line: &'a str,
    names: Vec<String>,
}
/// The lines that settle an item together. None if they are for something else or not enough.
fn lines_for<'a>(todo: &Same<Todo>, bought: &[Line<'a>], care: &Known) -> Vec<&'a str> {
    let supply = supply_for(todo);
    let lines: Vec<_> = bought
        .iter()
        .filter(|l| match supply {
            Some(s) => l.names.iter().any(|id| id == s.id),
            None => todo.buy.as_ref().is_none_or(|b| b.supply.is_none()) && all_in(&item_of(todo.clone(), care, Units::Us).name, l.line),
        })
        .map(|l| l.line)
        .collect();
    if let Some(s) = supply
        && (lines.iter().any(|l| is_other(l, s, care)) || !is_enough(&lines, s, todo, care))
    {
        return vec![];
    }
    lines
}
/// 'Wiper blade 24 and Wiper blade 19', '4 × Pennzoil 5W-30, 1 qt'
fn counted(lines: &[&str]) -> String {
    let mut counts = IndexMap::new();
    for &line in lines {
        *counts.entry(line).or_insert(0) += 1
    }
    counts.into_iter().map(|(line, n)| if n > 1 { format!("{n} × {line}") } else { line.into() }).collect::<Vec<_>>().join(" and ")
}
/// Oil of another grade, or the filter of the other engine.
fn is_other(line: &str, s: &Supply, care: &Known) -> bool {
    let right = right_ones(&fits_of(s, care, None));
    let grades: Vec<_> = right.iter().filter_map(|v| grade_in(v)).collect();
    if let Some(g) = grade_in(line)
        && !grades.is_empty()
        && !grades.contains(&g)
    {
        return true;
    }
    let known: Vec<_> = numbers_for(care.model).iter().filter(|n| n.supply == s.id && n.is.test(line)).collect();
    !known.is_empty() && !known.iter().any(|n| right.iter().any(|v| if s.id.ends_with("-bulb") { n.is.test(&format!("{v} bulb")) } else { n.is.test(v) }))
}
/// '5 @ 6.99', 'QTY 5', '5-pack', and ', 5' as papers/visit-parts.ts has it.
fn count() -> &'static Re {
    re!(r"\b(\d{1,2})[ -]?(?:@|x\b|ea\b|pcs?\b|pk\b|pack\b|ct\b)|\bx ?(\d{1,2})\b|\bqty:? ?(\d{1,2})\b|, ?(\d|1[0-2])$", "i")
}
fn count_in(line: &str) -> f64 {
    count().exec(line).and_then(|m| (1..m.len()).find_map(|i| m.get(i))).map_or(1., number)
}
fn count_of(lines: &[&str]) -> f64 {
    lines.iter().map(|l| count_in(l)).sum()
}
/// Nobody sells a single one as 'spark plugs', unless a number says so.
fn are_several(line: &str) -> bool {
    !count().test(line) && re!(r"\b(?:set|pair|kit|pack)\b|\b(?:plug|rotor|disc|drum|shock|strut|blade|wiper)s\b", "i").test(line)
}
/// None if it is no volume. A grade such as '5W-30' isn't one either.
fn liters_in(line: &str) -> Option<f64> {
    let text = re!(r"\d+ ?w ?-? ?\d+", "gi").replace(line, " ");
    let volume = re!(r"(?<number>\d+(?:\.\d+)?)[ -]?(?<unit>qt|quart|gal|gallon|liter|litre|l|oz|pint|ml)s?\b", "i");
    // 'Pennzoil 5W-30 QT' is a single one.
    let one = re!(r"\b(?<unit>qt|quart|gal|gallon|liter|litre|pint)\b", "i");
    let (n, unit, words) = if let Some(m) = volume.exec(&text) {
        (number(m.or(1)), m.or(2), m.all())
    } else {
        let m = one.exec(&text)?;
        (1., m.or(1), m.all())
    };
    let liters = match unit.to_lowercase().as_str() {
        "qt" | "quart" => 0.946,
        "gal" | "gallon" => 3.785,
        "l" | "liter" | "litre" => 1.,
        "oz" => 0.0296,
        "pint" => 0.473,
        "ml" => 0.001,
        _ => return None,
    };
    Some(n * liters * count_in(&text.replacen(words, "", 1)))
}
/// One quart is no oil change, and one blade isn't both.
fn is_enough(lines: &[&str], s: &Supply, t: &Todo, care: &Known) -> bool {
    let fits = fits_of(s, care, t.job.as_deref());
    if s.id != "wiper-blades" {
        return amounts_of(&fits).iter().all(|a| is_as_much(lines, a));
    }
    let lengths: Vec<_> = fits.iter().filter_map(|f| re!(r"^\d+").exec(&f.value).map(|m| m.all())).collect();
    let all = lines.join(" ");
    static SIZES: std::sync::LazyLock<IndexMap<String, Re>> = std::sync::LazyLock::new(|| {
        let mut sizes = IndexMap::new();
        if let Some(wipers) = supply_of("wiper-blades") {
            for model in crate::models::MODELS {
                for value in values_of(wipers, Some(model)) {
                    if let Some(m) = re!(r"^\d+").exec(&value) {
                        let length = m.all();
                        sizes.entry(length.to_string()).or_insert_with(|| Re::new(format!(r"(?<![\d.]){length}(?![\d.])"), ""));
                    }
                }
            }
        }
        sizes
    });
    let has_all = !lengths.is_empty() && lengths.iter().all(|l| SIZES.get(*l).is_some_and(|is| is.test(&all)));
    has_all || count_of(lines) > 1. || (!re!(r"\b[12]\d\b").test(&all) && are_several(&all))
}
/// How much it takes. While the engine is open, it has to be enough for each of them.
fn amounts_of(fits: &[Fit]) -> Vec<&str> {
    if let Some(a) = amount_of(fits) { vec![a] } else { fits.iter().filter(|f| f.tells == Some(Tells::Amount)).map(|f| f.value.as_str()).collect() }
}
fn is_as_much(lines: &[&str], needed: &str) -> bool {
    let Some(liters) = liters_in(needed) else { return count_of(lines) >= number(needed) || lines.iter().any(|l| are_several(l)) };
    let got: Vec<_> = lines.iter().map(|l| liters_in(l).unwrap_or_default()).collect();
    // Some receipts don't say how much it was.
    got.iter().all(|v| *v == 0.) || got.iter().sum::<f64>() >= liters * 0.9
}
/// Days. What was bought longer ago was for something else, or the work was never logged.
const BEFORE: f64 = 60.;
/// Days. Some log the work first and tick off the list later.
const AFTER: f64 = 3.;
/// What was bought for these jobs, for the field with the parts: 'Mobil 1 5W-30, 5 qt; STP oil filter S3614' from a receipt,
/// 'Engine oil SAE 5W-30; oil filter ACDelco PF47' from the list alone. Empty if nothing was.
pub fn parts_bought(jobs: &[String], on: &str, now: &Logged) -> String {
    let takes = taken_by(jobs, &now.looks);
    let works = only::<Work>(&now.entries);
    let from = add_days(on, -BEFORE);
    let to = add_days(on, AFTER);
    let items = bought_items(&now.entries).into_iter().filter(|t| {
        let Some(done) = t.done.as_ref() else { return false };
        if done < &from || done > &to {
            return false;
        }
        let uses = if let Some(j) = &t.job {
            if !jobs.contains(j) {
                return false;
            }
            vec![j.as_str()]
        } else if let Some(s) = supply_for(t)
            && takes.iter().any(|id| id == s.id)
        {
            jobs_taking(s)
        } else {
            return false;
        };
        // Work that was logged since then has used it.
        !works.iter().any(|w| w.on >= *done && w.jobs.iter().any(|j| uses.contains(&j.as_str())))
    });
    let parts: IndexSet<_> = items.map(|t| part_text(t, &now.care)).collect();
    slice(&as_name(&parts.into_iter().collect::<Vec<_>>().join("; ")), 0, Some(500)).into()
}
fn part_text(t: Same<Todo>, care: &Known) -> String {
    let item = item_of(t, care, Units::Us);
    let Some(s) = item.supply else { return item.name };
    let noted = item.todo.buy.as_ref().and_then(|b| b.fits.as_ref()).filter(|n| !n.is_empty());
    let known = noted.is_some_and(|v| values_of(s, care.model).contains(v));
    if let Some(n) = noted
        && !known
        && supplies_in(n, &[], &[], &[]).iter().any(|id| id == s.id)
    {
        return n.clone();
    }
    let fits = fits_of(s, care, None);
    // What was known when it went on the list may have been for the other engine.
    let value = noted.filter(|n| !known || right_ones(&fits).contains(n)).cloned().or_else(|| clear_fit(s, &fits));
    let name = lower(&item.name);
    if let Some(v) = value {
        let head = fact_parts(&v, Units::Us).head;
        let short = re!(r" \((?:driver|passenger)\)", "g").replace(if head.is_empty() { &v } else { &head }, "");
        if !short.is_empty() {
            return format!("{name} {short}");
        }
    }
    name
}
bridge! {
"settledItems"=>|g|say(settled_items(&g.get(0)?,&g.get(1)?)),
"partsBought"=>|g|say(parts_bought(&g.get::<Vec<_>>(0)?,&g.get::<String>(1)?,&g.get(2)?)),
}
