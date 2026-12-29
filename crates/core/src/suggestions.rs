use crate::sort::InOrder;
use crate::{
    care::{Care, Service},
    clues::Clues,
    format::Units,
    looks::Looks,
    places::Problem,
    records::{CheckUp, Entry, NoticedEntry, Todo},
    same::Same,
};
use serde::{Deserialize, Serialize};
/// What a good mechanic would say about this car today.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Suggestion {
    /// Another one when there is a new reason, so "Not now" only holds back what the owner has seen.
    pub id: String,
    pub about: About,
    /// What to do or what is wrong, in a few words.
    pub title: String,
    /// Why now, in one or two short sentences.
    pub why: String,
    /// Something may be wrong. Everything else is only time for it.
    pub look: bool,
    /// They light up in the car.
    pub places: Vec<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "is", rename_all = "kebab-case")]
pub enum About {
    Problem {
        problem: Box<Problem>,
        clues: Clues,
    },
    Noticed {
        entry: Same<NoticedEntry>,
    },
    Symptom {
        symptom: String,
    },
    Service {
        service: Service,
    },
    /// Jobs that nobody can date.
    CatchUp {
        jobs: Vec<String>,
    },
    Job {
        job: String,
    },
    #[serde(rename = "to-do")]
    Todo {
        todo: Same<Todo>,
    },
    /// The whole shopping list, because five parts are one trip to the store.
    Shopping {
        todos: Vec<Same<Todo>>,
    },
    CheckUp,
    Mileage,
    Setup,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Known {
    pub looks: Looks,
    /// Everything about the car, newest first.
    pub entries: Vec<Entry>,
    pub check_ups: Vec<Same<CheckUp>>,
    /// What the newest check-up found.
    pub problems: Vec<Problem>,
    pub care: Care,
    pub units: Units,
    /// See takes_adapter in name.rs.
    pub takes_adapter: bool,
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TopUp {
    pub job: &'static str,
    pub change: &'static str,
    pub symptom: &'static str,
    pub title: &'static str,
    pub why: &'static str,
}
pub static TOP_UPS: &[TopUp] = &[
    TopUp {
        job: "oil-top-up",
        change: "oil",
        symptom: "uses-oil",
        title: "It uses up oil",
        why: "Look for drops under the car, and for blue smoke from the exhaust.",
    },
    TopUp {
        job: "coolant-top-up",
        change: "coolant",
        symptom: "loses-coolant",
        title: "It loses coolant",
        why: "Coolant doesn’t get used up, so it must be getting out somewhere.",
    },
];
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Age {
    pub job: &'static str,
    pub check: &'static str,
    pub years: f64,
    pub title: &'static str,
    pub why: &'static str,
}
pub static AGES: &[Age] = &[
    Age {
        job: "battery",
        check: "battery-check",
        years: 4.0,
        title: "Have the 12-volt battery tested",
        why: "It is from {}. Most last three to five years, and many parts stores test them for free.",
    },
    Age {
        job: "new-tires",
        check: "tire-pressure",
        years: 6.0,
        title: "Check the age of the tires",
        why: "They are from {}. Rubber hardens with the years, even if there is tread left.",
    },
];

use crate::{
    care::{CareItem, CareState, due_text, services_of, unrecorded},
    clues::clues_of,
    days::{day_of_text, days_between, format_on},
    finder::{
        fits,
        list::{item_of, open_items},
    },
    format::format_distance,
    fuel::{legs_of, trend_of},
    js::{
        Num,
        num::round,
        text::{len, slice, trim, trim_end},
    },
    logbook::{ago_text, asked_text, name_of, on_day, open_noticed, places_in, shortly},
    papers::reminders::is_from_paper,
    records::{Asked, Fuel, Work, only},
    stories::Advice,
    symptoms::{causes_for, symptom_of},
    words::{cut, first_line, listed, lower},
};
use indexmap::IndexSet;
/// The most important first.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Rank {
    Stop,
    Recheck,
    Problem,
    Noticed,
    Pattern,
    Asked,
    Start,
    Due,
    Todo,
    Soon,
    Someday,
    Trend,
    Shopping,
    Unknown,
    Idea,
}
type Said = (Rank, Suggestion);
type Told<'a> = (&'a Problem, Clues);
/// Advice is what a shop said about the same jobs.
struct Advised {
    service: Service,
    advice: Vec<Same<Todo>>,
}
fn say_it(rank: Rank, id: impl Into<String>, about: About, title: impl Into<String>, why: impl Into<String>) -> Said {
    (rank, Suggestion { id: id.into(), about, title: title.into(), why: why.into(), look: false, places: vec![] })
}
pub fn suggestions_of(k: &Known) -> Result<Vec<Suggestion>, String> {
    let told: Vec<_> = if let Some((check, earlier)) = k.check_ups.split_first() {
        k.problems.iter().map(|p| (p, clues_of(p, check, earlier, &k.entries, &k.looks))).collect()
    } else {
        vec![]
    };
    // The care plan and a shop often mean the same job. It comes once, and from whoever knows when.
    let advice: Vec<_> = only::<Todo>(&k.entries).into_iter().filter(|t| is_from_paper(t)).collect();
    let services: Vec<_> = services_of(&k.care)
        .into_iter()
        .filter(|s| s.asked.is_some() || s.items.first().is_none_or(|i| !i.unknown || !advice.iter().any(|t| t.job.as_deref() == Some(i.job.id))))
        .map(|service| {
            let advice = advice.iter().filter(|t| service.items.iter().any(|i| Some(i.job.id) == t.job.as_deref())).cloned().collect();
            Advised { service, advice }
        })
        .collect();
    let mut said = about_problems(&told);
    said.extend(about_noticed(k, &told));
    said.extend(about_top_ups(k));
    said.extend(about_checking(k, &told));
    said.extend(about_knowing(&k.care));
    said.extend(about_services(k, &services)?);
    said.extend(about_todos(k, &services));
    said.extend(about_shopping(k));
    said.extend(about_fuel(k));
    said.extend(about_age(k));
    said.extend(about_recalls(k));
    said.order_by_key(|s| s.0);
    Ok(said.into_iter().map(|s| s.1).collect())
}
fn about_problems(told: &[Told]) -> Vec<Said> {
    told.iter()
        .map(|&(p, ref clues)| {
            let rank = if p.driving.as_ref().is_some_and(|d| d.advice == Advice::Stop) { Rank::Stop } else { Rank::Problem };
            let mut said = say_it(
                rank,
                format!("problem/{}", p.id),
                About::Problem { problem: Box::new(p.clone()), clues: clues.clone() },
                &p.title,
                why_problem(p, clues),
            );
            said.1.look = true;
            said.1.places = p.main.iter().map(|p| p.id.clone()).collect();
            said
        })
        .collect()
}
const RULED_OUT: &str = "You ruled out the usual causes, so a shop should look at it.";
fn why_problem(p: &Problem, c: &Clues) -> String {
    if let Some(w) = c.since.first() {
        return format!("You logged {} since then. A new check-up shows if it helped.", shortly(w, &c.near));
    }
    if let Some(d) = &p.driving
        && d.advice == Advice::Stop
    {
        return d.text.clone();
    }
    // Whoever has already ruled something out is past that.
    if let Some(w) = c.before.first()
        && p.ruled_out.is_empty()
    {
        return format!("It began after {} {}. Check what was taken apart then.", shortly(w, &c.near), on_day(&w.on));
    }
    let Some(first) = p.suspects.first() else { return if p.ruled_out.is_empty() { p.means.clone() } else { RULED_OUT.into() } };
    format!("Check {}: {}.", if p.ruled_out.is_empty() { "first" } else { "next" }, lower(&first.text))
}
fn about_noticed(k: &Known, told: &[Told]) -> Vec<Said> {
    open_noticed(&k.entries)
        .into_iter()
        .map(|entry| {
            let symptom = entry.symptom.as_deref().and_then(symptom_of);
            let usual = symptom.map_or_else(Vec::new, |s| causes_for(s, &k.looks));
            let causes: Vec<_> = usual.iter().filter(|c| entry.ruled_out.as_ref().is_none_or(|r| !r.contains(&c.text))).collect();
            let stop = symptom.and_then(|s| s.driving).filter(|d| d.advice == Advice::Stop);
            let partner = told.iter().find(|(_, c)| c.noticed.contains(&entry)).map(|(p, _)| *p);
            let why = if let Some(d) = stop {
                d.text.into()
            } else if let Some(p) = partner {
                format!("It fits “{}”. Both can come from the same parts.", p.title)
            } else if let Some(first) = causes.first() {
                format!("Check {}: {}.", if causes.len() < usual.len() { "next" } else { "first" }, lower(&first.text))
            } else if !usual.is_empty() {
                RULED_OUT.into()
            } else {
                "Find out where it comes from, or log how it ended.".into()
            };
            let own = places_in(&entry.clone().into());
            let possible: Vec<_> = causes.iter().filter_map(|c| c.place.clone()).collect();
            // A part that would also explain the fault is the most likely one.
            let shared = possible
                .iter()
                .find(|id| partner.is_some_and(|p| p.main.iter().chain(p.suspects.iter().filter_map(|s| s.place.as_ref())).any(|v| v.id == **id)));
            let places = if own.is_empty() { shared.or_else(|| possible.first()).cloned().into_iter().collect() } else { own };
            (
                if stop.is_some() { Rank::Stop } else { Rank::Noticed },
                Suggestion {
                    id: format!("noticed/{}", entry.id),
                    title: name_of(&entry),
                    why: format!("Since {}. {why}", format_on(&entry.on)),
                    about: About::Noticed { entry },
                    look: true,
                    places,
                },
            )
        })
        .collect()
}
/// One top-up is nothing. Several mean that something is getting lost.
fn about_top_ups(k: &Known) -> Vec<Said> {
    let today = &k.care.today;
    TOP_UPS
        .iter()
        .filter_map(|t| {
            let from = last_done(&k.entries, t.change).filter(|w| days_between(&w.on, today) < 365.);
            let times: Vec<_> = only::<Work>(&k.entries)
                .into_iter()
                .filter(|w| {
                    w.jobs.iter().any(|id| id == t.job)
                        && match &from {
                            Some(f) => w.on > f.on,
                            None => days_between(&w.on, today) <= 365.,
                        }
                })
                .collect();
            let count = times.len();
            if count < 2 || open_noticed(&k.entries).iter().any(|n| n.symptom.as_deref() == Some(t.symptom)) {
                return None;
            }
            let how = if count == 2 { "twice".into() } else { format!("{count} times") };
            Some((
                Rank::Pattern,
                Suggestion {
                    id: format!("top-up/{}/{count}", t.job),
                    about: About::Symptom { symptom: t.symptom.into() },
                    title: t.title.into(),
                    why: format!("You topped it off {how} {}. {}", if from.is_some() { "since the last change" } else { "in a year" }, t.why),
                    look: true,
                    places: places_in(&times[0].clone().into()),
                },
            ))
        })
        .collect()
}
fn about_checking(k: &Known, told: &[Told]) -> Option<Said> {
    let Some(check) = k.check_ups.first() else {
        return k.takes_adapter.then(|| {
            say_it(Rank::Start, "check-up/first", About::CheckUp, "Run the first check-up", "It shows how the car is now. Later ones show what has changed.")
        });
    };
    if let Some((repair, near)) = told.iter().find_map(|(_, c)| c.since.first().map(|w| (w, &c.near))) {
        return Some(say_it(
            Rank::Recheck,
            format!("check-up/after/{}", repair.id),
            About::CheckUp,
            "Run a check-up to see if it helped",
            format!("You logged {} after the last one.", shortly(repair, near)),
        ));
    }
    let day = day_of_text(&check.at);
    (days_between(&day, &k.care.today) > 90.).then(|| {
        say_it(Rank::Idea, format!("check-up/{day}"), About::CheckUp, "Run a check-up", format!("The last one was {}.", ago_text(&day, &k.care.today)))
    })
}
/// What the plan can't do without.
fn about_knowing(c: &Care) -> Vec<Said> {
    let mut said = vec![];
    if let Some(last) = &c.mileage.last {
        if days_between(&last.on, &c.today) > 45. {
            said.push(say_it(
                Rank::Idea,
                format!("mileage/{}", last.on),
                About::Mileage,
                "Update the mileage",
                format!("The last one is from {}, so the plan goes by an estimate.", format_on(&last.on)),
            ))
        }
    } else {
        said.push(say_it(Rank::Start, "mileage/none", About::Mileage, "Enter the mileage", "Most of the care plan goes by it."))
    }
    let missing = short_names(&unrecorded(c));
    let n = missing.len();
    if n > 0 && c.young && c.since.is_none() {
        said.push(say_it(
            Rank::Start,
            "setup/since",
            About::Setup,
            "Enter when it was new",
            format!("The first service of a young car goes by the calendar: {}.", listed(&and_more(missing))),
        ))
    } else if n > 0 {
        said.push(say_it(
            Rank::Start,
            format!("setup/{n}"),
            About::Setup,
            "Fill in what was done before",
            format!("Until then, nobody can say when {} due: {}.", if n == 1 { "this is" } else { "these are" }, listed(&and_more(missing))),
        ))
    } else if let Some(model) = c.model
        && model.engines.len() > 1
        && c.plan.as_ref().and_then(|p| p.engine.as_ref()).is_none()
    {
        let mut one = say_it(
            Rank::Start,
            "setup/engine",
            About::Setup,
            "Say which engine it has",
            format!("Oil, filters and parts depend on it. This car came with a {}.", model.engines.iter().map(|e| e.name).collect::<Vec<_>>().join(" or a ")),
        );
        one.1.places.push("engine".into());
        said.push(one)
    }
    said
}
const MOST_NAMES: usize = 3;
fn and_more(mut names: Vec<String>) -> Vec<String> {
    if names.len() > MOST_NAMES + 1 {
        let left = names.len() - MOST_NAMES;
        names.truncate(MOST_NAMES);
        names.push(format!("{left} more"))
    }
    names
}
/// The oil first, because everybody knows what it is and why it matters.
fn short_names(items: &[CareItem]) -> Vec<String> {
    let mut items = items.to_vec();
    items.order_by_key(|i| i.job.id != "oil");
    items.iter().map(|i| lower(i.job.short)).collect()
}
fn about_services(k: &Known, services: &[Advised]) -> Result<Vec<Said>, String> {
    let undated: Vec<_> = services.iter().filter_map(|s| s.service.items.first().filter(|i| i.unknown && s.service.asked.is_none()).cloned()).collect();
    let n = undated.len();
    let mut said = vec![];
    for s in services {
        if n > 2 && s.service.items.first().is_some_and(|i| undated.iter().any(|other| other.is(i))) {
            continue;
        }
        said.push(about_service(s, &k.care, k.units)?)
    }
    if n > 2 {
        said.push(say_it(
            Rank::Unknown,
            format!("catch-up/{n}"),
            About::CatchUp { jobs: undated.iter().map(|i| i.job.id.to_string()).collect() },
            format!("Catch up on {n} jobs"),
            format!("Nobody knows when they were last done: {}. Once done and logged, the plan takes over.", listed(&and_more(short_names(&undated)))),
        ))
    }
    Ok(said)
}
fn about_service(a: &Advised, c: &Care, units: Units) -> Result<Said, String> {
    let s = &a.service;
    let due = s.state != CareState::Soon || a.advice.iter().any(|t| pressing(t, c) == Rank::Todo);
    let id = if due { re!(r"\/soon$").replace(&s.id, "/due").into_owned() } else { s.id.clone() };
    let places = s.items.iter().flat_map(|i| i.job.places.iter().map(|p| p.to_string())).collect::<IndexSet<_>>().into_iter().collect();
    let mut along = if s.items.len() > 1 { format!(" At the same time: {}.", listed(&and_more(short_names(&s.items[1..])))) } else { String::new() };
    for t in &a.advice {
        along.push_str(trim_end(&format!(" {}", words_beside(t))))
    }
    let (rank, title, why) = match (s.items.first(), &s.asked) {
        (None, Some(asked)) => (Rank::Asked, asked_text(&asked.codes, c.model), "Look up what it stands for in the owner’s manual.".into()),
        (None, None) => return Err("A service without a job must be one the car asked for".into()),
        (Some(main), Some(asked)) => {
            let why = if s.begun { format!("Still open from {}, when the car asked for service.", format_on(&asked.on)) } else { asked_since(asked, c) };
            (Rank::Asked, main.job.name.into(), format!("{why}{along}"))
        }
        (Some(main), _) if main.unknown => (
            Rank::Unknown,
            main.job.name.into(),
            if main.every.as_ref().and_then(|e| e.months) == Some(1.) {
                main.job.why
            } else {
                "Nobody knows when it was last done. Once done and logged, the plan takes over."
            }
            .into(),
        ),
        (Some(main), _) => (if due { Rank::Due } else { Rank::Soon }, main.job.name.into(), format!("{}.{along}", due_text(main, c, units))),
    };
    Ok((rank, Suggestion { id, places, about: About::Service { service: s.clone() }, title, why, look: false }))
}
/// The letters and numbers of a display say something, the name of a light only repeats the job.
fn asked_since(a: &Asked, c: &Care) -> String {
    let names: Vec<_> =
        a.codes.iter().map(|id| c.model.and_then(|m| m.display.codes.iter().find(|code| code.id == id)).map_or(id.as_str(), |v| v.name)).collect();
    if names.iter().all(|s| len(s) < 3) {
        format!("The car has shown {} since {}.", listed(&names), format_on(&a.on))
    } else {
        format!("The car has asked for it since {}.", format_on(&a.on))
    }
}
fn about_todos(k: &Known, services: &[Advised]) -> Vec<Said> {
    only::<Todo>(&k.entries)
        .into_iter()
        .filter(|t| t.done.is_none() && t.buy.is_none() && !services.iter().any(|s| s.advice.contains(t)))
        .map(|t| {
            let on = t.due.as_ref().and_then(|d| d.on.as_deref());
            let km = t.due.as_ref().and_then(|d| d.odometer);
            let rank = pressing(&t, &k.care);
            let when = [on.map(|d| format!("by {}", format_on(d))), km.map(|n| format!("at {}", format_distance(n, k.units)))]
                .into_iter()
                .flatten()
                .collect::<Vec<_>>()
                .join(" or ");
            let due = format!("{} {when}.", if rank == Rank::Todo && on != Some(&k.care.today) { "Was due" } else { "Due" });
            let mut why = String::new();
            if is_from_paper(&t) {
                why = [(!when.is_empty()).then_some(due), Some(words_beside(&t))].into_iter().flatten().filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" ")
            }
            if why.is_empty() {
                why = if when.is_empty() { "On your list.".into() } else { format!("On your list {when}.") }
            }
            let title = first_line(Some(&t.text));
            say_it(rank, format!("to-do/{}{}", t.id, if rank == Rank::Todo { "/due" } else { "" }), About::Todo { todo: t }, title, why)
        })
        .collect()
}
/// What a shop said, below what is to be done.
fn words_beside(t: &Todo) -> String {
    cut(Some(&trim(&t.text).split('\n').skip(1).collect::<Vec<_>>().join(" ")), 160).unwrap_or_default()
}
fn pressing(t: &Todo, c: &Care) -> Rank {
    let days = t.due.as_ref().and_then(|d| d.on.as_ref()).map_or(f64::INFINITY, |on| days_between(&c.today, on));
    let distance = t.due.as_ref().and_then(|d| d.odometer).zip(c.mileage.now).map_or(f64::INFINITY, |(km, now)| km - now);
    if days <= 0. || distance <= 0. {
        Rank::Todo
    } else if days.min(distance / c.mileage.pace.max(1.)) <= 30. {
        Rank::Soon
    } else {
        Rank::Someday
    }
}
/// One for the whole list, and only high up if something on it has a day. A part that is added later brings it back after "Not now".
fn about_shopping(k: &Known) -> Option<Said> {
    let todos = open_items(&k.entries);
    let newest = todos.last()?;
    let rank = todos.iter().map(|t| pressing(t, &k.care)).filter(|r| matches!(r, Rank::Todo | Rank::Soon)).min().unwrap_or(Rank::Shopping);
    let known = fits::Known::from(&k.care);
    let items: Vec<_> = todos.iter().map(|t| item_of(t.clone(), &known, k.units)).collect();
    let (title, why) = if let [first] = items.as_slice() {
        (
            first_line(Some(&format!("Buy {}", lower(&first.name)))),
            format!("On your shopping list{}.", first.fits.as_ref().map_or_else(String::new, |f| format!(": {f}"))),
        )
    } else {
        (format!("Buy {} things", todos.len()), format!("On your shopping list: {}.", listed(&and_more(items.iter().map(|i| lower(&i.name)).collect()))))
    };
    Some(say_it(rank, format!("shopping/{}{}", newest.id, if rank == Rank::Todo { "/due" } else { "" }), About::Shopping { todos }, title, why))
}
/// Less than this is weather and traffic.
const NOTABLE: f64 = 0.12;
fn about_fuel(k: &Known) -> Option<Said> {
    let trend = trend_of(&legs_of(&k.entries)).filter(|n| *n >= NOTABLE)?;
    let fuel = only::<Fuel>(&k.entries);
    let mut said = say_it(
        Rank::Trend,
        format!("fuel/{}", slice(&fuel.first()?.on, 0, Some(7))),
        About::Job { job: "tire-pressure".into() },
        "It uses more fuel lately",
        format!("{}% more over the last three tanks. Check the tire pressure first. Cold weather and short trips do it too.", Num(round(trend * 100.))),
    );
    said.1.places.push("tires".into());
    Some(said)
}
fn about_age(k: &Known) -> Vec<Said> {
    let today = &k.care.today;
    AGES.iter()
        .filter_map(|a| {
            let work = last_done(&k.entries, a.job)?;
            let checked = last_done(&k.entries, a.check);
            if days_between(&work.on, today) < a.years * 365. || checked.is_some_and(|w| days_between(&w.on, today) < 180.) {
                return None;
            }
            let mut said =
                say_it(Rank::Trend, format!("age/{}", work.id), About::Job { job: a.check.into() }, a.title, a.why.replace("{}", &format_on(&work.on)));
            said.1.places = places_in(&work.into());
            Some(said)
        })
        .collect()
}
fn about_recalls(k: &Known) -> Option<Said> {
    if last_done(&k.entries, "recall").is_some_and(|w| days_between(&w.on, &k.care.today) <= 365.) {
        return None;
    }
    Some(say_it(
        Rank::Idea,
        "recall",
        About::Job { job: "recall".into() },
        "Look for open recalls",
        "Dealers fix them for free, even if you bought the car used.",
    ))
}
fn last_done(entries: &[Entry], job: &str) -> Option<Same<Work>> {
    only::<Work>(entries).into_iter().find(|w| w.jobs.iter().any(|id| id == job))
}
/// Whether what is wrong could come from there.
pub fn suspects(s: &Suggestion, place: &str) -> bool {
    let of = |id: &str| symptom_of(id).is_some_and(|s| s.causes.iter().any(|c| c.place == Some(place)));
    s.places.iter().any(|p| p == place)
        || match &s.about {
            About::Problem { problem, .. } => problem.suspects.iter().any(|s| s.place.as_ref().is_some_and(|p| p.id == place)),
            About::Noticed { entry } => entry.symptom.as_deref().is_some_and(of),
            About::Symptom { symptom } => of(symptom),
            _ => false,
        }
}
#[derive(Serialize)]
pub struct Split {
    pub now: Vec<Suggestion>,
    pub later: Vec<Suggestion>,
}
/// Splits off what the owner put off with "Not now". What needs a look can't wait like that.
pub fn put_off(suggestions: Vec<Suggestion>, care: &Care) -> Split {
    split_by(suggestions, care.plan.as_deref(), &care.today, care.mileage.now)
}
fn split_by(suggestions: Vec<Suggestion>, plan: Option<&crate::records::Plan>, today: &str, odometer: Option<f64>) -> Split {
    let (later, now) = suggestions.into_iter().partition(|s| {
        !s.look
            && plan
                .and_then(|p| p.later.as_ref()?.get(&s.id))
                .is_some_and(|until| until.on.as_ref().is_some_and(|d| d.as_str() > today) || until.odometer.is_some_and(|n| n > odometer.unwrap_or_default()))
    });
    Split { now, later }
}

#[test]
fn suspects_include_the_causes_of_a_symptom() {
    let suggestion = Suggestion {
        id: "test".into(),
        title: String::new(),
        why: String::new(),
        look: true,
        places: vec!["rear-brakes".into()],
        about: About::Symptom { symptom: "brake-squeal".into() },
    };
    assert!(suspects(&suggestion, "front-brakes"));
    assert!(suspects(&suggestion, "rear-brakes"));
    assert!(!suspects(&suggestion, "battery"));
}

bridge! {
"suggestionsOf"=>|g|say(suggestions_of(&g.get(0)?)?),
"suspects"=>|g|say(suspects(&g.get(0)?,&g.get::<String>(1)?)),
"putOff"=>|g|{
    #[derive(Deserialize)]
    struct When {plan:Option<crate::records::Plan>, today:String, mileage:crate::mileage::MileageNow}
    let when=g.get::<When>(1)?;
    say(split_by(g.get(0)?,when.plan.as_ref(),&when.today,when.mileage.now))
},
}
