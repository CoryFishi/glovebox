//! Most lists have a line for each visit. Here, those that lie on their side are turned until they have one as well.
use super::{
    table_blocks::{Line, Table, cell},
    table_cars::{Rank, called_in},
    table_days::day_of,
    table_heads::{Field, Field::*, head_of},
    table_numbers::{amount_of, is_amount},
};
use crate::js::text::len;
use crate::sort::InOrder;
use indexmap::{IndexMap, IndexSet};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
#[skip_serializing_none]
#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Placed {
    pub at: usize,
    pub cells: Vec<String>,
    /// It has the names of the columns, however they sound.
    pub is_head: Option<bool>,
}
impl Placed {
    fn row(at: usize, cells: Vec<String>) -> Self {
        Self { at, cells, is_head: None }
    }
    fn head(at: usize, cells: Vec<String>) -> Self {
        Self { at, cells, is_head: Some(true) }
    }
    fn filled(&self) -> impl Clone + Iterator<Item = &str> {
        self.cells.iter().map(String::as_str).filter(|c| !c.is_empty())
    }
    fn cell(&self, i: usize) -> &str {
        cell(&self.cells, i)
    }
}
pub fn turned(lines: Vec<Placed>) -> Vec<Placed> {
    from_cards(&lines).or_else(|| from_columns(&lines)).or_else(|| from_grid(&lines)).unwrap_or(lines)
}
fn day_name(label: &str) -> bool {
    head_of(label).means.first() == Some(&Day)
}
fn whole_day(c: &str) -> bool {
    day_of(c).is_some_and(|d| d.month.is_some() || d.pair.is_some())
}
/// 'Mileage' next to '84,207', or 'Mileage: 84,207'.
fn pair_of(line: &Placed) -> Option<(String, &str)> {
    let mut all = line.filled();
    let first = all.next()?;
    let (label, value) = if let Some(second) = all.next() {
        (re!(r"\s*:$").replace(first, "").into_owned(), second)
    } else {
        let m = re!(r"^([^:]{2,30}):\s*(\S.*)$").exec(first)?;
        (m.or(1).into(), m.or(2))
    };
    (all.next().is_none() && len(&label) <= 30 && re!(r"^\p{L}", "u").test(&label)).then_some((label, value))
}
/// 'Date', 'Mileage' and 'Work' below each other with what they were, and the same again for the next visit.
fn from_cards(lines: &[Placed]) -> Option<Vec<Placed>> {
    let pairs: Vec<_> = lines.iter().map(pair_of).collect();
    let count = |label: &str| pairs.iter().flatten().filter(|(k, _)| k == label).count();
    let (day, _) = pairs.iter().flatten().find(|(k, v)| day_name(k) && whole_day(v))?;
    let n = count(day);
    if n < 2 {
        return None;
    }
    let from = pairs.iter().position(|p| p.as_ref().is_some_and(|(k, _)| count(k) == n))?;
    let first = &pairs[from].as_ref()?.0;
    let mut cards: Vec<(usize, IndexMap<&str, String>)> = vec![];
    let mut strays = 0;
    for (line, pair) in lines[from..].iter().zip(&pairs[from..]) {
        let Some(start) = line.filled().next() else { continue };
        if pair.is_none() {
            if !head_of(start).means.is_empty() {
                continue;
            }
            strays += 1
        }
        if pair.as_ref().is_some_and(|p| p.0 == *first) {
            cards.push((line.at, IndexMap::new()))
        }
        let said = &mut cards.last_mut()?.1;
        let (label, value) = pair.as_ref().map_or_else(|| ("Notes", line.filled().collect::<Vec<_>>().join(", ")), |(k, v)| (k.as_str(), v.to_string()));
        let text = said.entry(label).or_default();
        if !text.is_empty() {
            text.push_str(", ")
        }
        text.push_str(&value);
    }
    let labels: IndexSet<_> = cards.iter().flat_map(|(_, s)| s.keys().copied()).collect();
    if strays > cards.len() || labels.len() < 3 {
        return None;
    }
    let mut out = lines[..from].to_vec();
    out.push(Placed::head(lines[from].at, labels.iter().map(|s| s.to_string()).collect()));
    out.extend(cards.into_iter().map(|(at, mut said)| Placed::row(at, labels.iter().map(|&k| said.swap_remove(k).unwrap_or_default()).collect())));
    Some(out)
}
/// A column for each visit, with 'Date', 'Mileage' and 'Oil change' in front of the lines.
fn from_columns(lines: &[Placed]) -> Option<Vec<Placed>> {
    let start = lines.iter().enumerate().position(|(i, l)| {
        let mut days = l.filled();
        let label = days.next().unwrap_or("");
        let bare = l.cell(0).is_empty() && whole_day(label) && lines[i + 1..].iter().take(2).all(|n| re!(r"\p{L}", "u").test(n.cell(0)));
        (day_name(label) || bare) && days.clone().count() > 1 && days.all(|c| whole_day(c) || re!("^total", "i").test(c))
    })?;
    let at = lines[start].at;
    let columns: Vec<_> = lines[start].cells.iter().enumerate().filter_map(|(i, c)| whole_day(c).then_some(i)).collect();
    let inside = |l: &Placed| columns.iter().any(|&i| !l.cell(i).is_empty());
    // 'Visit' or 'Shop' can stand above the days, but a title has nothing beside it.
    let from = lines[..start].iter().rposition(|l| l.cell(0).is_empty() || !inside(l)).map_or(0, |i| i + 1);
    let (block, rest): (Vec<_>, Vec<_>) = lines[from..].iter().filter(|l| l.filled().next().is_some()).partition(|l| inside(l));
    if block.len() < 2 {
        return None;
    }
    let labels = block.iter().map(|&l| if l.cell(0).is_empty() && std::ptr::eq(l, &lines[start]) { "Date".into() } else { l.cell(0).into() }).collect();
    let mut out = lines[..from].to_vec();
    out.push(Placed::head(at, labels));
    out.extend(columns.iter().map(|&i| Placed::row(at, block.iter().map(|l| l.cell(i).into()).collect())));
    out.extend(rest.into_iter().cloned());
    Some(out)
}
/// A line for each job and a day in every cell: when it was done the first time, the second time and so on.
fn from_grid(lines: &[Placed]) -> Option<Vec<Placed>> {
    let is_row = |l: &Placed| {
        let mut days = l.filled();
        let name = days.next().unwrap_or("");
        days.clone().next().is_some() && re!(r"\p{L}{3}", "u").test(name) && day_of(name).is_none() && days.all(whole_day)
    };
    let from = lines.iter().position(is_row)?;
    let rows: Vec<_> = lines[from..].iter().filter(|l| l.filled().next().is_some()).collect();
    if rows.len() < 2 || !rows.iter().all(|l| is_row(l)) || !rows.iter().any(|l| l.filled().count() > 2) {
        return None;
    }
    let head = lines[..from].iter().rfind(|l| l.filled().next().is_some());
    let columns: IndexSet<_> = rows.iter().flat_map(|l| l.cells.iter().enumerate().filter_map(|(i, c)| whole_day(c).then_some(i))).collect();
    let names: Vec<_> = columns.iter().map(|&i| head.map_or("", |h| h.cell(i))).collect();
    let cars = names.len() > 1 && names.iter().all(|s| car_over(s).is_some());
    // 'Last done' and 'Next due' are different things.
    let plain = |s: &str| re!(r"\W*\d+$").replace(s, "").into_owned();
    if !(cars || names.iter().all(|s| head_of(s).means.is_empty() || (day_name(s) && plain(s) == plain(names[0])))) {
        return None;
    }
    let mut out: Vec<_> = lines[..from].iter().filter(|l| head.is_none_or(|h| !std::ptr::eq(h, *l)) || l.filled().count() < 2).cloned().collect();
    out.push(Placed::head(head.unwrap_or(rows[0]).at, vec!["Date".into(), "Service".into(), if cars { "Car" } else { "Notes" }.into()]));
    for l in rows {
        for (&i, &name) in columns.iter().zip(&names) {
            if !l.cell(i).is_empty() {
                out.push(Placed::row(l.at, vec![day_under(name, l.cell(i)), l.filled().next()?.into(), remark_of(name)]))
            }
        }
    }
    Some(out)
}
/// '3/14' below '2019'
fn day_under(name: &str, c: &str) -> String {
    if re!(r"^(?:19|20)\d\d$").test(name) && day_of(c).and_then(|d| d.year).is_none() {
        format!("{c}{}{name}", if re!("[a-z]", "i").test(c) { ", " } else { "/" })
    } else {
        c.into()
    }
}
fn remark_of(name: &str) -> String {
    if is_amount(name) && amount_of(name, false).is_some_and(|a| a.value >= 500.) && !re!(r"^(?:19|20)\d\d$").test(name) {
        format!("Due at {name}")
    } else if re!(r"^(?:\D{0,8}\d{1,4}(?:st|nd|rd|th)?|(?:first|second|third|fourth|fifth|sixth)(?: \w+)?)$", "i").test(name) || day_name(name) {
        String::new()
    } else {
        name.into()
    }
}
static KIND: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:(?:car|auto|vehicle|total) )?(?:gas(?:oline)?|fuel|petrol|diesel|charging|insurance|repairs?|maint(?:enance)?|servic(?:e|ing)|registration|reg|dmv|tags|taxes|tolls?|parking|wash(?:es|ing)?|detailing|tires?|oil(?: changes?)?|payments?|note|loan|lease|tickets?|fines?|inspections?|smog|emissions?|parts|accessories|upgrades?|mods?|other|misc(?:ellaneous)?|fees)$",
        "",
    )
});
static GAS: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:gas(?:oline)?|fuel|petrol|diesel|charging)$", ""));
fn is_sum(line: &Line) -> bool {
    line.cells.iter().any(|c| re!(r"^(?:grand |sub-?)?(?:totals?|sum|average|avg|mean|ytd)\b", "i").test(c))
}
/// What goes for everything in a line, and not only for its first amount.
const FOR_ALL: &[Field] = &[Day, Date, Month, Year, Odometer, Car, Make, Model, CarYear];
fn amount(line: &Line, i: usize, comma: bool) -> f64 {
    let c = line.cell(i);
    if is_amount(c) { amount_of(c, comma).map_or(0., |a| a.value) } else { 0. }
}
/// What was spent each month, with a column for gas, one for repairs and so on. Each amount becomes a line of its own.
pub fn by_kind(table: Table, comma: bool) -> Table {
    let (heads, lines) = (&table.heads, &table.lines);
    let amount = |l: &Line, i| amount(l, i, comma);
    let money = |i| lines.iter().any(|l| amount(l, i) > 0.) && lines.iter().all(|l| l.cell(i).is_empty() || is_amount(l.cell(i)));
    let kinds: Vec<_> = (0..heads.len()).filter(|&i| KIND.test(&heads[i].words) && money(i)).collect();
    let gas = kinds.iter().copied().find(|&i| GAS.test(&heads[i].words));
    let by_month = heads.iter().any(|h| h.means.first() == Some(&Month));
    let fuel_log =
        heads.iter().enumerate().any(|(i, h)| matches!(h.means.first(), Some(Price | Economy | Volume)) && !h.words.is_empty() && !kinds.contains(&i));
    if kinds.len() < 2 || fuel_log || (gas.is_none() && !by_month) {
        return table;
    }
    let wholes: Vec<_> = (0..heads.len()).filter(|i| heads[*i].means.first() == Some(&Cost) && !kinds.contains(i)).collect();
    let sums = lines.iter().filter(|l| wholes.iter().any(|&i| (kinds.iter().map(|&k| amount(l, k)).sum::<f64>() - amount(l, i)).abs() < 0.02)).count();
    let paid = gas.is_none_or(|i| {
        lines.iter().filter(|l| amount(l, i) >= 20. || re!(r"\p{Sc}|[.,]\d\d$", "u").test(l.cell(i))).count() * 2
            > lines.iter().filter(|l| !l.cell(i).is_empty()).count()
    });
    if if wholes.is_empty() { !paid } else { sums * 2 <= lines.len() } {
        return table;
    }
    let others: Vec<_> = (0..heads.len()).filter(|i| !kinds.contains(i) && !wholes.contains(i)).collect();
    let mut apart = vec![];
    for l in lines {
        let own = |first: bool| {
            others
                .iter()
                .map(|&i| if first || heads[i].means.first().is_some_and(|f| FOR_ALL.contains(f)) { l.cell(i).to_string() } else { String::new() })
                .collect::<Vec<_>>()
        };
        let mut first = true;
        if !is_sum(l) {
            for &i in &kinds {
                if amount(l, i) > 0. {
                    let mut cells = own(first);
                    cells.extend([heads[i].text.clone(), l.cell(i).into()]);
                    apart.push(l.with_cells(cells));
                    first = false
                }
            }
        }
        if first {
            apart.push(l.with_cells(own(true)))
        }
    }
    let heads = others.into_iter().map(|i| heads[i].clone()).chain([head_of("Expense"), head_of("Cost")]).collect();
    Table { heads, lines: apart, ..table }
}
/// The car that a column is about, and what else its heading says. 'Truck #' is only the number of one.
fn car_over(text: &str) -> Option<(String, Option<&'static str>)> {
    if re!(r"#|\b(?:no|number|id)\b", "i").test(text) {
        return None;
    }
    // What stands below 'Civic miles' or 'Cost (truck)'.
    let says = [
        ("Mileage", re!(r"\b(?:miles|mileage|odo(?:meter)?|mi|kms?)\b", "i")),
        ("Cost", re!(r"\b(?:costs?|price|paid|spent|amount|expenses?)\b|\p{Sc}", "iu")),
        ("Date", re!(r"\b(?:date|day|when)\b", "i")),
        ("Work", re!(r"\b(?:work|service|maintenance|what)\b", "i")),
    ]
    .into_iter()
    .find(|(_, r)| r.test(text));
    let called = if let Some((_, r)) = says { called_in(&r.replace(text, " ")) } else { called_in(text) }?;
    (called.is != Rank::Maybe).then(|| (called.name, says.map(|x| x.0)))
}
/// The same for a column that is only called 'Civic'. `undefined` if it has nothing but marks.
fn says_below(cells: &[&str]) -> Option<&'static str> {
    if cells.iter().all(|c| re!("^(?:x+|[✓✔☑]|yes|y|1)$", "i").test(c)) {
        return None;
    }
    if cells.iter().all(|c| whole_day(c)) {
        return Some("Date");
    }
    if !cells.iter().all(|c| is_amount(c)) {
        return Some("Work");
    }
    let mut values: Vec<_> = cells.iter().filter_map(|c| amount_of(c, false).map(|a| a.value)).collect();
    values.order_by(f64::total_cmp);
    Some(if *values.get(cells.len() >> 1)? >= 1500. && !cells.iter().any(|c| re!(r"\p{Sc}|[.,]\d\d$", "u").test(c)) { "Mileage" } else { "Cost" })
}
/// What was only paid or read once, even if a line is about two cars.
const ONCE: &[Field] = &[Cost, Share, Odometer, Volume, Price];
/// A column for each car, with what it has cost, what its odometer said or what was done. Each car gets a line of its own.
pub fn by_car(table: Table) -> Table {
    let (heads, lines) = (&table.heads, &table.lines);
    let own: Vec<_> = heads
        .iter()
        .enumerate()
        .filter_map(|(i, h)| {
            let cells: Vec<_> = lines.iter().map(|l| l.cell(i)).filter(|c| !c.is_empty()).collect();
            if h.text.is_empty() || cells.is_empty() {
                return None;
            }
            let (name, says) = car_over(&h.text)?;
            Some((i, name, says.or_else(|| says_below(&cells))))
        })
        .collect();
    let names: IndexSet<_> = own.iter().map(|x| x.1.as_str()).collect();
    if names.len() < 2 {
        return table;
    }
    let amount = |l: &Line, i| amount(l, i, false);
    let paid: Vec<_> = own.iter().filter(|x| x.2 == Some("Cost")).map(|x| x.0).collect();
    let whole = |i: usize| {
        !paid.is_empty()
            && heads[i].means.first() == Some(&Cost)
            && lines.iter().all(|l| (paid.iter().map(|&p| amount(l, p)).sum::<f64>() - amount(l, i)).abs() < 0.02)
    };
    let others: Vec<_> = (0..heads.len()).filter(|&i| !own.iter().any(|x| x.0 == i) && !whole(i)).collect();
    let fields: IndexSet<_> = own.iter().filter_map(|x| x.2).collect();
    let mut sofar = vec![0.; paid.len()];
    let mut apart = vec![];
    for (index, l) in lines.iter().enumerate() {
        // What each car has cost by then, with nothing beside it
        let sum = index > 1
            && others.iter().all(|&i| l.cell(i).is_empty())
            && paid.iter().enumerate().any(|(at, &i)| amount(l, i) > 0. && (sofar[at] - amount(l, i)).abs() < 0.02);
        if is_sum(l) || sum {
            continue;
        }
        for (at, &i) in paid.iter().enumerate() {
            sofar[at] += amount(l, i)
        }
        let mut told: Vec<_> = names.iter().copied().filter(|&name| own.iter().any(|x| x.1 == name && !l.cell(x.0).is_empty())).collect();
        let shared = told.len() > 1 && others.iter().any(|&i| heads[i].means.first() == Some(&Cost) && !l.cell(i).is_empty());
        if told.is_empty() {
            told.push("")
        }
        for (car, &name) in told.iter().enumerate() {
            let mut cells: Vec<_> = others
                .iter()
                .map(|&i| if car > 0 && heads[i].means.first().is_some_and(|f| ONCE.contains(f)) { String::new() } else { l.cell(i).into() })
                .collect();
            cells.push(name.into());
            cells.extend(fields.iter().map(|&field| own.iter().find(|x| x.1 == name && x.2 == Some(field)).map_or("", |x| l.cell(x.0)).to_owned()));
            cells.push(if shared && car == 0 { format!("Cost is for {}", told.join(" and ")) } else { String::new() });
            apart.push(l.with_cells(cells))
        }
    }
    let heads = others.into_iter().map(|i| heads[i].clone()).chain([head_of("Car")]).chain(fields.into_iter().map(head_of)).chain([head_of("Notes")]).collect();
    Table { heads, lines: apart, ..table }
}
bridge! {
    "turned" => |given| say(turned(given.get(0)?)),
    "byKind" => |given| say(by_kind(given.get(0)?, given.get(1)?)),
    "byCar" => |given| say(by_car(given.get(0)?)),
}
