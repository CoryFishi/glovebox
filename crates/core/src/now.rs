use crate::{
    care::Care,
    looks::Looks,
    places::Problem,
    records::{CarRecord, CheckUp, Entry, Paper},
    same::Same,
    suggestions::Suggestion,
};
use serde::{Deserialize, Serialize};
/// How a car is today. The page, the picture, the report and the connector all take it from here.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CarNow {
    pub car: Same<CarRecord>,
    pub looks: Looks,
    /// Everything about it, newest first.
    pub entries: Vec<Entry>,
    /// Newest first.
    pub check_ups: Vec<Same<CheckUp>>,
    /// Receipts, invoices and other files about it, the last one that came in first.
    pub papers: Vec<Same<Paper>>,
    /// Those of them that nobody has made an entry from yet, or not from all of it, although the owner didn't say to just keep them.
    pub waiting: Vec<Same<Paper>>,
    /// Whether it makes sense to offer a check-up.
    pub takes_adapter: bool,
    /// What the newest check-up found, the most serious first.
    pub problems: Vec<Problem>,
    pub care: Care,
    /// What to do next, the most important first.
    pub suggestions: Vec<Suggestion>,
    /// What the owner put off.
    pub later: Vec<Suggestion>,
    pub verdict: Verdict,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Verdict {
    /// A few words.
    pub text: String,
    /// Something may be wrong.
    pub look: bool,
}
use crate::{
    care::{CareState, care_of, unrecorded},
    compare::headline_of,
    days::{day_of, day_of_text},
    format::Units,
    js::Date,
    looks::looks_of,
    name::takes_adapter,
    places::problems_of,
    records::{GloveboxRecord, Plan, entries_of, only, papers_in, papers_of},
    suggestions::{About, Known, put_off, suggestions_of},
};
use std::collections::HashSet;
/// Why a check-up isn't offered.
pub fn why_no_check_up(looks: &Looks) -> &'static str {
    if looks.electric == Some(true) {
        "A check-up asks the computer of the engine. An electric car has no engine, so it may not answer."
    } else {
        "A check-up needs the socket that came with the model year 1996. Few cars before that have it."
    }
}
pub fn car_now(car: &Same<CarRecord>, records: &[GloveboxRecord], units: Units, today: Option<&str>) -> Result<CarNow, String> {
    let looks = looks_of(car);
    let entries = entries_of(records, &car.id);
    let check_ups = only::<CheckUp>(&entries);
    let papers = papers_of(records, &car.id);
    let Found { mut problems, verdict: found } = verdict_of(&looks, &check_ups, units);
    let today = today.map_or_else(|| day_of(Date::now()), String::from);
    let care = care_of(car, &entries, &today);
    if let Some(check) = check_ups.first() {
        for problem in &mut problems {
            without_checked(problem, check, care.plan.as_deref());
        }
    }
    let takes_adapter = !check_ups.is_empty() || (looks.electric != Some(true) && takes_adapter(&car.name));
    let known = Known { looks, entries, check_ups, problems, care, units, takes_adapter };
    let split = put_off(suggestions_of(&known)?, &known.care);
    let Known { looks, entries, check_ups, problems, care, .. } = known;
    let waiting = waiting_of(&papers, &entries);
    let verdict = sum_up(&split.now, found, &care, &entries);
    Ok(CarNow {
        car: car.clone(),
        looks,
        entries,
        check_ups,
        papers,
        waiting,
        takes_adapter,
        problems,
        care,
        suggestions: split.now,
        later: split.later,
        verdict,
    })
}
fn waiting_of(papers: &[Same<Paper>], entries: &[Entry]) -> Vec<Same<Paper>> {
    let filed: HashSet<_> = entries.iter().flat_map(papers_in).collect();
    let waiting: Vec<_> =
        papers.iter().filter(|p| p.kept != Some(true) && (p.open.as_ref().is_some_and(|v| !v.is_empty()) || !filed.contains(&p.id))).collect();
    // The first page speaks for the others.
    let ids: HashSet<_> = waiting.iter().map(|p| &p.id).collect();
    waiting.into_iter().filter(|p| p.with.as_ref().is_none_or(|id| !ids.contains(id))).cloned().collect()
}
/// How many receipts on papers that wait still need an answer. A paper that is about a single one doesn't say.
pub fn asks_on(waiting: &[Same<Paper>]) -> usize {
    waiting.iter().map(|p| p.open.as_ref().map_or(1, |v| v.len().max(1))).sum()
}
/// A fault that was gone and comes back can have another cause, so what was checked before that doesn't count.
fn without_checked(p: &mut Problem, c: &CheckUp, plan: Option<&Plan>) {
    let Some(checked) = plan.and_then(|p| p.checked.as_ref()).and_then(|all| all.get(&p.id)) else { return };
    let since = p.codes.iter().map(|v| &v.since).min().unwrap_or(&c.at);
    if checked.on < day_of_text(since) {
        return;
    }
    p.suspects.retain(|s| !checked.fine.contains(&s.text));
    p.ruled_out.clone_from(&checked.fine);
}
fn neutral(text: impl Into<String>) -> Verdict {
    Verdict { text: text.into(), look: false }
}
fn sum_up(suggestions: &[Suggestion], found: Verdict, care: &Care, entries: &[Entry]) -> Verdict {
    let wrong = suggestions.iter().filter(|s| s.look).count();
    if wrong > 0 {
        return need_look(wrong);
    }
    if found.look {
        return found;
    }
    let due: Vec<_> = suggestions
        .iter()
        .filter_map(|s| match &s.about {
            About::Service { service } if service.state != CareState::Soon && service.items.first().is_none_or(|i| !i.unknown) => Some(service),
            _ => None,
        })
        .collect();
    if let Some(first) = due.first() {
        if first.asked.is_some() {
            return neutral("The car asks for service");
        }
        if due.len() == 1
            && let Some(i) = first.items.first()
        {
            return neutral(format!("{} due", i.job.short));
        }
        return neutral(format!("{} jobs due", due.len()));
    }
    if entries.iter().any(|e| matches!(e, Entry::CheckUp(_))) {
        return found;
    }
    if entries.iter().all(|e| matches!(e, Entry::Plan(_))) {
        return neutral("Nothing logged yet");
    }
    let undated: usize = suggestions
        .iter()
        .map(|s| match &s.about {
            About::CatchUp { jobs } => jobs.len(),
            About::Service { service } if service.items.first().is_some_and(|i| i.unknown) => 1,
            _ => 0,
        })
        .sum();
    if undated > 0 {
        return neutral(if undated == 1 { "One job to catch up on".into() } else { format!("{undated} jobs to catch up on") });
    }
    // As long as the log has gaps, nobody knows that nothing is due.
    if !unrecorded(care).is_empty() { found } else { neutral("Nothing due right now") }
}
#[derive(Serialize)]
pub struct Found {
    #[serde(flatten)]
    pub verdict: Verdict,
    pub problems: Vec<Problem>,
}
/// The verdict of the first of these check-ups alone, whatever else is in the log.
pub fn verdict_of(looks: &Looks, check_ups: &[Same<CheckUp>], units: Units) -> Found {
    let Some((check, earlier)) = check_ups.split_first() else { return Found { verdict: neutral("No check-up yet"), problems: vec![] } };
    let problems = problems_of(check, earlier, units, looks);
    if !problems.is_empty() {
        return Found { verdict: need_look(problems.len()), problems };
    }
    // The car may have kept quiet about its codes, and that must not pass for good news.
    let h = headline_of(check, earlier, units);
    Found { verdict: Verdict { text: if h.look { h.text } else { "Nothing stands out".into() }, look: h.look }, problems }
}
fn need_look(count: usize) -> Verdict {
    Verdict { text: format!("{count} {} a look", if count == 1 { "thing needs" } else { "things need" }), look: true }
}
bridge! {
"carNow"=>|g|say(car_now(&g.get(0)?,&g.get::<Vec<_>>(1)?,g.get(2)?,g.get::<Option<String>>(3)?.as_deref())?),
"whyNoCheckUp"=>|g|say(why_no_check_up(&g.get(0)?)),
"asksOn"=>|g|say(asks_on(&g.get::<Vec<_>>(0)?)),
"verdictOf"=>|g|say(verdict_of(&g.get(0)?,&g.get::<Vec<_>>(1)?,g.get(2)?)),
}
