//! What a car needs and when, from its manual, its log and what the owner decided.
use crate::sort::InOrder;
use crate::{
    days::{add_days, add_months, days_between, format_on},
    format::{Units, distance_unit, format_about, format_distance, from_km},
    jobs::{Job, is_done_with, job_of, jobs_for},
    js::{
        Num,
        num::{grouped, number, round},
        text::{len, locale_compare, slice},
    },
    looks::looks_of,
    mileage::{MileageNow, km_on, mileage_of},
    models::{CareLine, Interval, MODELS, Model, model_of},
    name::read_name,
    records::{Asked, CarRecord, Entry, Every, JobPlan, Plan, Use, Work, happened_on, only},
    same::Same,
};
use CareState::*;
use indexmap::{IndexMap, IndexSet};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CareState {
    /// The car's own display asks for it.
    #[serde(rename = "asked")]
    AskedNow,
    Due,
    Soon,
    Later,
    /// Only the car's display knows when.
    WhenAsked,
    /// It should have been done by now, but the log says nothing.
    NoRecord,
    /// The owner says this car doesn't need it.
    Off,
}
impl CareState {
    pub fn as_str(self) -> &'static str {
        match self {
            AskedNow => "asked",
            Due => "due",
            Soon => "soon",
            Later => "later",
            WhenAsked => "when-asked",
            NoRecord => "no-record",
            Off => "off",
        }
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    Owner,
    Manual,
    #[serde(rename = "rule of thumb")]
    RuleOfThumb,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Last {
    pub on: String,
    pub km: Option<f64>,
    pub work: Same<Work>,
}
#[derive(Default, Clone, Debug, Serialize, Deserialize)]
pub struct DueAt {
    pub on: Option<String>,
    pub km: Option<f64>,
}

mod days_left_value {
    use serde::{Deserialize, Deserializer, Serialize, Serializer};
    pub fn serialize<S: Serializer>(v: &f64, s: S) -> Result<S::Ok, S::Error> {
        if v.is_finite() { v.serialize(s) } else { s.collect_map([("$num", "Infinity")]) }
    }
    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<f64, D::Error> {
        #[derive(Deserialize)]
        #[serde(untagged)]
        enum Days {
            Count(f64),
            Endless {
                #[serde(rename = "$num")]
                number: String,
            },
        }
        Ok(match Days::deserialize(d)? {
            Days::Count(n) => n,
            Days::Endless { number } => crate::js::num::number(&number),
        })
    }
}
impl<'de> Deserialize<'de> for &'static CareLine {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        struct Line {
            job: String,
            page: Option<String>,
            note: Option<String>,
        }
        let line = Line::deserialize(d)?;
        MODELS
            .iter()
            .flat_map(|m| m.care)
            .find(|l| l.job == line.job && l.page == line.page.as_deref() && l.note == line.note.as_deref())
            .ok_or_else(|| serde::de::Error::custom(format!("Unknown care line for {}", line.job)))
    }
}
impl From<Interval> for Every {
    fn from(i: Interval) -> Self {
        Self { km: i.km, months: i.months, ..Default::default() }
    }
}

