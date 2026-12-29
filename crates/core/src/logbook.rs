//! What the log says, in words. The page, the report and the connector all take them from here.
use crate::{
    days::{days_between, format_on},
    format::{Units, format_distance, format_volume},
    jobs::job_of,
    js::{
        Num,
        num::round,
        text::{len, upper_first},
    },
    models::Model,
    places::is_place_id,
    records::{Entry, NoticedEntry, Work, only},
    same::Same,
    symptoms::symptom_of,
    words::{first_line, listed, lower},
};
use indexmap::IndexSet;
use serde::Deserialize;
#[derive(Deserialize)]
struct Visit {
    title: Option<String>,
    jobs: Vec<String>,
    text: Option<String>,
}
impl From<Visit> for Work {
    fn from(v: Visit) -> Work {
        Work { title: v.title, jobs: v.jobs, text: v.text, ..Default::default() }
    }
}
/// Everything that was done in one visit, the owner's words first.
pub fn done_in(work: &Work) -> Vec<&str> {
    work.title.as_deref().into_iter().chain(work.jobs.iter().filter_map(|id| job_of(id).map(|j| j.done))).filter(|s| !s.is_empty()).collect()
}
/// 'Oil and filter changed, tires rotated'
pub fn title_of(work: &Work) -> String {
    let names = done_in(work).into_iter().enumerate().map(|(i, s)| if i == 0 { s.into() } else { lower(s) }).collect::<Vec<_>>().join(", ");
    if !names.is_empty() {
        return names;
    }
    let line = first_line(work.text.as_deref());
    if line.is_empty() { "Work done".into() } else { line }
}
/// For the middle of a sentence: '“Spark plugs replaced” and 5 more'. What was done in one of these places speaks for the rest.
pub fn shortly(work: &Work, near: &[String]) -> String {
    let names = done_in(work);
    if names.len() < 3 {
        return format!("“{}”", title_of(work));
    }
    let close = work.jobs.iter().filter_map(|id| job_of(id)).find(|j| j.places.iter().any(|p| near.iter().any(|n| n == p)));
    format!("“{}” and {} more", close.map_or(names[0], |j| j.done), names.len() - 1)
}
/// 'Squeals when braking', or what the owner wrote.
pub fn name_of(entry: &NoticedEntry) -> String {
    noticed_name(entry.symptom.as_deref(), entry.text.as_deref())
}
fn noticed_name(symptom: Option<&str>, text: Option<&str>) -> String {
    if let Some(s) = symptom.and_then(symptom_of) {
        return s.name.into();
    }
    let line = first_line(text);
    if line.is_empty() { "Something noticed".into() } else { line }
}
/// 'Asked for service: B and 1'
pub fn asked_text(codes: &[String], model: Option<&Model>) -> String {
    let names: Vec<_> = codes.iter().map(|code| model.and_then(|m| m.display.codes.iter().find(|c| c.id == code)).map_or(code.as_str(), |c| c.name)).collect();
    if names.iter().all(|s| len(s) > 2) { format!("Light came on: {}", names.join(" and ")) } else { format!("Asked for service: {}", listed(&names)) }
}
/// One line for any entry but a check-up, which has more to say.
pub fn entry_text(entry: &Entry, units: Units, model: Option<&Model>) -> String {
    match entry {
        Entry::Work(w) => title_of(w),
        Entry::Noticed(n) => name_of(n),
        Entry::Asked(a) => asked_text(&a.codes, model),
        Entry::Fuel(f) => format!("{}: {}", if f.full { "Filled up" } else { "Added fuel" }, format_volume(f.liters, units)),
        Entry::Mileage(m) => format!("Mileage: {}", format_distance(m.odometer, units)),
        Entry::Todo(t) => format!("{}{}", if t.done.as_ref().is_some_and(|d| !d.is_empty()) { "Done: " } else { "" }, first_line(Some(&t.text))),
        Entry::Note(n) => n.text.clone(),
        Entry::CheckUp(_) => "Check-up".into(),
        Entry::Plan(_) => "Plan".into(),
    }
}
/// 'receipt', '2 receipts' or, for a spreadsheet, 'file'
pub fn papers_text<'a>(types: impl IntoIterator<Item = &'a str>) -> String {
    let mut count = 0;
    let mut receipts = true;
    for t in types {
        count += 1;
        receipts &= t.starts_with("image/") || t == "application/pdf"
    }
    let one = if receipts { "receipt" } else { "file" };
    if count == 1 { one.into() } else { format!("{count} {one}s") }
}
/// 'The day wasn’t clear. The mileage and the cost aren’t certain, so they’re left out.' Empty if everything on its paper was clear.
pub fn unsure_text(entry: &Entry) -> String {
    let Some(fields) = entry.auto().and_then(|a| a.unsure.as_ref()) else { return String::new() };
    let mut kept = vec![];
    let mut left = vec![];
    for f in fields {
        let (label, there) = match f.as_str() {
            "on" => ("the day", entry.on().is_some()),
            "jobs" => ("some of the work", matches!(entry, Entry::Work(_))),
            "odometer" => ("the mileage", entry.odometer().is_some()),
            "shop" => ("the shop", matches!(entry,Entry::Work(w) if w.shop.is_some())),
            "cost" => ("the cost", matches!(entry,Entry::Work(w) if w.cost.is_some()) || matches!(entry,Entry::Fuel(w) if w.cost.is_some())),
            _ => continue,
        };
        if there { kept.push(label) } else { left.push(label) }
    }
    let said = |some: &[&str], one: &str, many: &str| {
        (!some.is_empty()).then(|| format!("{} {}.", upper_first(&listed(some)), if some.len() == 1 { one } else { many }))
    };
    [
        said(&kept, "wasn’t clear", "weren’t clear"),
        // It can be clear as print and still not fit the rest of the log.
        said(&left, "isn’t certain, so it’s left out", "aren’t certain, so they’re left out"),
    ]
    .into_iter()
    .flatten()
    .collect::<Vec<_>>()
    .join(" ")
}
/// Where in the car an entry was about.
pub fn places_in(entry: &Entry) -> Vec<String> {
    let (own, jobs) = match entry {
        Entry::Work(w) => (&w.places, w.jobs.as_slice()),
        Entry::Noticed(n) => (&n.places, &[][..]),
        _ => return vec![],
    };
    own.iter()
        .flatten()
        .filter(|p| is_place_id(p))
        .cloned()
        .chain(jobs.iter().filter_map(|id| job_of(id)).flat_map(|j| j.places.iter().map(|p| p.to_string())))
        .collect::<IndexSet<_>>()
        .into_iter()
        .collect()
}
/// What the owner noticed and that still goes on, newest first.
pub fn open_noticed(entries: &[Entry]) -> Vec<Same<NoticedEntry>> {
    only::<NoticedEntry>(entries).into_iter().filter(|n| n.over.is_none()).collect()
}
/// 'on Aug 28', or 'in 2019' if nobody knows it better.
pub fn on_day(day: &str) -> String {
    format!("{} {}", if len(day) == 10 { "on" } else { "in" }, format_on(day))
}
/// '3 days ago', 'yesterday', '5 weeks ago'
pub fn ago_text(day: &str, today: &str) -> String {
    let days = days_between(day, today);
    if days <= 0. {
        "today".into()
    } else if days == 1. {
        "yesterday".into()
    } else if days < 14. {
        format!("{} days ago", Num(days))
    } else if days < 60. {
        format!("{} weeks ago", Num(round(days / 7.)))
    } else if days < 700. {
        format!("{} months ago", Num(round(days / 30.44)))
    } else {
        format!("{} years ago", Num(round(days / 365.25)))
    }
}
#[derive(Deserialize)]
struct Noticed {
    symptom: Option<String>,
    text: Option<String>,
}
#[derive(Deserialize)]
struct Asked {
    codes: Vec<String>,
}
#[derive(Deserialize)]
struct Paper {
    r#type: String,
}
bridge! {
"doneIn"=>|g|say(done_in(&g.get::<Visit>(0)?.into())),
"titleOf"=>|g|say(title_of(&g.get::<Visit>(0)?.into())),
"shortly"=>|g|say(shortly(&g.get::<Visit>(0)?.into(),&g.get::<Option<Vec<_>>>(1)?.unwrap_or_default())),
"nameOf"=>|g|{let n=g.get::<Noticed>(0)?;say(noticed_name(n.symptom.as_deref(),n.text.as_deref()))},
"askedText"=>|g|say(asked_text(&g.get::<Asked>(0)?.codes,g.get(1)?)),
"entryText"=>|g|say(entry_text(&g.get(0)?,g.get(1)?,g.get(2)?)),
"papersText"=>|g|say(papers_text(g.get::<Vec<Paper>>(0)?.iter().map(|p|p.r#type.as_str()))),
"unsureText"=>|g|say(unsure_text(&g.get(0)?)),
"placesIn"=>|g|say(places_in(&g.get(0)?)),
"openNoticed"=>|g|say(open_noticed(&g.get::<Vec<_>>(0)?)),
"onDay"=>|g|say(on_day(&g.get::<String>(0)?)),
"agoText"=>|g|say(ago_text(&g.get::<String>(0)?,&g.get::<String>(1)?)),
}
