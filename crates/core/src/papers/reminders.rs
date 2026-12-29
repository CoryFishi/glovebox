//! What a shop wants to do next, as reminders that still make sense when the receipt is an old one: they have the name of
//! the job, and 'in 4 months' counts from the day of the visit.
use super::{
    paper::Visit,
    table_days::{Day, day_in},
};
use crate::{
    care::CareState,
    days::{add_days, add_months, day_of, days_between, format_on, last_day_of},
    format::{Units, to_km},
    jobs::{is_done_with, job_of},
    js::{
        Date, Num, Re,
        num::{number, round},
        text::{byte_at, len, slice},
    },
    mileage::km_on,
    now::CarNow,
    records::{Due, Piece, Todo, Work, came_in, changed, filled_in, only},
    same::Same,
    words::{cut, ended, first_line},
};
use serde::Serialize;
use std::sync::LazyLock;

/// One for the list. Last is what an older paper had said about the same thing. The newest word counts.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Serialize)]
pub struct Advised {
    #[serde(serialize_with = "filled")]
    pub todo: Todo,
    pub last: Option<Same<Todo>>,
}
fn filled<S: serde::Serializer>(todo: &Todo, s: S) -> Result<S::Ok, S::Error> {
    filled_in(&todo.clone().into()).serialize(s)
}
pub const MOST_REMINDERS: usize = 5;
/// Days after which advice is history. The log would show a job that has been done since, so that can wait longer.
const OLD: (f64, f64) = (3. * 365., 365.);
/// Days after which nobody has to be told any more, like that a sticker has run out.
const OVER: f64 = 30.;
/// Kilometers after the visit within which something still belongs to its work, like tightening the lug nuts once more.
const SOON: f64 = 805.;
/// Read well enough that no letter of it should be wrong.
pub fn is_clear(from: &[Piece], least: Option<f64>) -> bool {
    from.iter().all(|p| p.sure.unwrap_or(1.) >= least.unwrap_or(0.8))
}
/// What the shop wants to do next, as long as that is news. Settled are reminders that this work has just taken care of.
pub fn advised_by(visit: &Visit, work: &Work, now: &CarNow, settled: &[Same<Todo>]) -> Vec<Advised> {
    let on = &work.on;
    let care = &now.care;
    let today = &care.today;
    let start = reading_of(visit, on, work.odometer.or_else(|| km_on(&care.mileage, on)));
    let age = days_between(on, today);
    let works: Vec<_> = only::<Work>(&now.entries).into_iter().filter(|w| last_day_of(&w.on) >= *on).collect();
    let todos: Vec<_> =
        only::<Todo>(&now.entries).into_iter().filter(|t| t.buy.is_none()).map(|t| settled.iter().find(|s| s.id == t.id).cloned().unwrap_or(t)).collect();
    let jobs: Vec<_> = visit.jobs.iter().map(|j| j.value.clone()).collect();
    let is_done = |job: &str| is_done_with(job, &jobs) || works.iter().any(|w| is_done_with(job, &w.jobs));
    let is_planned =
        |job: &str| care.items.iter().any(|i| i.job.id == job && matches!(i.state, CareState::AskedNow | CareState::Due | CareState::Soon | CareState::Off));
    // It tells when the next service is due, and the care plan does that better.
    let next = re!(r"\bnext\b.*\b(service|due|visit|oil|change|appointment)\b|\b(due|return)\b.*\d", "i");
    let is_for_plan = |text: &str, job: Option<&str>| next.test(text) && job.is_none_or(|id| care.items.iter().any(|i| i.job.id == id && i.every.is_some()));
    let mut advised: Vec<Advised> = vec![];
    for a in &visit.advice {
        // It is read out loud every time the car is opened, so it can't have misread words in it.
        if !is_clear(&a.from, None) {
            continue;
        }
        let job = a.job.as_deref();
        let words = re!(r"^(?:recommend(?:ed|ation)?|advised?|declined|not done(?: today)?)\b[^:.]{0,30}:\s*", "i").replace(&a.text, "");
        let words = re!(r"\.$").replace(&words, "");
        let (due, rest, is_soon) = due_in(&words, &start);
        let name = job.and_then(job_of).map(|j| j.name);
        let known: Vec<_> = todos.iter().filter(|t| t.job == a.job).cloned().collect();
        // These are good until a day that only the paper tells.
        let one = if let (Some(job @ ("registration" | "inspection" | "insurance")), Some(name)) = (job, name) {
            let Some(until) = due.and_then(|d| d.on) else { continue };
            if days_between(&last_day_of(&until), today) > OVER
                || known.iter().any(|t| t.due.as_ref().and_then(|d| d.on.as_ref()).is_some_and(|day| day >= &until))
            {
                continue;
            }
            if works.iter().any(|w| w.on > *on && w.jobs.iter().any(|id| id == job) && last_day_of(&until) <= add_days(&w.on, 60.)) {
                continue;
            }
            Advised {
                todo: Todo { text: name.into(), job: a.job.clone(), due: Some(Due { on: Some(until), ..Default::default() }), ..Default::default() },
                last: known.into_iter().find(|t| is_from_paper(t)),
            }
        } else {
            if age > if job.is_some() { OLD.0 } else { OLD.1 }
                || (is_soon && age > OVER)
                || is_for_plan(&a.text, job)
                || job.is_some_and(|j| is_planned(j) || is_done(j))
            {
                continue;
            }
            // 'about 40% left': nobody has to do anything yet.
            let fine = due.is_none()
                && re!(r"\d ?(?:%|percent|mm|\/32)[^.]{0,20}\b(?:left|remaining)\b|(?<!\b(?:not|no|n’t|n't) )\b(?:fine|good|ok|okay|healthy)\b", "i")
                    .test(&words);
            let title = name.filter(|_| !fine).map_or_else(|| first_line(Some(if fine { &words } else { &rest })), String::from);
            let same: Vec<_> = known.into_iter().filter(|t| job.is_some() || first_line(Some(&t.text)) == title).collect();
            let last = same.iter().find(|t| t.done.is_none()).cloned();
            if same.iter().any(|t| t.done.as_ref().is_some_and(|d| d >= on)) || last.as_ref().is_some_and(|t| !is_from_paper(t) || listed_on(t, now) >= *on) {
                continue;
            }
            let said = if title == words {
                format!("The shop said so on {}.", format_on(on))
            } else {
                format!("The shop said on {}: {}", format_on(on), ended(&words))
            };
            let due = due.or_else(|| if fine { None } else { last.as_ref()?.due.clone() });
            Advised {
                todo: Todo { text: cut(Some(&format!("{title}\n{said}")), 500).unwrap_or_default(), job: a.job.clone(), due, ..Default::default() },
                last,
            }
        };
        if !advised.iter().any(|other| if job.is_some() { other.todo.job == a.job } else { other.todo.text == one.todo.text }) {
            advised.push(one)
        }
        if advised.len() == MOST_REMINDERS {
            break;
        }
    }
    advised
}
/// It came with a paper, and its owner hasn't changed it since.
pub fn is_from_paper(todo: &Todo) -> bool {
    todo.done.as_deref().is_none_or(str::is_empty)
        && todo.papers.as_ref().is_some_and(|p| !p.is_empty())
        && todo.auto.as_ref().is_some_and(|a| a.touched != Some(true))
}
/// Reminders that this work takes care of. An old receipt says nothing about what was put on the list since.
pub fn settled_by(work: &Work, jobs: &[String], now: &CarNow) -> Vec<Same<Todo>> {
    only::<Todo>(&now.entries)
        .into_iter()
        .filter(|t| {
            t.done.is_none()
                && t.buy.is_none()
                && t.job.as_ref().is_some_and(|j| is_done_with(j, jobs))
                && listed_on(t, now) <= work.on
                && !is_for_later(t, work)
        })
        // With the moment of the work, so that it can be opened again if that goes.
        .map(|t| changed(&*t, |t| t.done = Some(work.on.clone()), Date::parse(&work.at)).into())
        .collect()
}
/// Since when it is on the list. What came from a paper is as old as the paper.
fn listed_on(t: &Todo, now: &CarNow) -> String {
    let day = came_in(&t.id).map_or_else(|| "NaN-NaN-NaN".into(), day_of);
    only::<Work>(&now.entries)
        .iter()
        .filter(|w| w.papers.iter().flatten().any(|p| t.papers.as_ref().is_some_and(|all| all.contains(p))))
        .map(|w| w.on.clone())
        .fold(day, std::cmp::min)
}
/// The next oil change stays on the list when this one is done.
fn is_for_later(t: &Todo, w: &Work) -> bool {
    t.due.as_ref().is_some_and(|d| {
        d.on.as_ref().is_some_and(|on| last_day_of(on) > add_days(&w.on, 60.)) || d.odometer.zip(w.odometer).is_some_and(|(a, b)| a > b + 3000.)
    })
}
/// The visit that it counts from, and how this paper writes a day and a distance.
struct Start<'a> {
    on: &'a str,
    km: Option<f64>,
    day_first: bool,
    units: Option<Units>,
}
fn reading_of<'a>(visit: &Visit, on: &'a str, km: Option<f64>) -> Start<'a> {
    let text = |from: &[Piece]| from.iter().map(|p| p.text.as_str()).collect::<Vec<_>>().join(" ");
    let day_first = visit
        .on
        .as_ref()
        .is_some_and(|d| day_in(&text(&d.from)).and_then(|f| f.day.pair).is_some_and(|[a, b]| a != b && number(slice(&d.value, 5, Some(7))) == b));
    let units = visit.odometer.as_ref().and_then(|o| {
        let raw = text(&o.from);
        let digits = re!(r"(\d)[,. ](?=\d{3}\b)", "g").replace(&raw, "$1");
        re!(r"\d{3}").test(&digits).then(|| if digits.contains(&Num(round(o.value)).to_string()) { Units::Metric } else { Units::Us })
    });
    Start { on, km, day_first, units }
}
const AMOUNT: &str = r"(\d{1,3}(?:,\d{3})+|\d+)( ?k\b)?";
/// '5,000 miles', '3-5k miles', '105K', '2,000 mi left'
static DISTANCE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        format!(
            r"(?<![\w.,/$#-]){AMOUNT}(?: ?(?:-|–|to) ?{AMOUNT})?(?: (more|additional|extra))?(?: ?(mi(?:les?)?|kms?|kilometers?)\b)?(?: (more|left|remaining|to go)\b)?"
        ),
        "gi",
    )
});
/// When it is due, and the words without that.
fn due_in(text: &str, start: &Start) -> (Option<Due>, String, bool) {
    let mut due = Due::default();
    let mut places = vec![];
    // The word in front of a number, or in front of the other one that it stands with: 'in 3 months or 3,000 miles'.
    let lead = re!(
        r"\b(every|per|within|in|after|for|another|next|at|by|before|until|due)\b(?:\W|\b(?:the|about|around|approx(?:imately)?|another|next|at least|only|up to|roughly|or|and|an?|\d+k?|miles?|mi|km|months?|years?|weeks?|days?)\b)*$",
        "i"
    );
    // It counts from the visit, and not from when the car was new.
    let from_then = re!(r"^(?:within|in|after|for|another|next)$", "i");
    // '30,000 mile service' is a name.
    let named = re!(r"^[- ]?(?:service|interval|maintenance|check|inspection|warranty|tune)", "i");
    let mut soon = false;
    if let Some(start_km) = start.km {
        for m in DISTANCE.all(text) {
            let before = lead.exec(&text[..m.start()]);
            let by = before.as_ref().map_or("", |l| l.or(1));
            if named.test(&text[m.end()..]) || re!(r"^(?:every|per)$", "i").test(by) {
                continue;
            }
            let relative = m.get(5).is_some() || m.get(7).is_some() || from_then.test(by);
            // '3 mm' and '2027' are no distances.
            if m.get(6).is_none() && (relative || !(m.get(2).is_some() || m.or(1).contains(','))) {
                continue;
            }
            let count = number(&m.or(1).replace(',', "")) * if m.get(2).is_some() || m.get(4).is_some() { 1000. } else { 1. };
            let unit = m.get(6).map(|u| if re!(r"^k", "i").test(u) { Units::Metric } else { Units::Us }).or(start.units);
            let Some(km) = [Units::Metric, Units::Us]
                .into_iter()
                .filter(|u| unit.is_none_or(|v| v == *u))
                .map(|u| to_km(count, u))
                .find(|k| relative || (*k > start_km && *k < start_km + 160000.))
            else {
                continue;
            };
            due.odometer = Some(round(if relative { start_km + km } else { km } * 10.) / 10.);
            soon = relative && km <= SOON;
            places.push((len(&text[..before.map_or(m.start(), |l| l.start())]), len(&text[..m.end()])));
            break;
        }
    }
    // '4 months', 'a year', '3 to 4 weeks'
    let span = re!(
        r"(?<![\w.,/$#-])(\d{1,2}|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: ?(?:-|–|to|or) ?\d{1,2})?(?: (more|additional))? ?(day|week|wk|month|mo|year|yr)s?\b",
        "gi"
    );
    for m in span.all(text) {
        let before = lead.exec(&text[..m.start()]);
        if named.test(&text[m.end()..]) || !(m.get(2).is_some() || from_then.test(before.as_ref().map_or("", |l| l.or(1)))) {
            continue;
        }
        let amount = m.or(1).to_lowercase();
        let count = if re!(r"^an?$", "i").test(&amount) {
            1.
        } else {
            ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"]
                .iter()
                .position(|n| *n == amount)
                .map_or_else(|| number(&amount), |i| (i + 1) as f64)
        };
        let unit = m.or(3);
        due.on = Some(if re!(r"^[ym]", "i").test(unit) {
            add_months(start.on, count * if re!(r"^y", "i").test(unit) { 12. } else { 1. })
        } else {
            add_days(start.on, count * if re!(r"^w", "i").test(unit) { 7. } else { 1. })
        });
        places.push((len(&text[..before.map_or(m.start(), |l| l.start())]), len(&text[..m.end()])));
        break;
    }
    let mut at = 0;
    while due.on.is_none() {
        let Some(found) = day_in(&text[byte_at(text, at)..]) else { break };
        let from = at + found.from;
        at += found.to;
        let Some(day) = written(found.day, start.day_first).filter(|day| day > &add_days(start.on, 7.)) else { continue };
        due.on = Some(day);
        let lead = re!(r"\b(?:by|on|before|until|due|expires?)\b\W*$", "i").exec(&text[..byte_at(text, from)]);
        places.push((lead.map_or(from, |l| len(&text[..l.start()])), at));
    }
    if places.is_empty() {
        return (None, text.into(), soon);
    }
    let rest: String = text.chars().enumerate().filter_map(|(i, c)| (!places.iter().any(|(from, to)| i >= *from && i < *to)).then_some(c)).collect();
    let rest = re!(r"\s+", "g").replace(&rest, " ");
    let rest = re!(r"(?:[\s,;]*\b(?:or|and|good|fine)\b)?[\s,;:.–-]*$", "i").replace(&rest, "");
    (Some(due), if re!(r"\p{L}{2,}\W+\p{L}{2,}", "u").test(&rest) { rest.into_owned() } else { text.into() }, soon)
}
fn written(day: Day, day_first: bool) -> Option<String> {
    let (m, d) = match day.pair {
        None => (day.month?, day.date),
        Some([a, b]) if a > 12. || (day_first && b <= 12.) => (b, Some(a)),
        Some([a, b]) => (a, Some(b)),
    };
    let year = day.year?;
    if year == 0. || m == 0. {
        return None;
    }
    Some([Some(year), Some(m), d].into_iter().flatten().map(|n| format!("{:0>2}", Num(n).to_string())).collect::<Vec<_>>().join("-"))
}
bridge! {
"MOST_REMINDERS"=>|g|say(MOST_REMINDERS),
"isClear"=>|g|say(is_clear(&g.get::<Vec<_>>(0)?,g.get(1)?)),
"advisedBy"=>|g|say(advised_by(&g.get(0)?,&g.get(1)?,&g.get(2)?,&g.get::<Vec<_>>(3)?)),
"isFromPaper"=>|g|say(is_from_paper(&g.get(0)?)),
"settledBy"=>|g|say(settled_by(&g.get(0)?,&g.get::<Vec<_>>(1)?,&g.get(2)?)),
}
