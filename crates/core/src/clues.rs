//! What the log and the car say about the same parts. A hint where to look first, never a proof.
use crate::{
    days::{add_days, day_of_text, days_between},
    jobs::{JobGroup, job_of},
    js::text::{compare, len},
    logbook::{open_noticed, places_in},
    looks::Looks,
    places::{Problem, SystemId, place_infos},
    records::{CheckUp, Entry, NoticedEntry, Work, happened_on, only},
    same::Same,
};
use indexmap::IndexSet;
use serde::{Deserialize, Serialize};
/// What the log adds to a fault the car reports.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Clues {
    /// Noticed by the owner, and it points to the same parts.
    pub noticed: Vec<Same<NoticedEntry>>,
    /// Work close by, shortly before it began. Something may not have been put back as it was.
    pub before: Vec<Same<Work>>,
    /// Work close by since the check-up. Only a new one can tell if it helped.
    pub since: Vec<Same<Work>>,
    /// Its parts and those close to them.
    pub near: Vec<String>,
}
/// Days. How long before the first sign of it work still counts as a reason.
const SHORTLY: f64 = 60.;
/// Small enough that work on one part means touching the others.
const CLOSE: &[SystemId] = &[SystemId::Air, SystemId::Fuel, SystemId::Exhaust, SystemId::Cooling, SystemId::Electrical];
/// These places and those close to them.
pub fn near_to(ids: &[String], looks: &Looks) -> Vec<String> {
    let places = place_infos(looks);
    let systems: IndexSet<_> = places.iter().filter(|p| CLOSE.contains(&p.system) && ids.iter().any(|id| id == p.id)).map(|p| p.system).collect();
    ids.iter().cloned().chain(places.iter().filter(|p| systems.contains(&p.system)).map(|p| p.id.to_string())).collect::<IndexSet<_>>().into_iter().collect()
}
fn at(problem: &Problem) -> impl Iterator<Item = &String> {
    problem.main.iter().chain(problem.suspects.iter().filter_map(|s| s.place.as_ref())).map(|p| &p.id)
}
/// Earlier are the check-ups before this one, and entries the whole log. Both newest first.
pub fn clues_of(problem: &Problem, check_up: &CheckUp, earlier: &[Same<CheckUp>], entries: &[Entry], looks: &Looks) -> Clues {
    let ids = at(problem).cloned().collect::<Vec<_>>();
    let near = near_to(&ids, looks);
    let works: Vec<_> =
        only::<Work>(entries).into_iter().filter(|w| !is_only_looking(w) && places_in(&w.clone().into()).iter().any(|id| near.contains(id))).collect();
    let seen = day_of_text(&check_up.at);
    let first = problem.codes.iter().map(|c| &c.since).min();
    let window = first.and_then(|first| earlier.iter().find(|c| c.at < *first).map(|c| (add_days(&day_of_text(&c.at), -SHORTLY), day_of_text(first))));
    Clues {
        near,
        noticed: open_noticed(entries).into_iter().filter(|n| points_to(n).iter().any(|id| ids.contains(id))).collect(),
        before: works
            .iter()
            .filter(|w| {
                window.as_ref().is_some_and(|(from, to)| {
                    let day = happened_on(&Entry::Work((*w).clone()));
                    day >= *from && day <= *to
                })
            })
            .cloned()
            .collect(),
        since: works.into_iter().filter(|w| !is_earlier(&w.clone().into(), &seen, Some(&check_up.id))).collect(),
    }
}
/// Where something the owner noticed can come from.
pub fn points_to(entry: &Same<NoticedEntry>) -> Vec<String> {
    let mut places = places_in(&entry.clone().into());
    if let Some(s) = entry.symptom.as_deref().and_then(symptom_of) {
        places.extend(s.causes.iter().filter(|c| !entry.ruled_out.iter().flatten().any(|t| t == c.text)).filter_map(|c| c.place.map(String::from)));
    }
    places
}
use crate::symptoms::symptom_of;
/// What the last check-up found that can come from one of these places.
pub fn faults_at<'a>(places: &[String], problems: &'a [Problem]) -> Vec<&'a Problem> {
    problems.iter().filter(|p| is_at(p, places)).collect()
}
pub fn is_at(problem: &Problem, places: &[String]) -> bool {
    at(problem).any(|p| places.contains(p))
}
#[derive(Deserialize)]
pub struct Began {
    pub on: String,
    /// Missing for something that isn't in the log yet.
    pub id: Option<String>,
}
/// Of two entries from one day, the one that was made first counts as the earlier one.
fn made_at(id: &str) -> &str {
    id.split_once('/').map_or(id, |(_, rest)| rest)
}
fn is_earlier(entry: &Entry, on: &str, id: Option<&str>) -> bool {
    let day = happened_on(entry);
    day.as_str() < on || (day == on && id.is_none_or(|id| compare(made_at(entry.id()), made_at(id)).is_lt()))
}
/// Nothing was taken apart for it.
fn is_only_looking(work: &Work) -> bool {
    work.title.as_deref().is_none_or(str::is_empty)
        && work.places.as_ref().is_none_or(Vec::is_empty)
        && !work.jobs.is_empty()
        && work.jobs.iter().all(|id| job_of(id).is_some_and(|j| matches!(j.group, JobGroup::Checks | JobGroup::Papers)))
}
/// Work shortly before it began, in these places or close to them. Something may not have been put back as it was. Newest first.
pub fn work_before(began: &Began, places: &[String], entries: &[Entry], looks: &Looks) -> Vec<Same<Work>> {
    let near = near_to(places, looks);
    only::<Work>(entries)
        .into_iter()
        .filter(|w| {
            let entry = w.clone().into();
            let day = happened_on(&entry);
            // Of a repair 'in 2026', nobody knows if it was shortly before.
            len(&day) > 4
                && len(&began.on) > 4
                && is_earlier(&entry, &began.on, began.id.as_deref())
                && days_between(&day, &began.on) <= SHORTLY
                && !is_only_looking(w)
                && places_in(&entry).iter().any(|p| near.contains(p))
        })
        .collect()
}
/// Work in these very places since it began, that nobody has said to be the cure. Newest first.
pub fn work_since(entry: &NoticedEntry, places: &[String], entries: &[Entry]) -> Vec<Same<Work>> {
    only::<Work>(entries)
        .into_iter()
        .filter(|w| {
            let work = w.clone().into();
            !is_earlier(&work, &entry.on, Some(&entry.id))
                && !w.fixes.iter().flatten().any(|id| *id == entry.id)
                && !is_only_looking(w)
                && places_in(&work).iter().any(|p| places.contains(p))
        })
        .collect()
}
/// What took care of it, newest first.
pub fn work_for(id: &str, entries: &[Entry]) -> Vec<Same<Work>> {
    only::<Work>(entries).into_iter().filter(|w| w.fixes.iter().flatten().any(|i| i == id)).collect()
}
#[derive(Serialize)]
pub struct Times {
    pub before: Vec<Same<NoticedEntry>>,
    pub after: Vec<Same<NoticedEntry>>,
}
/// The same thing noticed at other times, newest first.
pub fn other_times(entry: &NoticedEntry, entries: &[Entry]) -> Times {
    let (before, after) = only::<NoticedEntry>(entries)
        .into_iter()
        .filter(|n| n.symptom.is_some() && n.symptom == entry.symptom && n.id != entry.id)
        .partition(|n| is_earlier(&n.clone().into(), &entry.on, Some(&entry.id)));
    Times { before, after }
}
#[derive(Deserialize)]
struct ById {
    id: String,
}