pub type CareItem = Same<Scheduled>;
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Scheduled {
    pub job: Job,
    pub state: CareState,
    /// The newest entry in the log.
    pub last: Option<Last>,
    pub every: Option<Every>,
    pub from: Source,
    /// What the manual says about it.
    pub line: Option<&'static CareLine>,
    /// By the calendar, and by the odometer.
    pub due: DueAt,
    /// Days until it is due, whichever comes first. Negative if it was due. Infinity if nothing says when.
    #[serde(with = "days_left_value")]
    pub left: f64,
    /// It goes along with the next oil change.
    pub with_oil: bool,
    /// Nothing is logged, so it counts from when the car was new.
    pub from_new: bool,
    /// The owner doesn't know when it was last done.
    pub unknown: bool,
    pub asked: Option<Same<Asked>>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Request {
    pub entry: Same<Asked>,
    pub open: Vec<String>,
    pub begun: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Care {
    pub model: Option<&'static Model>,
    pub plan: Option<Same<Plan>>,
    pub mileage: MileageNow,
    pub today: String,
    /// Since when the car is on the road. None if nobody told and its year alone can't say it well enough.
    pub since: Option<String>,
    /// So new that its first service goes by the day it was sold.
    pub young: bool,
    /// The most urgent first.
    pub items: Vec<CareItem>,
    /// What the display asked for and nobody has done yet, newest first.
    pub asked: Vec<Request>,
}
const DAYS_A_MONTH: f64 = 30.44;

/// Entries are the car's, newest first.
pub fn care_of(car: &CarRecord, entries: &[Entry], today: &str) -> Care {
    let model = model_of(&car.name);
    let plan = only::<Plan>(entries).into_iter().next();
    let mileage = mileage_of(entries, today);
    let year = read_name(&car.name).year;
    let young = year.as_deref().is_some_and(|y| number(y) >= number(slice(today, 0, Some(4))) - 1.);
    let since = plan.as_ref().and_then(|p| p.since.clone()).or_else(|| year.filter(|_| !young).map(|y| format!("{y}-01")));
    let works = only::<Work>(entries);
    let done_on = |id: &str| works.iter().find(|w| is_done_with(id, &w.jobs));
    let own = |id: &str| plan.as_ref()?.jobs.as_ref()?.get(id);
    let jobs_of_code = |code: &String| model.and_then(|m| m.display.codes.iter().find(|c| c.id == code)).map_or(&[][..], |c| c.jobs);
    let asked: Vec<_> = only::<Asked>(entries)
        .into_iter()
        .filter(|a| a.over.as_deref().is_none_or(str::is_empty))
        .filter_map(|entry| {
            let jobs: IndexSet<_> = entry.codes.iter().flat_map(jobs_of_code).copied().collect();
            let wanted: Vec<_> = jobs.iter().copied().filter(|id| own(id).and_then(|p| p.off) != Some(true)).collect();
            let open: Vec<_> =
                wanted.iter().filter(|id| done_on(id).is_none_or(|w| happened_on(&w.clone().into()) < entry.on)).map(|id| id.to_string()).collect();
            // What no job stands for stays open until the owner says that it is taken care of.
            (!open.is_empty() || jobs.is_empty()).then(|| Request { entry, begun: open.len() < wanted.len(), open })
        })
        .collect();
    let known = jobs_for(&looks_of(car));
    let lines: IndexMap<_, _> = model.into_iter().flat_map(|m| m.care).map(|l| (l.job, l)).collect();
    let asking = |id: &str| asked.iter().find(|a| a.open.iter().any(|j| j == id)).map(|a| a.entry.clone());
    let scheduled: Vec<_> = known
        .into_iter()
        .filter(|j| lines.contains_key(j.id) || own(j.id).is_some() || (model.is_none() && j.every.is_some()) || asking(j.id).is_some())
        .collect();

    let item_of = |job: Job, oil: Option<&Scheduled>| {
        let line = lines.get(job.id).copied();
        let wish = own(job.id);
        let manual = line.and_then(|l| l.hard.filter(|_| plan.as_ref().and_then(|p| p.use_) == Some(Use::Hard)).or(l.every));
        let set = wish.and_then(|p| p.every.as_ref());
        let every = set.cloned().or_else(|| manual.or(job.every.filter(|_| model.is_none())).map(Into::into));
        let from = if set.is_some() {
            Source::Owner
        } else if line.and_then(|l| l.page).is_some() {
            Source::Manual
        } else {
            Source::RuleOfThumb
        };
        let last = done_on(job.id).map(|w| {
            let on = happened_on(&w.clone().into());
            Last { km: w.odometer.or_else(|| km_on(&mileage, &on)), on, work: w.clone() }
        });
        let asked = asking(job.id);
        let long = every.as_ref().map_or(365., |e| length_of(e, mileage.pace));
        // Nobody remembers when they last looked under the hood, and nobody has to.
        let unknown = last.is_none() && (wish.and_then(|w| w.unknown) == Some(true) || long < OFTEN);
        let mut item = Scheduled {
            job,
            last,
            every,
            from,
            line,
            asked,
            unknown,
            state: Off,
            due: DueAt::default(),
            left: f64::INFINITY,
            with_oil: false,
            from_new: false,
        };
        if wish.and_then(|w| w.off) == Some(true) {
            return Same::new(item);
        }
        let start = item.last.as_ref().map(|l| (l.on.as_str(), l.km)).or_else(|| since.as_deref().filter(|s| !s.is_empty()).map(|s| (s, Some(0.))));
        if let (Some((on, km)), Some(e)) = (start, &item.every) {
            item.due = due_after(on, km, e);
            item.left = days_left(on, km, e, &mileage, today)
        }
        let with = oil.filter(|o| o.state != Off && set.is_none() && goes_with_oil(line, item.left, item.last.as_ref(), o, &works));
        if let Some(o) = with {
            item.with_oil = true;
            item.left = o.left;
        }
        let left = item.left;
        item.from_new = item.last.is_none() && left > -past(long);
        item.state = if item.asked.is_some() {
            item.left = left.min(0.);
            AskedNow
        } else if unknown || matches!(with.map(|o| o.state), Some(AskedNow | Due)) {
            Due
        } else if with.is_some_and(|o| o.state == NoRecord) {
            NoRecord
        } else if left == f64::INFINITY {
            if line.is_some_and(|l| l.codes.is_some()) && item.every.is_none() { WhenAsked } else { NoRecord }
        } else if item.last.is_none() && !item.from_new {
            NoRecord
        } else if left <= 0. {
            Due
        } else if left <= near(long) {
            Soon
        } else {
            Later
        };
        Same::new(item)
    };
    let oil = scheduled.iter().find(|j| j.id == "oil").map(|j| item_of(j.clone(), None));
    let mut items: Vec<_> = scheduled
        .into_iter()
        .map(|j| {
            if j.id == "oil"
                && let Some(oil) = &oil
            {
                oil.clone()
            } else {
                item_of(j, oil.as_deref())
            }
        })
        .collect();
    items.order_by(|a, b| {
        a.state
            .cmp(&b.state)
            .then(a.unknown.cmp(&b.unknown))
            .then_with(|| a.left.partial_cmp(&b.left).unwrap_or(std::cmp::Ordering::Equal))
            .then_with(|| locale_compare(a.job.name, b.job.name))
    });
    Care { model, plan, mileage, today: today.into(), since, young, items, asked }
}
/// Whether a job is best done along with the next oil change.
fn goes_with_oil(line: Option<&CareLine>, left: f64, last: Option<&Last>, oil: &Scheduled, works: &[Same<Work>]) -> bool {
    let Some(with) = line.and_then(|l| l.with_oil) else { return false };
    // What is overdue doesn't have to wait for an oil change that is months away.
    if oil.state == Later && left < oil.left - CLOSE {
        return false;
    }
    let changes = last.map_or(1, |l| works.iter().filter(|w| w.jobs.iter().any(|j| j == "oil") && happened_on(&Entry::Work((*w).clone())) > l.on).count());
    changes as f64 >= with - 1. || left <= oil.left + CLOSE
}
/// No more exact than the day it counts from.
fn due_after(on: &str, km: Option<f64>, every: &Every) -> DueAt {
    DueAt {
        on: every.months.filter(|m| *m != 0.).map(|m| slice(&add_months(on, m), 0, Some(if m % 12. != 0. { len(on).max(7) } else { len(on) } as isize)).into()),
        km: every.km.filter(|k| *k != 0.).zip(km).map(|(k, start)| start + k),
    }
}
fn days_left(on: &str, km: Option<f64>, every: &Every, mileage: &MileageNow, today: &str) -> f64 {
    let by_date = every.months.filter(|m| *m != 0.).map_or(f64::INFINITY, |m| days_between(today, &add_months(on, m)));
    let Some(k) = every.km.filter(|k| *k != 0.) else { return by_date };
    // A car that hardly moves would never get there, and nobody plans further than this anyway.
    let speed = mileage.pace.max(1.);
    // Without a mileage, the days since then have to say how far it went.
    let by_distance = match (km, mileage.now) {
        (Some(start), Some(now)) => (start + k - now) / speed,
        _ => k / speed - days_between(on, today),
    };
    by_date.min(by_distance)
}
fn length_of(e: &Every, pace: f64) -> f64 {
    e.months.filter(|m| *m != 0.).map_or(f64::INFINITY, |m| m * DAYS_A_MONTH).min(e.km.filter(|k| *k != 0.).map_or(f64::INFINITY, |k| k / pace.max(1.)))
}
/// Days. What comes around more often than this is a habit, not a service.
const OFTEN: f64 = 60.;
/// Days. Two jobs this close together are one visit.
const CLOSE: f64 = 45.;
/// How many days ahead it is worth a mention: a month, or less for what comes around often.
fn near(long: f64) -> f64 {
    30_f64.min(long * 0.15)
}
/// How late a job may be before a new car can no longer be the reason that nothing is logged.
fn past(long: f64) -> f64 {
    60_f64.min(long * 0.2)
}
/// Work that is best done in one go.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Service {
    /// Changes when it gets more urgent, so that "Not now" doesn't hold back what is due by then.
    pub id: String,
    pub state: CareState,
    /// The one it is about comes first.
    pub items: Vec<CareItem>,
    pub asked: Option<Same<Asked>>,
    /// Some of what the display asked for is already done.
    pub begun: bool,
    #[serde(with = "days_left_value")]
    pub left: f64,
}
/// What to do now or soon.
pub fn services_of(care: &Care) -> Vec<Service> {
    let mut services: Vec<_> = care
        .asked
        .iter()
        .map(|r| {
            let items = r.open.iter().filter_map(|id| care.items.iter().find(|i| i.job.id == id).cloned()).collect();
            Service { id: format!("asked/{}", r.entry.id), state: AskedNow, items, asked: Some(r.entry.clone()), begun: r.begun, left: 0. }
        })
        .collect();
    let taken: IndexSet<_> = care.asked.iter().flat_map(|r| r.open.iter().map(String::as_str)).collect();
    let along: Vec<_> = care.items.iter().filter(|i| i.with_oil && !i.unknown && !taken.contains(i.job.id)).cloned().collect();
    if let Some(with) = services.iter_mut().find(|s| s.items.iter().any(|i| i.job.id == "oil")) {
        with.items.extend_from_slice(&along)
    }
    for i in &care.items {
        if taken.contains(i.job.id) || !matches!(i.state, Due | Soon | AskedNow) || along.iter().any(|other| other.is(i)) {
            continue;
        }
        let mut items = vec![i.clone()];
        if i.job.id == "oil" {
            items.extend_from_slice(&along)
        }
        services.push(Service { id: format!("{}/{}", i.job.id, i.state.as_str()), state: i.state, items, asked: None, begun: false, left: i.left });
    }
    services
}
/// What nobody has logged although it should have been done by now.
pub fn unrecorded(care: &Care) -> Vec<CareItem> {
    care.items.iter().filter(|i| i.state == NoRecord).cloned().collect()
}
fn rounded(km: f64, units: Units) -> String {
    let distance = from_km(km, units);
    let step = if units == Units::Metric && distance >= 10000. { 1000. } else { 100. };
    format!("{} {}", grouped(round(distance / step) * step, 0), distance_unit(units))
}
/// 'Every 5,000 mi or 12 months', and 'Every year'
pub fn every_text(e: &Every, units: Units) -> String {
    let parts = [e.km.filter(|n| *n != 0.).map(|n| rounded(n, units)), e.months.filter(|n| *n != 0.).map(months_text)]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>()
        .join(" or ");
    match parts.as_str() {
        "1 month" => "Every month".into(),
        "12 months" => "Every year".into(),
        _ => format!("Every {parts}"),
    }
}
fn months_text(m: f64) -> String {
    if m % 12. == 0. && m > 12. { format!("{} years", Num(m / 12.)) } else { format!("{} {}", Num(m), if m == 1. { "month" } else { "months" }) }
}
/// Why the plan says so: 'Owner’s manual, page 6-5'.
pub fn source_text(i: &Scheduled) -> String {
    if i.from == Source::Owner {
        return "Set by you".into();
    }
    if let Some(p) = i.line.and_then(|l| l.page) {
        return if re!(r"^\d").test(p) { format!("Owner’s manual, page {p}") } else { format!("Owner’s manual, “{p}”") };
    }
    if i.every.is_some() { "A common rule, not from the manual" } else { "No fixed interval" }.into()
}
/// 'Aug 3, 2026 at 110,200 mi'
pub fn last_text(i: &Scheduled, units: Units) -> Option<String> {
    let last = i.last.as_ref()?;
    let at = last.work.odometer.map_or_else(String::new, |km| format!(" at {}", format_distance(km, units)));
    Some(format!("{}{at}", format_on(&last.on)))
}
/// Whether it counts from other work, like the next tire rotation from the day of the new tires.
pub fn is_new_since(i: &Scheduled) -> bool {
    i.last.as_ref().is_some_and(|l| !l.work.jobs.iter().any(|j| j == i.job.id))
}
/// 'Last done Aug 3, 2026 at 110,200 mi'
pub fn last_done_text(i: &Scheduled, units: Units) -> Option<String> {
    last_text(i, units).map(|s| format!("{} {s}", if is_new_since(i) { "New on" } else { "Last done" }))
}
/// The mileage that makes it due. None if the day comes first, because by then the car won't have that many miles.
pub fn due_at(i: &Scheduled, m: &MileageNow) -> Option<f64> {
    let now = m.now?;
    i.due.km.filter(|km| (*km - now) / m.pace.max(1.) <= i.left + 1.)
}
/// When it is due, short enough for a list.
pub fn due_text(i: &Scheduled, care: &Care, units: Units) -> String {
    let left = i.left;
    let today = &care.today;
    if i.state == Off {
        return "Turned off".into();
    }
    if let Some(a) = &i.asked {
        return format!("The car has asked since {}", format_on(&a.on));
    }
    if i.state == WhenAsked {
        return when_asked(i.line, care.model);
    }
    if i.unknown {
        return "Never logged".into();
    }
    if i.state == NoRecord {
        return "Not in the log yet".into();
    }
    if i.with_oil {
        return if i.state == Due { "With the oil change" } else { "With the next oil change" }.into();
    }
    let km = due_at(i, &care.mileage);
    if i.state == Due {
        if left > -7. {
            return "Due now".into();
        }
        return format!(
            "Due since {}",
            km.map_or_else(|| format_on(slice(&i.due.on.clone().unwrap_or_else(|| add_days(today, left)), 0, Some(7))), |k| format_about(k, units))
        );
    }
    if i.state == Soon {
        let far = km.map_or_else(String::new, |k| format!(", about {} to go", format_about(k - care.mileage.now.unwrap_or_default(), units)));
        return format!("Due {}{far}", in_days(left));
    }
    // Years ahead, a month would only pretend to know.
    if left > 1100. {
        return km.map_or_else(|| format_on(slice(&add_days(today, left), 0, Some(4))), |k| format!("At about {}", format_about(k, units)));
    }
    let far = if let Some(k) = km {
        format!(", at about {}", format_about(k, units))
    } else if i.line.is_some_and(|l| l.codes.is_some()) {
        ", or when the car asks".into()
    } else {
        String::new()
    };
    format!("{}{far}", format_on(slice(&add_days(today, left), 0, Some(7))))
}
fn in_days(days: f64) -> String {
    if days < 1.5 {
        "tomorrow".into()
    } else if days < 12. {
        format!("in {} days", Num(round(days)))
    } else if days < 45. {
        format!("in {} weeks", Num(round(days / 7.)))
    } else {
        format!("in {} months", Num(round(days / DAYS_A_MONTH)))
    }
}
fn when_asked(line: Option<&CareLine>, model: Option<&Model>) -> String {
    let names: Vec<_> =
        model.into_iter().flat_map(|m| m.display.codes).filter(|c| line.and_then(|l| l.codes).is_some_and(|ids| ids.contains(&c.id))).map(|c| c.name).collect();
    if names.is_empty() { "When the car asks".into() } else { format!("When the car shows {}", names.join(" or ")) }
}
pub type Wish = JobPlan;
/// The owner's word on every job, with something else on this one. None takes it back.
pub fn wishes_with(plan: Option<&Plan>, job: &str, changes: Option<&Wish>) -> IndexMap<String, Wish> {
    let mut others = plan.and_then(|p| p.jobs.clone()).unwrap_or_default();
    let mut wish = others.shift_remove(job).unwrap_or_default();
    if let Some(c) = changes {
        wish.off = c.off.or(wish.off).filter(|v| *v);
        wish.unknown = c.unknown.or(wish.unknown).filter(|v| *v);
        if c.every.is_some() {
            wish.every.clone_from(&c.every)
        }
        wish.extra.extend(c.extra.clone());
        wish.extra.retain(|_, v| v != false && v.get("$undef").is_none());
        if wish != Wish::default() {
            others.insert(job.to_string(), wish);
        }
    }
    others
}
/// The jobs of a car's model that nothing plans, for logging them anyway.
pub fn other_jobs(car: &CarRecord, care: &Care) -> Vec<Job> {
    jobs_for(&looks_of(car)).into_iter().filter(|j| !care.items.iter().any(|i| i.job.id == j.id)).collect()
}
/// In words for a title: 'an oil change'. Ids of jobs a newer version added are left out.
pub fn names_of(jobs: &[String]) -> Vec<&'static str> {
    jobs.iter().filter_map(|id| job_of(id).map(|j| j.name)).collect()
}
#[derive(Deserialize)]
struct Car {
    name: String,
    looks: Option<crate::records::Drawn>,
}
impl From<Car> for CarRecord {
    fn from(c: Car) -> Self {
        Self { name: c.name, looks: c.looks, ..Default::default() }
    }
}
bridge! {
"careOf"=>|g|say(care_of(&g.get::<Car>(0)?.into(),&g.get::<Vec<_>>(1)?,&g.get::<String>(2)?)),
"servicesOf"=>|g|say(services_of(&g.get(0)?)),
"unrecorded"=>|g|say(unrecorded(&g.get(0)?)),
"everyText"=>|g|say(every_text(&g.get(0)?,g.get(1)?)),
"sourceText"=>|g|say(source_text(&g.get(0)?)),
"lastText"=>|g|say(last_text(&g.get(0)?,g.get(1)?)),
"isNewSince"=>|g|say(is_new_since(&g.get(0)?)),
"lastDoneText"=>|g|say(last_done_text(&g.get(0)?,g.get(1)?)),
"dueAt"=>|g|say(due_at(&g.get(0)?,&g.get(1)?)),
"dueText"=>|g|say(due_text(&g.get(0)?,&g.get(1)?,g.get(2)?)),
"wishesWith"=>|g|{
    let (mut plan,job)=(g.get::<Option<Plan>>(0)?,g.get::<String>(1)?);
    let mut changes=g.get::<Option<Map<String,Value>>>(2)?;
    // A field without a value is taken out.
    let mut gone=vec![];
    if let Some(changes)=&mut changes {
        changes.retain(|name,value|{
            let stays= !value.is_null()&&value.get("$undef").is_none();
            if !stays { gone.push(name.clone()) }
            stays
        });
    }
    let known=plan.as_mut().and_then(|plan|plan.jobs.as_mut()).and_then(|jobs|jobs.get_mut(&job));
    if let Some(known)=known && !gone.is_empty() {
        let mut fields=serde_json::to_value(&*known).map_err(|error|error.to_string())?;
        if let Some(fields)=fields.as_object_mut() { fields.retain(|name,_|!gone.contains(name)) }
        *known=Wish::deserialize(&fields).map_err(|error|error.to_string())?;
    }
    let changes=changes.map(|changes|Wish::deserialize(&Value::Object(changes))).transpose().map_err(|error|error.to_string())?;
    say(wishes_with(plan.as_ref(),&job,changes.as_ref()))
},
"otherJobs"=>|g|say(other_jobs(&g.get::<Car>(0)?.into(),&g.get(1)?)),
"namesOf"=>|g|say(names_of(&g.get::<Vec<_>>(0)?)),
}
