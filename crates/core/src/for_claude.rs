/// In the order in which they matter.
const CARE_GROUPS: &[(&str, &str)] = &[
    ("asked", "The car asks for it"),
    ("due", "Due"),
    ("soon", "Soon"),
    ("later", "Later"),
    ("when-asked", "Only when the car asks for it, as its manual says"),
    ("no-record", "Not in the log, so nobody can say if it is due. The owner may know when it was last done"),
    ("off", "The owner says this car doesn’t need it"),
];
use crate::{
    care::{Care, CareState, Scheduled, Source, due_text, every_text, last_done_text, source_text},
    compare::headline_of,
    days::format_on,
    format::{Units, format_distance, format_guess, format_money},
    jobs::{careful_at, job_of},
    js::{
        Num,
        text::{lower_first, trim},
    },
    logbook::{ago_text, asked_text, entry_text, name_of, on_day, title_of},
    looks::Looks,
    models::{Model, facts_of},
    now::CarNow,
    places::places_of,
    records::{DoneBy, Entry, HowOver, NoticedEntry, Todo, Work, Writer, happened_on, only},
    suggestions::{About, Suggestion},
    symptoms::{CauseFor, Symptom, causes_for, symptom_of},
    words::{first_line, listed, lower},
};
use serde::Deserialize;
/// What the log and the plan say, in whole lines for Claude. The report and the connector take them from here, so both say the same.
///
/// Parts that may end in a mark of their own, as full sentences.
pub fn sentences(parts: &[impl AsRef<str>]) -> String {
    parts
        .iter()
        .map(AsRef::as_ref)
        .filter(|s| !s.is_empty())
        .map(|s| if re!(r"[.!?…][”)]*$").test(s) { s.into() } else { format!("{s}.") })
        .collect::<Vec<String>>()
        .join(" ")
}
/// Somebody's own words, on one line.
pub fn in_one_line(text: &str) -> String {
    re!(r"\s*\n\s*", "g").replace(trim(text), " / ").into_owned()
}
pub fn quoted(text: &str) -> String {
    format!("“{}”", in_one_line(text))
}
/// Claude must not take what it wrote itself for the owner's word.
fn signature(by: Option<Writer>) -> &'static str {
    if by == Some(Writer::Claude) { " (logged by Claude)" } else { "" }
}
/// None if Claude never wrote anything, because then nobody has to know.
pub fn signature_note(entries: &[Entry]) -> Option<&'static str> {
    entries.iter().any(|e|e.by()==Some(Writer::Claude)).then_some("“Logged by Claude” marks what Claude wrote down in an earlier conversation. Where it says more than what happened, that may be Claude’s own conclusion and not the owner’s word.")
}
/// 'Aug 28, 2026, 113,790 mi: Engine air filter replaced. Done by the owner. $17.90. Parts: ACDelco A1627C. “Had to pull the intake hose off to get at it.”'
pub fn entry_line(e: &Entry, now: &CarNow, units: Units) -> String {
    let at = e.odometer().filter(|_| !matches!(e, Entry::Mileage(_))).map_or_else(String::new, |km| format!(", {}", format_distance(km, units)));
    format!("{}{at}: {}{}", format_on(&happened_on(e)), sentences(&parts_of(e, now, units)), signature(e.by()))
}
fn parts_of(e: &Entry, now: &CarNow, units: Units) -> Vec<String> {
    let model = now.care.model;
    match e {
        Entry::Work(w) => work_parts(w, now),
        Entry::Noticed(n) => {
            let name = name_of(n);
            vec![
                format!("Noticed: {}", named(n.text.as_deref(), &name)),
                where_text(n.places.as_deref(), now),
                own_words(n.text.as_deref(), &name),
                ruled_out_text(n),
                over_text(n),
            ]
        }
        Entry::Asked(a) => vec![
            asked_text(&a.codes, model),
            if let Some(day) = &a.over {
                format!("Taken care of {}", on_day(day))
            } else if now.care.asked.iter().any(|r| r.entry.id == a.id) {
                "Still open".into()
            } else {
                "Done since".into()
            },
        ],
        Entry::Fuel(f) => vec![entry_text(e, units, model), f.cost.as_ref().map(format_money).unwrap_or_default(), quote_if(f.text.as_deref())],
        Entry::Todo(t) => vec![todo_text(t), if t.done.is_none() { due_by(t, units) } else { String::new() }],
        Entry::Note(n) => vec![format!("Note: {}", in_one_line(&n.text))],
        Entry::CheckUp(c) => {
            let earlier: Vec<_> = now.check_ups.iter().filter(|v| v.at < c.at).cloned().collect();
            vec![format!("Check-up: {}", headline_of(c, &earlier, units).text)]
        }
        _ => vec![entry_text(e, units, model)],
    }
}
fn work_parts(w: &Work, now: &CarNow) -> Vec<String> {
    let title = title_of(w);
    let mut parts = vec![named(w.text.as_deref(), &title)];
    if let Some(s) = w.shop.as_deref().filter(|s| !s.is_empty()) {
        parts.push(format!("Done at {s}"))
    } else if let Some(by) = w.done_by {
        parts.push(if by == DoneBy::Owner { "Done by the owner" } else { "Done at a shop" }.into())
    }
    if let Some(cost) = &w.cost {
        parts.push(format_money(cost))
    }
    if let Some(p) = w.parts.as_deref().filter(|s| !s.is_empty()) {
        parts.push(format!("Parts: {p}"))
    }
    parts.push(where_text(w.places.as_deref(), now));
    parts.extend(fixed_text(w, &now.entries));
    parts.push(own_words(w.text.as_deref(), &title));
    parts
}
/// What was closed by it may have come back since then.
fn fixed_text(w: &Work, entries: &[Entry]) -> Vec<String> {
    let mut over = vec![];
    let mut open = vec![];
    for n in only::<NoticedEntry>(entries).iter().filter(|n| w.fixes.as_ref().is_some_and(|v| v.contains(&n.id))) {
        let names = if n.over.is_some() { &mut over } else { &mut open };
        names.push(format!("“{}”", name_of(n)))
    }
    let mut parts = vec![];
    if !over.is_empty() {
        parts.push(format!("It took care of {}", listed(&over)))
    }
    if !open.is_empty() {
        parts.push(format!("It was meant to take care of {}, but that still goes on", listed(&open)))
    }
    parts
}
/// Where a text has to serve as the name, it is the whole text here.
fn named(text: Option<&str>, name: &str) -> String {
    if let Some(t) = text
        && !t.is_empty()
        && first_line(text) == name
    {
        quoted(t)
    } else {
        name.into()
    }
}
fn quote_if(text: Option<&str>) -> String {
    text.filter(|s| !s.is_empty()).map(quoted).unwrap_or_default()
}
fn own_words(text: Option<&str>, name: &str) -> String {
    quote_if(text.filter(|_| first_line(text) != name))
}
fn where_text(places: Option<&[String]>, now: &CarNow) -> String {
    let Some(places) = places else { return String::new() };
    let names: Vec<_> = places_of(&now.looks).iter().filter(|p| places.contains(&p.id)).map(|p| lower(&p.name)).collect();
    if names.is_empty() { String::new() } else { format!("Where: {}", listed(&names)) }
}
fn ruled_out_text(n: &NoticedEntry) -> String {
    n.ruled_out
        .as_ref()
        .filter(|v| !v.is_empty())
        .map_or_else(String::new, |v| format!("Checked, and not the cause: {}", v.iter().map(|s| lower(s)).collect::<Vec<_>>().join("; ")))
}
fn over_text(n: &NoticedEntry) -> String {
    let Some(o) = &n.over else { return "Still going on".into() };
    sentences(&[format!("{} {}", if o.how == HowOver::Fixed { "Fixed" } else { "Went away" }, on_day(&o.on)), quote_if(o.text.as_deref())])
}
/// An item of the shopping list is a reminder that says 'Buy oil filter'.
fn todo_text(t: &Todo) -> String {
    let text = in_one_line(&t.text);
    if t.buy.is_some() {
        format!("{}: {}", if t.done.is_some() { "Bought" } else { "To buy" }, re!(r"^Buy (?=\S)").replace(&text, ""))
    } else {
        format!("{}: {text}", if t.done.is_some() { "Done" } else { "To do" })
    }
}
fn due_by(t: &Todo, units: Units) -> String {
    let Some(d) = &t.due else { return String::new() };
    let when = [d.on.as_ref().map(|day| format!("by {}", format_on(day))), d.odometer.map(|km| format!("at {}", format_distance(km, units)))]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>()
        .join(" or ");
    if when.is_empty() { when } else { format!("Due {when}") }
}
/// 'about 116,800 mi today, worked out from the last reading (116,749 mi on Dec 25, 2026) and about 25 mi a day'
pub fn mileage_text(c: &Care, units: Units) -> String {
    let m = &c.mileage;
    let (Some(last), Some(now)) = (&m.last, m.now) else { return "not known, nobody has entered it yet".into() };
    if last.on == c.today {
        return format!("{}, read today", format_distance(last.km, units));
    }
    let daily = format!("{} a day", format_distance(m.pace, units));
    let read = format!("{} {}", format_distance(last.km, units), on_day(&last.on));
    let how = if m.assumed { format!("the {daily} most people drive, because one reading doesn’t tell more") } else { format!("about {daily}") };
    format!("about {} today, worked out from the last reading ({read}) and {how}", format_guess(now, units))
}
/// The whole plan by state, or None if there is none. Full adds notes and facts to what isn't due yet as well.
pub fn care_plan_text(c: &Care, units: Units, full: bool) -> Option<String> {
    if c.items.is_empty() {
        return None;
    }
    let mut groups = if let Some(m) = c.model {
        vec![format!("From the {}, the log and what the owner decided.", m.manual.name), format!("How the car asks for service: {}", display_text(m))]
    } else {
        vec!["Glovebox doesn’t know this car’s manual, so these are common rules. The manual counts.".into()]
    };
    for &(state, name) in CARE_GROUPS {
        let urgent = matches!(state, "asked" | "due" | "soon");
        let items: Vec<_> = c.items.iter().filter(|i| i.state.as_str() == state).map(|i| format!("- {}", care_line(i, c, units, full || urgent))).collect();
        if !items.is_empty() {
            groups.push(format!("**{name}**\n{}", items.join("\n")))
        }
    }
    Some(groups.join("\n\n"))
}
/// 'Change the oil and filter: the car has asked since Dec 18, 2026. Last done Jun 22, 2026 at 109,281 mi. Every year (owner’s manual, page 6-5).'
/// Full adds what to know and what to buy.
pub fn care_line(i: &Scheduled, c: &Care, units: Units, full: bool) -> String {
    use CareState::*;
    let when = if matches!(i.state, Off | NoRecord) { String::new() } else { format!(": {}", lower(&due_text(i, c, units))) };
    let mut lines = vec![format!("{}{when}", i.job.name)];
    if let Some(last) = last_done_text(i, units) {
        lines.push(last)
    } else if c.since.is_some() && i.from_new && !i.unknown && matches!(i.state, Due | Soon | Later) {
        lines.push("Nothing is logged, so it counts from when the car was new".into())
    }
    if i.state != WhenAsked {
        lines.push(interval_text(i, c, units))
    }
    if full {
        if let Some(note) = i.line.and_then(|l| l.note) {
            lines.push(note.into())
        }
        let facts = facts_of(c.model, i.job.id, c.plan.as_ref().and_then(|p| p.engine.as_deref()));
        if !facts.is_empty() {
            lines.push(format!("For this car: {}", facts.iter().map(|f| format!("{}: {}", lower(&f.name), f.value)).collect::<Vec<_>>().join("; ")))
        }
    }
    sentences(&lines)
}
/// 'Every year (owner’s manual, page 6-5)'. Without a manual, all of it is common rules, and the plan says so once.
fn interval_text(i: &Scheduled, c: &Care, units: Units) -> String {
    let source = if i.from == Source::Owner { "Set by the owner".into() } else { source_text(i) };
    let Some(e) = &i.every else { return source };
    let every = every_text(e, units);
    if c.model.is_some() || i.from == Source::Owner { format!("{every} ({})", lower_first(&source)) } else { every }
}
/// How the car itself asks for service, and what each of its codes means.
fn display_text(m: &Model) -> String {
    let d = &m.display;
    let parts = std::iter::once(d.what.to_string()).chain(d.codes.iter().map(|c| format!("{}: {}", c.name, c.means))).collect::<Vec<_>>();
    format!("{}: {}", d.name, sentences(&parts))
}
/// A name taken from a text can end like a sentence.
fn bare(name: &str) -> &str {
    name.strip_suffix('.').unwrap_or(name)
}
/// '1. **Engine runs lean** (needs a look): It began after …'
pub fn suggestion_line(s: &Suggestion, index: f64) -> String {
    let mut rest = String::new();
    let by = match &s.about {
        About::Noticed { entry } => Some(entry.by),
        About::Todo { todo } => {
            let said = format!("{}\n{}", s.title, s.why);
            if !trim(&todo.text).split('\n').all(|line| said.contains(trim(line))) {
                rest = format!(" {}", quoted(&todo.text))
            }
            Some(todo.by)
        }
        _ => None,
    };
    format!("{}. **{}**{}: {}{rest}{}", Num(index + 1.), bare(&s.title), if s.look { " (needs a look)" } else { "" }, s.why, signature(by))
}
/// Something that goes on, with what was ruled out and what is left.
pub fn noticed_text(e: &NoticedEntry, now: &CarNow, units: Units) -> String {
    let mileage = e.odometer.map_or_else(String::new, |km| format!(", at {}", format_distance(km, units)));
    let mut lines =
        vec![format!("- **{}**, since {} ({}){mileage}{}", bare(&name_of(e)), format_on(&e.on), ago_text(&e.on, &now.care.today), signature(Some(e.by)))];
    let mut parts = vec![];
    if let Some(text) = e.text.as_deref().filter(|s| !s.is_empty()) {
        parts.push(format!("{}: {}", if e.by == Writer::Claude { "As Claude wrote it down" } else { "In the owner’s words" }, quoted(text)))
    }
    parts.push(where_text(e.places.as_deref(), now));
    parts.push(ruled_out_text(e));
    if let Some(s) = e.symptom.as_deref().and_then(symptom_of) {
        let left = causes_left(s, e.ruled_out.as_deref().unwrap_or_default(), &now.looks);
        parts.push(if left.is_empty() {
            "All the usual causes are ruled out, so a shop should look at it".into()
        } else {
            format!(
                "{}, easiest to check first: {}",
                if e.ruled_out.as_ref().is_some_and(|v| !v.is_empty()) { "Usual causes that are left" } else { "Usual causes" },
                left.iter().map(|c| lower(&c.text)).collect::<Vec<_>>().join("; ")
            )
        });
        if let Some(d) = s.driving {
            parts.push(format!("Driving: {}", d.text))
        }
    }
    lines.extend(parts.into_iter().filter(|s| !s.is_empty()).map(|line| format!("  - {}", sentences(&[line]))));
    lines.join("\n")
}
/// 'How to check' and 'What usually fixes it' for each, after what to know before anybody touches this car.
pub fn causes_text(causes: &[CauseFor], looks: &Looks) -> String {
    let places: Vec<_> = causes.iter().filter(|c| c.check.as_ref().is_some_and(|s| !s.is_empty())).filter_map(|c| c.place.as_deref()).collect();
    let mut lines = vec![];
    if let Some(w) = careful_at(&places, looks) {
        lines.push(format!("Tell the owner first: {w}"))
    }
    for (i, c) in causes.iter().enumerate() {
        let check =
            c.check.as_ref().filter(|s| !s.is_empty()).map_or_else(|| "Telling this takes a shop or some experience".into(), |s| format!("How to check: {s}"));
        let fix = c.job.as_deref().and_then(job_of).map_or_else(String::new, |j| format!("What usually fixes it: {} ({})", lower(j.name), j.id));
        lines.push(format!("{}. {}", i + 1, sentences(&[&c.text, &check, &fix])))
    }
    lines.join("\n")
}
pub fn causes_left(s: &Symptom, ruled_out: &[String], looks: &Looks) -> Vec<CauseFor> {
    causes_for(s, looks).into_iter().filter(|c| !ruled_out.contains(&c.text)).collect()
}
#[derive(Deserialize)]
struct WithLooks {
    looks: Looks,
}
#[derive(Deserialize)]
struct Ruled {
    #[serde(rename = "ruledOut", default)]
    ruled: Vec<String>,
}
#[derive(Deserialize)]
struct WithCare {
    care: Care,
}
bridge! {
"sentences"=>|g|{let parts=g.get::<Vec<serde_json::Value>>(0)?;say(sentences(&parts.iter().filter_map(|p|p.as_str()).collect::<Vec<_>>()))},
"inOneLine"=>|g|say(in_one_line(&g.get::<String>(0)?)),
"quoted"=>|g|say(quoted(&g.get::<String>(0)?)),
"signatureNote"=>|g|say(signature_note(&g.get::<Vec<_>>(0)?)),
"entryLine"=>|g|say(entry_line(&g.get(0)?,&g.get(1)?,g.get(2)?)),
"mileageText"=>|g|say(mileage_text(&g.get(0)?,g.get(1)?)),
"carePlanText"=>|g|say(care_plan_text(&g.get::<WithCare>(0)?.care,g.get(1)?,g.get::<Option<bool>>(2)?.unwrap_or(false))),
"careLine"=>|g|say(care_line(&g.get(0)?,&g.get(1)?,g.get(2)?,g.get::<Option<bool>>(3)?.unwrap_or(false))),
"suggestionLine"=>|g|say(suggestion_line(&g.get(0)?,g.get(1)?)),
"noticedText"=>|g|say(noticed_text(&g.get(0)?,&g.get(1)?,g.get(2)?)),
"causesText"=>|g|say(causes_text(&g.get::<Vec<_>>(0)?,&g.get::<WithLooks>(1)?.looks)),
"causesLeft"=>|g|say(causes_left(g.get(0)?,&g.get::<Ruled>(1)?.ruled,&g.get::<WithLooks>(2)?.looks)),
}