#[test]
fn work_around_a_symptom_on_the_same_day() {
    use crate::{js::Date, looks::looks_of, records::new_car};
    let looks = looks_of(&new_car("2008 Pontiac Torrent", Some(Date(0))));
    let day = "2026-12-01";
    let noticed = Same::new(NoticedEntry { id: "noticed/02".into(), on: day.into(), symptom: Some("brake-squeal".into()), ..Default::default() });
    let places = points_to(&noticed);
    assert!(places.iter().any(|p| p == "front-brakes"));
    let first = Same::new(Work { id: "work/01".into(), on: day.into(), places: Some(vec!["front-brakes".into()]), ..Default::default() });
    let second = first.with(|w| w.id = "work/03".into());
    let fix = first.with(|w| {
        w.id = "work/04".into();
        w.fixes = Some(vec![noticed.id.clone()]);
    });
    let inspection = first.with(|w| {
        w.places = None;
        w.jobs = vec!["brake-check".into()];
    });
    let before = noticed.with(|n| n.id = "noticed/00".into());
    let after = noticed.with(|n| n.id = "noticed/05".into());
    let entries = vec![
        after.clone().into(),
        fix.clone().into(),
        second.clone().into(),
        noticed.clone().into(),
        inspection.into(),
        first.clone().into(),
        before.clone().into(),
    ];
    let began = Began { on: day.into(), id: Some(noticed.id.clone()) };
    assert_eq!(work_before(&began, &places, &entries, &looks), [first]);
    assert_eq!(work_since(&noticed, &places, &entries), [second]);
    assert_eq!(work_for(&noticed.id, &entries), [fix]);
    let times = other_times(&noticed, &entries);
    assert_eq!(times.before, [before]);
    assert_eq!(times.after, [after]);
}

bridge! {
"nearTo"=>|g|say(near_to(&g.get::<Vec<_>>(0)?,&g.get(1)?)),
"cluesOf"=>|g|say(clues_of(&g.get(0)?,&g.get(1)?,&g.get::<Vec<_>>(2)?,&g.get::<Vec<_>>(3)?,&g.get(4)?)),
"pointsTo"=>|g|say(points_to(&g.get(0)?)),
"faultsAt"=>|g|say(faults_at(&g.get::<Vec<_>>(0)?,&g.get::<Vec<_>>(1)?)),
"isAt"=>|g|say(is_at(&g.get(0)?,&g.get::<Vec<_>>(1)?)),
"workBefore"=>|g|say(work_before(&g.get(0)?,&g.get::<Vec<_>>(1)?,&g.get::<Vec<_>>(2)?,&g.get(3)?)),
"workSince"=>|g|say(work_since(&g.get(0)?,&g.get::<Vec<_>>(1)?,&g.get::<Vec<_>>(2)?)),
"workFor"=>|g|say(work_for(&g.get::<ById>(0)?.id,&g.get::<Vec<_>>(1)?)),
"otherTimes"=>|g|say(other_times(&g.get(0)?,&g.get::<Vec<_>>(1)?)),
}
