//! Files everything that a paper is about, and says what came of it.
use super::{
    filing::{Answers, Question, ResultOfVisit, bought_on, file_visit, filled_up},
    listed::{file_listed, says_more},
    matters::{Matter, MatterOnPaper, matters_in, meant_for, names_its_car},
    pages::is_alike,
    paper::{About, Said, VisitKind, Written},
    reminders::settled_by,
    stack::{read_in, stack_of},
};
use crate::{
    days::day_of_text,
    fixes::noticed_after,
    jobs::{is_done_with, job_of},
    js::{Date, text::locale_compare},
    now::{CarNow, car_now},
    records::{Auto, Entry, Extra, GloveboxRecord, Kind, Money, Paper, Todo, Work, came_in, changed, changed_entry, happened_on, merge, only, papers_in},
    same::Same,
    words::first_line,
};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use serde_with::skip_serializing_none;
use std::collections::{HashMap, HashSet};

type Papers = [Same<Paper>];
/// Papers are ids.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "is", rename_all = "lowercase")]
pub enum Outcome {
    /// Known: the log had it before, so the paper only went to it. Reminders: what the shop's advice was worth.
    Filed {
        papers: Vec<String>,
        entry: Entry,
        known: bool,
        reminders: Vec<Same<Todo>>,
        matter: Matter,
    },
    Asks {
        papers: Vec<String>,
        question: Question,
        matter: Matter,
    },
    /// Nobody has to do anything about it, such as an old estimate. Again: its owner has said so about another photo of it, or has deleted what is on it.
    Kept {
        papers: Vec<String>,
        matter: Matter,
        #[serde(skip_serializing_if = "Option::is_none")]
        again: Option<bool>,
    },
    /// Again: the log had the same file before, and lines of it aren't there any more.
    List {
        papers: Vec<String>,
        added: i64,
        known: usize,
        left: Vec<Written>,
        #[serde(skip_serializing_if = "Option::is_none")]
        again: Option<bool>,
    },
}
use Outcome::{Asks, Filed, Kept, List};
impl Outcome {
    pub fn papers(&self) -> &[String] {
        match self {
            Filed { papers, .. } | Asks { papers, .. } | Kept { papers, .. } | List { papers, .. } => papers,
        }
    }
    pub fn matter(&self) -> Option<&Matter> {
        match self {
            Filed { matter, .. } | Asks { matter, .. } | Kept { matter, .. } => Some(matter),
            List { .. } => None,
        }
    }
}
#[derive(Default, Clone, Debug, Serialize, Deserialize)]
pub struct Filing {
    /// All entries that have to be saved, new and changed ones.
    pub entries: Vec<Entry>,
    /// The papers as they have to be saved.
    pub papers: Vec<Same<Paper>>,
    /// The same papers with everything on them still waiting, for whoever takes it back.
    pub unfiled: Vec<Same<Paper>>,
    pub outcomes: Vec<Outcome>,
}
/// What is known about something that would ask otherwise.
pub type Told = [(Matter, Answers)];
type Answer<T> = Result<T, String>;

/// For one car. Papers has the record of each file that the matters are about, in the same order. is_all is false if
/// there is more in the files than these matters.
pub fn file_paper(matters: &[Matter], papers: &Papers, now: &CarNow, about: &About, at: Date, is_all: bool, told: &Told) -> Answer<Filing> {
    let mut made = IndexMap::new();
    let mut state = None;
    let mut file = |matter: &Matter| -> Answer<Outcome> {
        let its = behind(matter, papers);
        let log = state.as_ref().unwrap_or(now);
        let alone = file_matter(matter, &its, log, at, &Answers::default())?;
        let (entries, outcome) = if matches!(alone.1, Asks { .. })
            && let Some((_, answers)) = told.iter().find(|(one, _)| one == matter)
        {
            with_answers(matter, &its, log, at, answers)?
        } else {
            alone
        };
        for entry in &entries {
            made.insert(entry.id().to_owned(), entry.clone());
        }
        // The next one may be about the same visit, or name what this one has settled.
        state = Some(now_with(log, entries.into_iter().map(GloveboxRecord::Entry).collect(), about)?);
        Ok(outcome)
    };
    let mut ordered = matters.to_vec();
    ordered.sort_by(|a, b| locale_compare(day_in(a), day_in(b)));
    let mut outcomes = ordered.iter().map(&mut file).collect::<Answer<Vec<_>>>()?;
    // An estimate is older than its work, so only now it can find it.
    for outcome in &mut outcomes {
        if let Asks { matter, .. } | Kept { matter, .. } = outcome {
            *outcome = file(matter)?;
        }
    }
    let with_marks = |those: &[Outcome]| papers.iter().map(|p| newer(p, marked(p, papers, those, is_all), now, at)).collect();
    let asked = outcomes
        .iter()
        .map(|outcome| match outcome.matter() {
            Some(matter) => Asks { matter: matter.clone(), papers: outcome.papers().to_vec(), question: Question::What },
            None => outcome.clone(),
        })
        .collect::<Vec<_>>();
    Ok(Filing { entries: made.into_values().collect(), papers: with_marks(&outcomes), unfiled: with_marks(&asked), outcomes })
}
/// Files a paper that came in alone. What another one has said about the same visit before, and its owner didn't want, stays away.
pub fn file_next(matters: &[Matter], papers: &Papers, now: &CarNow, about: &About, at: Date, is_all: bool, told: &Told) -> Answer<Filing> {
    let filing = file_paper(matters, papers, now, about, at, is_all, told)?;
    let before = others_behind(&filing.entries, papers, now, about, at)?;
    let (news, _) = only_news(&filing, &before, &[], now, false)?;
    Ok(or_kept(news, &filing, now, at))
}

#[derive(Serialize)]
pub struct Anew {
    pub filing: Filing,
    pub old: Vec<Entry>,
}
/// With another photo or the PDF of the same invoice, everything it is about is made out anew, because now it may be
/// clearer. Old is what was made from it before and has to go. An entry never turns back into a question, and what its
/// owner has said or done stays. Replaced are the papers that the log had about it, if these aren't the same.
pub fn file_anew(matters: &[Matter], papers: &Papers, now: &CarNow, about: &About, is_all: bool, replaced: Option<&Papers>) -> Answer<Anew> {
    let own = entries_with(papers, now);
    let old = made_from(papers, &own);
    let list = matters.iter().all(|m| m.visit().is_none());
    // Nothing may get the id of something that goes at the same time. A list counts its moments backwards.
    let at = if list { old.iter().filter_map(|e| came_in(e.id())).fold(Date::now(), |a, b| a.min(Date(b.0 - 1000))) } else { later_than(&own) };
    let reopened = reopened_by(&old, &now.entries);
    let log = now_with(&now_without(now, &old, about)?, reopened.iter().cloned().map(GloveboxRecord::Entry).collect(), about)?;
    let mut filing = file_paper(matters, papers, &log, about, at, is_all, &[])?;
    if papers.iter().any(|p| p.kept == Some(true)) {
        still_kept(&mut filing)
    }
    let had = replaced
        .filter(|_| !own.is_empty())
        .map_or_else(|| papers.iter().filter(|p| own.iter().any(|e| papers_in(e).contains(&p.id))).cloned().collect(), Papers::to_vec);
    let mut before = vec![before_in(&had, &own, now, about, at)?];
    before.extend(others_behind(&filing.entries, papers, now, about, at)?);
    // The photo before the last one had it, and the last one hadn't.
    let rest = old
        .iter()
        .filter(|e| is_main(e) && !before.iter().any(|b| b.entries.iter().any(|(_, there)| there.as_ref() == Some(*e))))
        .map(|e| (e.clone(), Some(e.clone())))
        .collect::<Vec<_>>();
    if !rest.is_empty() {
        before.push(Before { entries: rest, ..Default::default() })
    }
    let (mut news, anew) = only_news(&filing, &before, &old, now, false)?;
    let main = own.iter().filter(|e| is_main(e)).collect::<Vec<_>>();
    let found = |e: &&Entry| anew.contains(e) || news.outcomes.iter().any(|o| matches!(o,Filed{entry,..} if entry.id()==e.id()));
    let answered = main.is_empty() && news.outcomes.iter().any(|o| matches!(o, Asks { .. } | Kept { .. }));
    if own.is_empty() || (!news.outcomes.is_empty() && !answered && (list || main.iter().all(found))) {
        let open = reopened.into_iter().filter(|e| !news.entries.iter().any(|one| one.id() == e.id())).collect::<Vec<_>>();
        // A line that only the old photo shows is still right.
        news.entries.extend(open);
        return Ok(Anew { filing: or_kept(news, &filing, now, at), old: if list { anew } else { old } });
    }
    let ids = papers.iter().map(|p| p.id.clone()).collect::<Vec<_>>();
    // Two invoices of one day can be in here, and each entry has its own papers.
    let fresh = ids.iter().filter(|id| !own.iter().any(|e| papers_in(e).contains(id))).collect::<Vec<_>>();
    let bundled = papers.iter().enumerate().map(|(i, p)| newer(p, p.with(|p| p.with = (i > 0).then(|| papers[0].id.clone())), now, at)).collect::<Vec<_>>();
    // What was made from these papers alone stays as it was made, or the next clear photo couldn't put it right.
    let entries = own
        .iter()
        .map(|e| {
            changed_entry(
                e,
                |entry| entry.with_papers(Some(papers_in(e).iter().chain(fresh.iter().copied()).cloned().collect())),
                if old.contains(e) { Date::parse(e.at()) } else { Some(at) },
            )
        })
        .collect();
    let outcome = if list {
        List { papers: ids, added: 0, known: main.len(), left: vec![], again: None }
    } else {
        Filed { papers: ids, entry: main.first().copied().unwrap_or(&own[0]).clone(), known: true, reminders: vec![], matter: matters[0].clone() }
    };
    Ok(Anew { filing: Filing { entries, papers: bundled.clone(), unfiled: bundled, outcomes: vec![outcome] }, old: vec![] })
}

/// Files each of these photos on its own. An entry that its owner has had a hand in stays as it is, with the photo that it has the most in common with.
pub fn file_apart(stack: &Papers, now: &CarNow, about: &About) -> Answer<Anew> {
    let own = entries_with(stack, now);
    let old = made_from(stack, &own);
    let at = later_than(&own);
    let before = before_in(stack, &own, now, about, at)?;
    let reopened = reopened_by(&old, &now.entries);
    let mut photos = stack
        .iter()
        .map(|p| {
            Same::new(changed(
                &**p,
                |p| {
                    p.with = None;
                    p.apart = Some(true)
                },
                None,
            ))
        })
        .collect::<Vec<_>>();
    let mut log = now_with(
        &now_without(now, &own, about)?,
        reopened.iter().cloned().map(GloveboxRecord::Entry).chain(photos.iter().cloned().map(GloveboxRecord::Paper)).collect(),
        about,
    )?;
    let filed = |photo: &Same<Paper>, log: &CarNow| -> Answer<Filing> {
        let mut filing = file_paper(&matters_in(&[read_in(photo)], about, std::slice::from_ref(log)), std::slice::from_ref(photo), log, about, at, true, &[])?;
        let said = said_about(&filing.entries, log, about)?;
        // What its owner has taken out of the entry of another paper stays out.
        for entry in &mut filing.entries {
            if let Some(one) = said.get(entry.id())
                && let Some(caught) = caught_up(one, log.entries.iter().find(|e| e.id() == entry.id()), entry)?
            {
                *entry = caught
            }
        }
        Ok(filing)
    };
    let theirs = own.iter().filter(|e| !old.contains(e)).collect::<Vec<_>>();
    let brings = photos.iter().map(|p| Ok(filed(p, &log)?.entries)).collect::<Answer<Vec<_>>>()?;
    let mut photo_of = HashMap::new();
    for entry in &theirs {
        let mut best = -1.;
        for (photo, entries) in photos.iter().zip(&brings).filter(|(p, _)| papers_in(entry).contains(&p.id)) {
            let like = entries.iter().map(|e| likeness_of(e, entry)).fold(0., f64::max);
            if like > best {
                best = like;
                photo_of.insert(entry.id(), photo.clone());
            }
        }
    }
    let mut made = IndexMap::new();
    // What is there already comes first, so that the other photos find it.
    photos.sort_by_key(|p| !photo_of.values().any(|one| one == p));
    let mut result = Filing::default();
    for photo in &photos {
        let filing = filed(photo, &log)?;
        let mine = theirs.iter().filter(|e| photo_of.get(e.id()) == Some(photo)).map(|e| without(e, stack)).collect::<Vec<_>>();
        let its = matched(
            &filing.entries.iter().filter(|e| is_main(e) && !log.entries.iter().any(|one| one.id() == e.id())).cloned().collect::<Vec<_>>(),
            &main_entries(&mine),
            true,
        );
        let own_of = |entry: &Entry| paired(&its, entry).or_else(|| log.entries.iter().find(|e| photo_of.contains_key(entry.id()) && e.id() == entry.id()));
        let with_photo = |e: &Entry| changed_entry(e, |entry| entry.with_papers(Some(papers_in(e).iter().chain([&photo.id]).cloned().collect())), None);
        let mut left = IndexMap::new();
        for e in &filing.entries {
            if let Entry::Todo(t) = e
                && is_old_reminder(t, &before, &old)
            {
                continue;
            }
            left.insert(e.id().to_string(), own_of(e).map_or_else(|| e.clone(), with_photo));
        }
        let others = mine.iter().filter(|e| !its.iter().any(|(_, value)| value == *e)).map(with_photo).collect::<Vec<_>>();
        let works = works_in(left.values().chain(&others).chain(log.entries.iter().filter(|e| !left.contains_key(e.id()))));
        left.retain(|_, e| !matches!(e,Entry::Todo(t) if is_in_vain(t,&works)));
        let main = others.iter().find(|e| is_main(e));
        for outcome in &filing.outcomes {
            result.outcomes.push(match outcome {
                Filed { entry, known, reminders, matter, papers } => Filed {
                    papers: papers.clone(),
                    matter: matter.clone(),
                    entry: left.get(entry.id()).unwrap_or(entry).clone(),
                    known: *known || own_of(entry).is_some(),
                    reminders: reminders.iter().filter(|t| left.contains_key(&t.id)).cloned().collect(),
                },
                // What the photo doesn't say, its entry knows.
                Asks { matter, papers, .. } if main.is_some() && filing.outcomes.len() == 1 => Filed {
                    papers: papers.clone(),
                    matter: matter.clone(),
                    entry: main.cloned().unwrap_or_else(|| unreachable!()),
                    known: true,
                    reminders: vec![],
                },
                _ => outcome.clone(),
            })
        }
        // The second photo can add something to what the first one was about.
        let entries = left.into_values().chain(others).collect::<Vec<_>>();
        log = now_with(
            &log,
            filing.papers.iter().cloned().map(GloveboxRecord::Paper).chain(entries.iter().cloned().map(GloveboxRecord::Entry)).collect(),
            about,
        )?;
        for e in entries {
            made.insert(e.id().to_owned(), e);
        }
        result.papers.extend(filing.papers);
        result.unfiled.extend(filing.unfiled);
    }
    let open = reopened.into_iter().filter(|e| !made.contains_key(e.id())).collect::<Vec<_>>();
    result.entries = made.into_values().chain(open).collect();
    Ok(Anew { filing: result, old })
}
fn entries_with(papers: &Papers, now: &CarNow) -> Vec<Entry> {
    now.entries.iter().filter(|e| papers_in(e).iter().any(|id| papers.iter().any(|p| p.id == *id))).cloned().collect()
}
/// The entry without these papers.
pub fn without(entry: &Entry, gone: &Papers) -> Entry {
    let others = papers_in(entry).iter().filter(|id| !gone.iter().any(|p| p.id == **id)).cloned().collect::<Vec<_>>();
    changed_entry(entry, |e| e.with_papers((!others.is_empty()).then_some(others)), None)
}
/// What its owner has thrown away is only kept, also beside other receipts. If that is all of it, so is the paper, or it would wait for good.
fn or_kept(mut news: Filing, all: &Filing, now: &CarNow, at: Date) -> Filing {
    let told = news.outcomes.iter().filter_map(Outcome::matter).collect::<Vec<_>>();
    let others = all
        .outcomes
        .iter()
        .filter_map(|o| {
            let matter = o.matter()?;
            (!told.contains(&matter)).then(|| Kept { papers: o.papers().to_vec(), matter: matter.clone(), again: Some(true) })
        })
        .collect::<Vec<_>>();
    if news.outcomes.is_empty() {
        for p in &mut news.papers {
            if p.open.is_none() && !now.entries.iter().any(|e| papers_in(e).contains(&p.id)) {
                *p = newer(p, p.with(|p| p.kept = Some(true)), now, at)
            }
        }
    }
    news.outcomes.extend(others);
    news
}
/// Its owner has said to just keep it, and another photo of it is no reason to ask again.
fn still_kept(filing: &mut Filing) {
    if !filing.outcomes.iter().any(|o| matches!(o, Asks { .. })) {
        return;
    }
    for p in &mut filing.papers {
        *p = p.with(|p| {
            p.open = None;
            p.kept = Some(true)
        })
    }
    for o in &mut filing.outcomes {
        if let Asks { matter, papers, .. } = o {
            *o = Kept { matter: matter.clone(), papers: papers.clone(), again: Some(true) }
        }
    }
}

/// What papers in the log say, and what has become of that.
#[derive(Default)]
struct Before {
    /// What they would bring into the log today, each with what it is there by now. None: its owner has thrown it away.
    entries: Vec<(Entry, Option<Entry>)>,
    advice: Vec<(Option<String>, String)>,
    own: Vec<Entry>,
}
fn main_entries(entries: &[Entry]) -> Vec<Entry> {
    entries.iter().filter(|e| is_main(e)).cloned().collect()
}
fn reading(papers: &Papers, now: &CarNow, about: &About) -> Vec<Matter> {
    matters_in(&papers.iter().map(read_in).collect::<Vec<_>>(), about, std::slice::from_ref(now))
}
/// Own is what the log has from them.
fn before_in(papers: &Papers, own: &[Entry], now: &CarNow, about: &About, at: Date) -> Answer<Before> {
    // A spreadsheet is kept without its words. What was made from it is all that tells what it says.
    if papers.iter().all(|p| p.read.as_ref().is_none_or(Vec::is_empty)) {
        return Ok(Before { entries: main_entries(own).into_iter().map(|e| (e.clone(), Some(e))).collect(), advice: vec![], own: own.to_vec() });
    }
    let matters = reading(papers, now, about);
    let log = now_without(now, own, about)?;
    let filing = file_paper(&matters, papers, &log, about, at, true, &[])?;
    let said = main_entries(&filing.entries);
    let visit = matters.len() == 1 && matters[0].visit().is_some();
    let mut its = matched(&said, own, visit);
    let others = own.iter().filter(|e| is_main(e) && !its.iter().any(|(_, v)| v == *e)).cloned().collect::<Vec<_>>();
    let rest = said.iter().filter(|e| paired(&its, e).is_none()).collect::<Vec<_>>();
    let made = made_from(papers, &others);
    // Nobody has thrown anything away here: its papers say something else since Glovebox has put another photo to it.
    if let ([one], [other]) = (rest.as_slice(), made.as_slice())
        && in_both(one, other).same > 0
    {
        its.push(((*one).clone(), other.clone()));
    }
    let mut asked = vec![];
    let mut waiting = HashSet::new();
    for o in &filing.outcomes {
        if let Asks { matter, papers, .. } = o {
            for entry in &others {
                asked.extend(said_with(entry, matter, papers, &log, at)?)
            }
        }
        // A receipt that still waits has no entry either. Of one beside others that names no car, its owner may still be asked whose it is.
        if let Filed { entry, matter, .. } = o
            && ((matters.len() > 1 && !names_its_car(matter)) || papers.iter().any(|p| waits_at(p, matter, papers).is_some()))
        {
            waiting.insert(entry.id());
        }
    }
    let mut entries = vec![];
    for e in said {
        let there = paired(&its, &e).or_else(|| now.entries.iter().find(|one| one.id() == e.id())).cloned();
        if there.is_some() || !waiting.contains(e.id()) {
            entries.push((e, there))
        }
    }
    entries.extend(matched(&asked, &others, visit).into_iter().map(|(a, b)| (a, Some(b))));
    let advice = matters.iter().filter_map(|m| m.visit()).flat_map(|v| &v.advice).map(|a| (a.job.clone(), a.text.clone())).collect();
    Ok(Before { entries, advice, own: own.to_vec() })
}
/// What a receipt says that had a question. Whatever its owner had to add is in its entry.
fn said_with(e: &Entry, matter: &Matter, papers: &[String], now: &CarNow, at: Date) -> Answer<Vec<Entry>> {
    let (jobs, title) = match e {
        Entry::Work(w) => (w.jobs.iter().filter_map(|j| job_of(j).map(|j| j.id.into())).collect(), w.title.clone()),
        _ => (vec![], None),
    };
    Ok(main_entries(&file_matter(matter, papers, now, at, &Answers { on: Some(happened_on(e)), jobs: Some(jobs), title, done: Some(true) })?.0))
}
/// The same for other papers of the entries that were found. An entry isn't found if its owner has put its day or its sum
/// right, but its paper still has the one that was read.
fn others_behind(entries: &[Entry], papers: &Papers, now: &CarNow, about: &About, at: Date) -> Answer<Vec<Before>> {
    let found = main_entries(entries);
    if found.is_empty() {
        return Ok(vec![]);
    }
    let ids = found.iter().map(Entry::id).collect::<HashSet<_>>();
    let theirs = now.entries.iter().filter(|e| ids.contains(e.id())).flat_map(papers_in).collect::<HashSet<_>>();
    let near = now
        .entries
        .iter()
        .filter(|e| is_main(e) && found.iter().any(|one| same_day(one, e) || same_sum(one, e) || same_stand(one, e)))
        .flat_map(papers_in)
        .collect::<HashSet<_>>();
    let mut first = vec![];
    for p in now.papers.iter().filter(|p| (theirs.contains(&p.id) || near.contains(&p.id)) && !papers.contains(p)) {
        let head = stack_of(p, &now.papers).remove(0);
        if !first.contains(&head) {
            first.push(head)
        }
    }
    let mut all = vec![];
    for p in first {
        let stack = stack_of(&p, &now.papers);
        let before = before_in(&stack, &entries_with(&stack, now), now, about, at)?;
        if stack.iter().any(|p| theirs.contains(&p.id)) || before.entries.iter().any(|(said, _)| found.iter().any(|e| same_day(e, said) && same_sum(e, said))) {
            all.push(before)
        }
    }
    Ok(all)
}
fn same_day(a: &Entry, b: &Entry) -> bool {
    happened_on(a) == happened_on(b)
}
fn same_sum(a: &Entry, b: &Entry) -> bool {
    a.cost().is_some() && a.cost() == b.cost()
}
fn same_stand(a: &Entry, b: &Entry) -> bool {
    a.odometer().zip(b.odometer()).is_some_and(|(x, y)| (x - y).abs() <= 2.)
}

/// What the papers of these entries have said about them, by their ids.
pub fn said_about(entries: &[Entry], now: &CarNow, about: &About) -> Answer<IndexMap<String, Entry>> {
    let mut groups = IndexMap::<String, Vec<Entry>>::new();
    for (said, there) in others_behind(entries, &[], now, about, Date::now())?.into_iter().flat_map(|b| b.entries) {
        groups.entry(there.as_ref().map_or("", Entry::id).into()).or_default().push(said)
    }
    groups.into_iter().map(|(id, those)| Ok((id, together(&those)?))).collect()
}
/// What several papers have said about one entry.
fn together(those: &[Entry]) -> Answer<Entry> {
    if let [one] = those {
        return Ok(one.clone());
    }
    let mut fields = Extra::new();
    let mut jobs = indexmap::IndexSet::new();
    for entry in those {
        if let Entry::Work(w) = entry {
            jobs.extend(&w.jobs)
        }
        if let Value::Object(one) = serde_json::to_value(entry).map_err(|e| e.to_string())? {
            fields.extend(one)
        }
    }
    if !jobs.is_empty() {
        fields.insert("jobs".into(), json!(jobs));
    }
    serde_json::from_value(Value::Object(fields)).map_err(|e| e.to_string())
}

/// What is only there again isn't news, what its owner didn't want stays away, and what they have changed gets no double.
/// Anew are those of old that have something in their place now. With wanted, its owner puts it into the log
/// themselves, even if they have deleted it once.
fn only_news(filing: &Filing, before: &[Before], old: &[Entry], now: &CarNow, wanted: bool) -> Answer<(Filing, Vec<Entry>)> {
    let known = now.entries.iter().map(Entry::id).collect::<HashSet<_>>();
    let became = before.iter().flat_map(|b| &b.entries).collect::<Vec<_>>();
    let ids = filing.entries.iter().map(Entry::id).collect::<HashSet<_>>();
    let new = filing.entries.iter().filter(|e| is_main(e) && !known.contains(e.id())).cloned().collect::<Vec<_>>();
    let previous = became.iter().filter(|(_, there)| there.as_ref().is_none_or(|e| !ids.contains(e.id()))).map(|(said, _)| said.clone()).collect::<Vec<_>>();
    let visit = filing.outcomes.len() == 1 && !matches!(filing.outcomes[0], List { .. });
    let again = matched(&new, &previous, visit && became.len() == 1);
    let list = filing.outcomes.iter().any(|o| matches!(o, List { .. }));
    let mut left = IndexMap::new();
    let mut anew = vec![];
    let (mut lines, mut already) = (0, 0);
    for entry in &filing.entries {
        let familiar = known.contains(entry.id());
        let one = became
            .iter()
            .copied()
            .find(|(said, there)| if familiar { there.as_ref().is_some_and(|e| e.id() == entry.id()) } else { Some(said) == paired(&again, entry) });
        let there = one.and_then(|(_, there)| there.as_ref());
        if let Some(e) = there
            && old.contains(e)
        {
            anew.push(e.clone());
        }
        if !familiar && one.is_some() {
            lines += 1;
            already += usize::from(there.is_some());
        }
        let next = if let Entry::Todo(t) = entry {
            (!before.iter().any(|b| is_old_reminder(t, b, old))).then(|| entry.clone())
        } else {
            let is_new = one.is_none() || there.map_or(wanted && is_main(entry), |e| old.contains(e));
            let next = if is_new {
                Some(entry.clone())
            } else if let Some(there) = there {
                let those = became.iter().filter(|(_, e)| e.as_ref().is_some_and(|e| e.id() == there.id())).map(|(said, _)| said.clone()).collect::<Vec<_>>();
                caught_up(&together(&those)?, Some(there), entry)?
            } else {
                None
            };
            next.filter(|next| !list || !now.entries.iter().any(|e| e.id() == entry.id() && !says_more(next, e)))
        };
        left.insert(entry.id(), next);
    }
    let works = works_in(left.values().flatten().chain(now.entries.iter().filter(|e| !old.contains(e) && left.get(e.id()).is_none_or(Option::is_none))));
    for entry in left.values_mut() {
        if matches!(entry,Some(Entry::Todo(t)) if is_in_vain(t,&works)) {
            *entry = None
        }
    }
    let mut outcomes = vec![];
    for mut o in filing.outcomes.clone() {
        match &mut o {
            List { added, known, .. } => {
                *added -= lines;
                *known += already;
            }
            Filed { entry, known: was, reminders, .. } => {
                let Some(Some(one)) = left.get(entry.id()) else { continue };
                *entry = one.clone();
                *was = *was || known.contains(entry.id()) || old.iter().any(|e| facts(e) == facts(entry));
                reminders.retain(|todo| {
                    left.get(todo.id.as_str()).is_some_and(Option::is_some) && !old.iter().any(|e| is_same_reminder(e, todo.job.as_deref(), &todo.text))
                });
            }
            _ => {}
        }
        outcomes.push(o)
    }
    Ok((Filing { entries: left.into_values().flatten().collect(), papers: filing.papers.clone(), unfiled: filing.unfiled.clone(), outcomes }, anew))
}
fn facts(e: &Entry) -> Entry {
    e.stamped("", "", e.car()).with_papers(Some(vec![])).with_auto(Some(Auto::default()))
}
fn works_in<'a>(entries: impl Iterator<Item = &'a Entry>) -> Vec<Same<Work>> {
    entries.filter_map(|e| if let Entry::Work(w) = e { Some(w.clone()) } else { None }).collect()
}
/// Work that its owner has taken out ticks nothing off either.
fn is_in_vain(t: &Todo, works: &[Same<Work>]) -> bool {
    t.done
        .as_ref()
        .zip(t.job.as_ref())
        .is_some_and(|(done, job)| !done.is_empty() && !job.is_empty() && t.buy.is_none() && !works.iter().any(|w| w.on == *done && is_done_with(job, &w.jobs)))
}
/// One that these papers were worth before. Its owner has ticked, changed or deleted it since, unless it is one of old.
fn is_old_reminder(todo: &Same<Todo>, before: &Before, old: &[Entry]) -> bool {
    before.own.iter().any(|e| e.id() == todo.id)
        || (before.advice.iter().any(|(job, text)| is_same_reminder(&Entry::Todo(todo.clone()), job.as_deref(), text))
            && !old.iter().any(|e| is_same_reminder(e, todo.job.as_deref(), &todo.text)))
}
/// What the paper adds to an entry whose owner has had a hand in it. What it said before and isn't there any more has been taken out. None if there is nothing to add.
pub fn caught_up(said: &Entry, there: Option<&Entry>, entry: &Entry) -> Answer<Option<Entry>> {
    let Some(there @ (Entry::Work(_) | Entry::Fuel(_))) = there else { return Ok(None) };
    let was = json!(said);
    let now = json!(there);
    let gone = |field: &str| was.get(field).is_some() && now.get(field).is_none();
    let mut news = json!(entry);
    if let Some(fields) = news.as_object_mut() {
        fields.retain(|field, _| field != "auto" && !gone(field));
    }
    if let (Entry::Work(s), Entry::Work(w)) = (said, entry) {
        news["jobs"] = json!(w.jobs.iter().filter(|job| !s.jobs.contains(job)).collect::<Vec<_>>());
    }
    let unsure = entry.auto().and_then(|a| a.unsure.as_ref()).into_iter().flatten().filter(|f| !gone(f)).cloned().collect::<Vec<_>>();
    filled_up(there, news, papers_in(entry), &unsure).map(Some)
}
pub fn is_main(e: &Entry) -> bool {
    e.kind() != Kind::ToDo
}
/// Each of these with the one of the others that has the most in common with it. If the papers of both are about one visit, that is the same one, however much of it was changed.
fn matched(those: &[Entry], others: &[Entry], are_one: bool) -> Vec<(Entry, Entry)> {
    let only = are_one && those.len() == 1 && others.iter().filter(|e| is_main(e)).count() == 1;
    let mut pairs = vec![];
    for one in those {
        for other in others {
            let like = if only && one.kind() == other.kind() { 1. } else { likeness_of(one, other) };
            if like > 0.5 {
                pairs.push((one, other, like))
            }
        }
    }
    pairs.sort_by(|a, b| b.2.total_cmp(&a.2));
    let mut found = vec![];
    for (one, other, _) in pairs {
        if !found.iter().any(|(a, b)| a == one || b == other) {
            found.push((one.clone(), other.clone()))
        }
    }
    found
}
fn paired<'a>(pairs: &'a [(Entry, Entry)], one: &Entry) -> Option<&'a Entry> {
    pairs.iter().find(|(e, _)| e == one).map(|(_, e)| e)
}
/// Fields that tell one entry from the next. The first ones say when it was.
#[derive(Default)]
struct Both {
    both: usize,
    same: usize,
    when: usize,
    same_when: usize,
}
impl Both {
    fn count(&mut self, agrees: bool) {
        self.both += 1;
        self.same += usize::from(agrees)
    }
    fn compare<T: PartialEq>(&mut self, a: Option<T>, b: Option<T>) {
        if let Some((a, b)) = a.zip(b) {
            self.count(a == b)
        }
    }
}
/// What both of them say, and what of that is the same.
fn in_both(a: &Entry, b: &Entry) -> Both {
    let mut found = Both::default();
    found.compare(a.on(), b.on());
    found.compare(a.odometer(), b.odometer());
    found.when = found.both;
    found.same_when = found.same;
    found.compare(a.cost(), b.cost());
    match (a, b) {
        (Entry::Work(a), Entry::Work(b)) => {
            if !a.jobs.is_empty() && !b.jobs.is_empty() {
                found.count(a.jobs.iter().any(|job| b.jobs.contains(job)))
            }
            found.compare(a.title.as_ref(), b.title.as_ref());
        }
        (Entry::Fuel(a), Entry::Fuel(b)) => found.count(a.liters == b.liters),
        (Entry::Noticed(a), Entry::Noticed(b)) => found.compare(a.symptom.as_ref(), b.symptom.as_ref()),
        _ => {}
    }
    found.compare(a.text(), b.text());
    found
}
/// How much of what both of them say is the same, from 0 to 1.
fn likeness_of(one: &Entry, other: &Entry) -> f64 {
    if one.kind() != other.kind() {
        return 0.;
    }
    // The same oil change for the same price comes back every few months, and a shop can write two invoices for one day.
    let Both { both, same, when, same_when } = in_both(one, other);
    if when > 0 && same_when == 0 {
        return 0.;
    }
    if same == both || (same_when > 0 && same > same_when) { same as f64 / both.max(1) as f64 } else { 0. }
}
/// Below its first line stands who said it and when, which is the same for all from one paper.
fn is_same_reminder(entry: &Entry, job: Option<&str>, text: &str) -> bool {
    let Entry::Todo(todo) = entry else { return false };
    if let Some(job) = job.filter(|s| !s.is_empty()) {
        todo.job.as_deref() == Some(job)
    } else {
        is_alike(&first_line(Some(&todo.text)), &first_line(Some(text)))
    }
}

/// Reminders that this work has ticked off, open again.
pub fn reopened_by(gone: &[Entry], entries: &[Entry]) -> Vec<Entry> {
    let works = only::<Work>(gone);
    only::<Todo>(entries)
        .into_iter()
        .filter(|t| works.iter().any(|w| is_ticked_by(t, w)))
        .map(|t| changed(&*t, |t| t.done = None, Some(Date(0))).into())
        .collect()
}
/// What is open again once these are gone and the log keeps the others: problems that only they had fixed, and reminders
/// that were ticked off with them.
pub fn open_without(gone: &[Entry], others: &[Entry], now: &CarNow) -> Vec<Entry> {
    let works = only::<Work>(gone);
    // As one, or each of two that fixed the same problem would count on the other.
    let mut problems = vec![];
    if let Some(first) = works.iter().find(|w| w.fixes.as_ref().is_some_and(|f| !f.is_empty())) {
        let all = first.with(|w| w.fixes = Some(works.iter().flat_map(|w| w.fixes.iter().flatten().cloned()).collect()));
        problems.extend(noticed_after(others, Some(&all), None).into_iter().map(Entry::from));
    }
    let todos = reopened_by(gone, others);
    // One entry of two about the same visit is no reason to do it again.
    if !todos.is_empty() {
        let mut state = now.clone();
        state.entries = others.iter().chain(&todos).cloned().collect();
        let done = only::<Work>(others).iter().flat_map(|work| settled_by(work, &work.jobs, &state)).map(|t| t.id.clone()).collect::<HashSet<_>>();
        problems.extend(todos.into_iter().filter(|t| !done.contains(t.id())));
    }
    problems
}
/// So long after it came in, a paper has been filed.
const SOON: i64 = 10 * 60_000;
/// What gets ticked off by a receipt has the day of its work and the moment of one of them. What its owner ticks has its own.
fn is_ticked_by(t: &Todo, w: &Work) -> bool {
    let (Some(done), Some(job)) = (&t.done, &t.job) else { return false };
    if done.is_empty() || job.is_empty() || t.buy.is_some() || !is_done_with(job, &w.jobs) {
        return false;
    }
    // The lines of a list have moments from before it came in, and one of those can be when its owner ticked something.
    if *done != w.on && *done == day_of_text(&t.at) {
        return false;
    }
    if t.at == w.at {
        return true;
    }
    let Some(at) = Date::parse(&t.at) else { return false };
    came_in(&w.id).is_some_and(|start| (0..1000).contains(&(at.0 - start.0)))
        || (*done == w.on && w.papers.iter().flatten().any(|id| came_in(id).is_some_and(|p| (at.0 - p.0).abs() < SOON)))
}
/// Later than these entries, or a new one could get the id of one that goes at the same time.
pub fn later_than(old: &[Entry]) -> Date {
    old.iter().filter_map(|e| came_in(e.id())).fold(Date::now(), |a, b| a.max(Date(b.0 + 1000)))
}
/// A paper that the log has already gets a new time if something about it has changed.
fn newer(before: &Same<Paper>, after: Same<Paper>, now: &CarNow, at: Date) -> Same<Paper> {
    if before == &after {
        before.clone()
    } else if now.papers.iter().any(|p| p.id == before.id) {
        changed(&*after, |_| {}, Some(at)).into()
    } else {
        after
    }
}
/// What isn't dated is filed last, when the most is known about the car.
fn day_in(m: &Matter) -> &str {
    m.visit().and_then(|v| v.on.as_ref()).map(|s| s.value.as_str()).filter(|s| !s.is_empty()).unwrap_or("9")
}

fn file_matter(matter: &Matter, ids: &[String], now: &CarNow, at: Date, answers: &Answers) -> Answer<(Vec<Entry>, Outcome)> {
    let papers = ids.to_vec();
    match &**matter {
        MatterOnPaper::List { listed, left, .. } => {
            let result = file_listed(listed, ids, now, at)?;
            let mut entries = result.entries;
            entries.extend(ticked_by(&entries, now));
            let left = result.left.into_iter().map(|one| one.written.unwrap_or_default()).chain(left.iter().cloned()).collect();
            Ok((entries, List { papers, added: result.added as i64, known: result.known, left, again: None }))
        }
        MatterOnPaper::Visit { visit, .. } => {
            let bought = bought_on(visit, now);
            let result = file_visit(visit, ids, now, at, answers)?;
            let matter = matter.clone();
            Ok(match result {
                ResultOfVisit::Ask(question) => (bought.into_iter().map(Entry::from).collect(), Asks { papers, question, matter }),
                ResultOfVisit::Kept { .. } => (vec![], Kept { papers, matter, again: None }),
                ResultOfVisit::Filed { entry, known, mut entries } => {
                    let reminders = only::<Todo>(&entries)
                        .into_iter()
                        .filter(|todo| Entry::Todo(todo.clone()) != entry && !now.entries.iter().any(|e| e.id() == todo.id))
                        .collect();
                    let others = bought.into_iter().filter(|t| !entries.iter().any(|e| e.id() == t.id)).map(Entry::from).collect::<Vec<_>>();
                    entries.extend(others);
                    (entries, Filed { papers, entry, known, reminders, matter })
                }
            })
        }
    }
}
/// Reminders that the lines of a list take care of, by the first of several.
fn ticked_by(entries: &[Entry], now: &CarNow) -> Vec<Entry> {
    let mut works = only::<Work>(entries);
    works.sort_by(|a, b| locale_compare(&a.on, &b.on));
    let mut ticked = IndexMap::new();
    for w in works {
        let before = now.entries.iter().find(|one| one.id() == w.id);
        let jobs = w.jobs.iter().filter(|job| !matches!(before,Some(Entry::Work(old)) if old.jobs.contains(job))).cloned().collect::<Vec<_>>();
        for t in settled_by(&w, &jobs, now) {
            ticked.entry(t.id.clone()).or_insert(Entry::Todo(t));
        }
    }
    ticked.into_values().collect()
}

/// The same car with more in its log.
pub fn now_with(now: &CarNow, more: Vec<GloveboxRecord>, about: &About) -> Answer<CarNow> {
    let all = now.entries.iter().cloned().map(GloveboxRecord::Entry).chain(now.papers.iter().cloned().map(GloveboxRecord::Paper)).collect();
    car_now(&now.car, &merge(all, more), about.units, Some(&about.today))
}
fn now_without(now: &CarNow, gone: &[Entry], about: &About) -> Answer<CarNow> {
    let all = now
        .entries
        .iter()
        .filter(|e| !gone.contains(e))
        .cloned()
        .map(GloveboxRecord::Entry)
        .chain(now.papers.iter().cloned().map(GloveboxRecord::Paper))
        .collect::<Vec<_>>();
    car_now(&now.car, &all, about.units, Some(&about.today))
}
/// Ids of the papers that something stands on. A spreadsheet has no pages.
fn behind(matter: &Matter, papers: &Papers) -> Vec<String> {
    papers.iter().filter(|p| matter.visit().is_none_or(|v| v.pages.is_empty()) || begins_on(p, matter, papers).is_some()).map(|p| p.id.clone()).collect()
}
/// Each of these places once, in the order in which they come on the paper.
pub fn all_places(places: impl IntoIterator<Item = f64>) -> Vec<f64> {
    let mut places = places.into_iter().collect::<Vec<_>>();
    places.sort_by(f64::total_cmp);
    places.dedup();
    places
}
fn same_page(place: f64, other: f64) -> bool {
    place.floor() == other.floor()
}
/// Where a visit is on a paper, in the way that open says it: each page that it is on there, and after the point how many others come before it on that page.
fn places_on(paper: &Same<Paper>, matter: &Matter, papers: &Papers) -> Vec<f64> {
    let MatterOnPaper::Visit { visit, nth } = &**matter else { return vec![] };
    let index = papers.iter().position(|p| p == paper).unwrap_or_else(|| papers.len().saturating_sub(1));
    let before = papers[..index].iter().map(|p| p.pages.unwrap_or(1.)).sum::<f64>();
    // From tenths, so that it is the very same number each time.
    let places =
        visit.pages.iter().enumerate().map(|(i, page)| ((page - before) * 10. + nth.as_ref().and_then(|n| n.get(i)).copied().unwrap_or(0.).min(9.)) / 10.);
    all_places(places.filter(|place| *place >= 0. && *place < paper.pages.unwrap_or(1.)))
}
pub fn begins_on(paper: &Same<Paper>, matter: &Matter, papers: &Papers) -> Option<f64> {
    places_on(paper, matter, papers).first().copied()
}
/// Where the paper says that it waits.
fn waits_at(paper: &Same<Paper>, matter: &Matter, papers: &Papers) -> Option<f64> {
    let open = paper.open.as_ref()?;
    let places = places_on(paper, matter, papers);
    open.iter().copied().find(|p| places.contains(p))
}
fn place_of(paper: &Same<Paper>, matter: &Matter, papers: &Papers) -> Option<f64> {
    waits_at(paper, matter, papers).or_else(|| begins_on(paper, matter, papers))
}
/// The paper with what still has to be done about it. is_all is false if there is more on it than these outcomes are about.
fn marked(paper: &Same<Paper>, papers: &Papers, outcomes: &[Outcome], is_all: bool) -> Same<Paper> {
    let its = outcomes.iter().filter(|o| o.papers().contains(&paper.id)).collect::<Vec<_>>();
    let done = its.iter().filter_map(|o| o.matter()).flat_map(|m| places_on(paper, m, papers)).collect::<Vec<_>>();
    // What was put aside stays so.
    let others = paper.open.iter().flatten().copied().filter(|p| !is_all && paper.kept != Some(true) && !done.contains(p));
    let asked = its.iter().filter_map(|o| if let Asks { matter, .. } = o { begins_on(paper, matter, papers) } else { None });
    // If it is all about one thing, that waits until an entry names the paper.
    let open = if is_all && outcomes.len() == 1 { vec![] } else { all_places(others.chain(asked)) };
    let is_done = open.is_empty()
        && if its.is_empty() {
            paper.kept == Some(true)
        } else {
            its.iter().all(|o| matches!(o, Kept { .. }) || matches!(o,List{added:0,known,..} if *known>0))
        };
    paper.with(|p| {
        p.open = (!open.is_empty()).then_some(open);
        p.kept = is_done.then_some(true);
        p.with = papers.first().filter(|first| *first != paper).map(|first| first.id.clone())
    })
}

/// Something on a paper that waits for its owner.
#[skip_serializing_none]
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Waiting {
    pub matter: Matter,
    pub papers: Vec<Same<Paper>>,
    /// Null if everything is clear by now.
    #[serialize_always]
    pub question: Option<Question>,
    /// The entry of the log that it belongs to, if there is one by now.
    #[serialize_always]
    pub fits: Option<Entry>,
    /// Something else on the same page waits too.
    pub shares_page: bool,
    /// What else on these papers waits.
    pub others: Option<Vec<Matter>>,
}
/// The entry of the log that something belongs to, if it is in there already.
fn fit_in(o: &Outcome) -> Option<Entry> {
    if let Filed { entry, known: true, .. } = o { Some(entry.clone()) } else { None }
}
/// What waits on a paper from now.waiting. It is made out anew, because the log may know more by now.
pub fn waiting_on(paper: &Same<Paper>, now: &CarNow, about: &About, at: Date) -> Answer<Vec<Waiting>> {
    let papers = stack_of(paper, &now.papers);
    let mut all = vec![];
    for matter in meant_on(paper, &papers, now, about) {
        let (_, outcome) = file_matter(&matter, &behind(&matter, &papers), now, at, &Answers::default())?;
        // An offer can have become too old to ask about while it waited, but its owner can still say it.
        let question = match &outcome {
            Asks { question, .. } => Some(question.clone()),
            Kept { .. } => Some(Question::Done),
            _ => None,
        };
        all.push((
            Waiting { matter, papers: papers.clone(), question, fits: fit_in(&outcome), shares_page: false, others: None },
            matches!(outcome, Kept { .. }),
        ));
    }
    let mut asks = all.iter().filter(|(w, _)| !is_filed(&w.matter, &w.papers, w.fits.as_ref(), now)).collect::<Vec<_>>();
    // Whoever is asked about something else on a paper that doesn't say what waits has no need to hear of an old offer on it.
    if paper.open.is_none() && asks.iter().any(|(_, kept)| !*kept) {
        asks.retain(|(_, kept)| !*kept)
    }
    // If all of it is in the log by now, one answer is enough for everything.
    let waits = if asks.is_empty() { all.iter().collect() } else { asks.clone() };
    Ok(waits
        .into_iter()
        .map(|(w, _)| {
            let others = asks.iter().filter(|(other, _)| other.matter != w.matter).map(|(other, _)| other.matter.clone()).collect::<Vec<_>>();
            let shares_page = place_of(paper, &w.matter, &papers)
                .is_some_and(|place| others.iter().any(|other| same_page(place, place_of(paper, other, &papers).unwrap_or(-1.))));
            Waiting { shares_page, others: Some(others), ..w.clone() }
        })
        .collect())
}
/// What a paper means with open, or everything on it that is for this car.
fn meant_on(paper: &Same<Paper>, papers: &Papers, now: &CarNow, about: &About) -> Vec<Matter> {
    let matters = reading(papers, now, about);
    let meant = if let Some(open) = &paper.open {
        let places = matters.iter().map(|m| places_on(paper, m, papers)).collect::<Vec<_>>();
        let mut said = vec![];
        for &place in open {
            // A newer reader can find other receipts on the page than the one that waited there.
            let exact = places.iter().any(|ps| ps.contains(&place));
            for (matter, ps) in matters.iter().zip(&places) {
                if ps.iter().any(|p| if exact { *p == place } else { same_page(*p, place) }) {
                    said.push(matter.clone())
                }
            }
        }
        said
    } else {
        // Without open, a file can still have been about several cars. Each has a copy of its own.
        meant_for(&matters, now)
    };
    if meant.is_empty() { matters } else { matters.into_iter().filter(|m| meant.contains(m)).collect() }
}
/// Open of a paper, also if it doesn't say so itself. One that Claude has added doesn't.
pub fn open_on(paper: &Same<Paper>, now: &CarNow, about: &About, at: Date) -> Answer<Vec<f64>> {
    if paper.kept == Some(true) || (paper.open.is_none() && now.entries.iter().any(|e| papers_in(e).contains(&paper.id))) {
        return Ok(vec![]);
    }
    if let Some(open) = &paper.open {
        return Ok(open.clone());
    }
    Ok(all_places(waiting_on(paper, now, about, at)?.iter().map(|w| begins_on(paper, &w.matter, &w.papers).unwrap_or(0.))))
}
/// Where a page waits if everything on it is to wait again that has no entry.
pub fn open_again(page: f64, paper: &Same<Paper>, now: &CarNow, about: &About, at: Date) -> Answer<Vec<f64>> {
    let papers = stack_of(paper, &now.papers);
    let mut places = vec![];
    for matter in reading(&papers, now, about) {
        let Some(place) = begins_on(paper, &matter, &papers).filter(|p| same_page(page, *p)) else { continue };
        let fits = fit_in(&file_matter(&matter, &behind(&matter, &papers), now, at, &Answers::default())?.1);
        if !is_filed(&matter, &papers, fits.as_ref(), now) {
            places.push(place)
        }
    }
    if places.is_empty() {
        places.push(page)
    }
    Ok(places)
}

/// What is known about an entry, maybe before there is one.
#[derive(Deserialize)]
pub struct Facts {
    pub kind: Kind,
    pub on: Option<String>,
    pub odometer: Option<f64>,
    pub shop: Option<String>,
    pub cost: Option<Money>,
    pub jobs: Option<Vec<String>>,
    pub text: Option<String>,
    pub job: Option<String>,
}
impl From<&Entry> for Facts {
    fn from(e: &Entry) -> Self {
        let (shop, jobs, job) = match e {
            Entry::Work(w) => (w.shop.clone(), Some(w.jobs.clone()), None),
            Entry::Todo(t) => (None, None, t.job.clone()),
            _ => (None, None, None),
        };
        Self {
            kind: e.kind(),
            on: e.on().map(String::from),
            odometer: e.odometer(),
            shop,
            cost: e.cost().cloned(),
            jobs,
            text: e.text().map(String::from),
            job,
        }
    }
}
/// Which of the receipts at these places on a paper an entry is about.
pub fn place_for(facts: &Facts, places: &[f64], paper: &Same<Paper>, now: &CarNow, about: &About, at: Date) -> Answer<f64> {
    let Some(&first) = places.first() else { return Err("Reduce of empty array with no initial value".into()) };
    if places.len() == 1 {
        return Ok(first);
    }
    let papers = stack_of(paper, &now.papers);
    let matters = reading(&papers, now, about);
    let mut best = (first, f64::NEG_INFINITY);
    for &place in places {
        let matter = matters.iter().find(|one| places_on(paper, one, &papers).contains(&place));
        let much = if let Some(m) = matter { said_by(facts, m, now, at)? } else { 0. };
        if much > best.1 {
            best = (place, much)
        }
    }
    Ok(best.0)
}
/// How much an entry says of what stands on a receipt. Whatever is different counts against it.
pub fn said_by(f: &Facts, matter: &Matter, now: &CarNow, at: Date) -> Answer<f64> {
    let Some(v) = matter.visit() else { return Ok(0.) };
    if f.kind == Kind::ToDo {
        let planned = file_visit(v, &[], now, at, &Answers { done: Some(false), ..Default::default() })?;
        let ResultOfVisit::Filed { entries, .. } = planned else { return Ok(0.) };
        return Ok(only::<Todo>(&entries)
            .iter()
            .map(|todo| {
                if is_alike(f.text.as_deref().unwrap_or_default(), &todo.text) {
                    2.
                } else if f.job.as_ref().is_some_and(|s| !s.is_empty()) && todo.job == f.job {
                    1.
                } else {
                    0.
                }
            })
            .fold(0., f64::max));
    }
    if matches!(f.kind, Kind::Work | Kind::Fuel) && v.is != VisitKind::Other && (v.is == VisitKind::Fuel) != (f.kind == Kind::Fuel) {
        return Ok(f64::NEG_INFINITY);
    }
    fn agree<T>(said: &Option<Said<T>>, known: &Option<T>, same: impl FnOnce(&T, &T) -> bool) -> f64 {
        match (said, known) {
            (Some(s), Some(k)) if s.sure => {
                if same(&s.value, k) {
                    1.
                } else {
                    -1.
                }
            }
            _ => 0.,
        }
    }
    let mut much = agree(&v.on, &f.on, PartialEq::eq)
        + agree(&v.odometer, &f.odometer, PartialEq::eq)
        + agree(&v.cost, &f.cost, PartialEq::eq)
        + agree(&v.shop, &f.shop, |a, b| is_alike(a, b));
    if let Some(jobs) = &f.jobs
        && v.jobs.iter().any(|j| j.sure)
    {
        much += if v.jobs.iter().any(|j| j.sure && jobs.contains(&j.value)) { 1. } else { -1. }
    }
    Ok(much)
}
/// Whether the entry that it belongs to has all its papers.
fn is_filed(m: &Matter, papers: &Papers, fits: Option<&Entry>, now: &CarNow) -> bool {
    fits.is_some_and(|fits| now.entries.iter().any(|e| e.id() == fits.id() && behind(m, papers).iter().all(|id| papers_in(e).contains(id))))
}
/// Files what the log has the answer to by now, such as the estimate for work that has been done since.
pub fn file_settled(papers: &Papers, now: &CarNow, about: &About, at: Date) -> Answer<Vec<Filing>> {
    let mut filings = vec![];
    let mut state = None;
    for p in papers {
        loop {
            let log = state.as_ref().unwrap_or(now);
            let Some(paper) = log.waiting.iter().find(|one| one.id == p.id) else { break };
            let Some(w) = waiting_on(paper, log, about, at)?.into_iter().find(|w| w.fits.is_some()) else { break };
            let filing = file_answered(&w, &Answers::default(), log, at, Some(about))?;
            // Nothing was found on the page that waits, and the rest of the paper is in the log already.
            if filing.papers.is_empty() && is_filed(&w.matter, &w.papers, w.fits.as_ref(), log) {
                break;
            }
            let more = filing.entries.iter().cloned().map(GloveboxRecord::Entry).chain(filing.papers.iter().cloned().map(GloveboxRecord::Paper)).collect();
            state = Some(now_with(log, more, about)?);
            filings.push(filing);
        }
    }
    Ok(filings)
}
/// What is still open after these answers. Whoever asks has to keep them until nothing is, because a paper can't.
pub fn still_asks(w: &Waiting, answers: &Answers, now: &CarNow, at: Date) -> Answer<Option<Question>> {
    let (_, outcome) = file_matter(&w.matter, &behind(&w.matter, &w.papers), now, at, answers)?;
    Ok(if let Asks { question, .. } = outcome { Some(question) } else { None })
}
/// Files what waited, now that its owner has said more about it. With about, what they have taken out of its entry before stays out.
pub fn file_answered(w: &Waiting, answers: &Answers, now: &CarNow, at: Date, about: Option<&About>) -> Answer<Filing> {
    let there = now.papers.iter().map(|p| (&p.id, p)).collect::<HashMap<_, _>>();
    let papers = w.papers.iter().map(|p| there.get(&p.id).copied().unwrap_or(p).clone()).collect::<Vec<_>>();
    // Something else on them may have had its answer since, or come in. Only one that says what waits can tell.
    let as_asked = papers.iter().zip(&w.papers).all(|(p, was)| p.at == was.at || (p.open.is_none() && was.open.is_none()));
    let its = behind(&w.matter, &papers).into_iter().filter(|id| there.contains_key(id)).collect::<Vec<_>>();
    // They were deleted while the question was open.
    if its.is_empty() {
        return Ok(Filing::default());
    }
    let (entries, outcome) = with_answers(&w.matter, &its, now, at, answers)?;
    let changed = if matches!(outcome, Asks { .. }) {
        vec![]
    } else {
        without_open(&Waiting { papers: papers.clone(), others: if as_asked { w.others.clone() } else { None }, ..w.clone() }, at, false)
            .into_iter()
            .filter(|p| there.contains_key(&p.id))
            .collect()
    };
    let filing = Filing { entries, papers: changed, unfiled: papers.iter().filter(|p| there.contains_key(&p.id)).cloned().collect(), outcomes: vec![outcome] };
    // If they say now what was done, that counts more than what they took out before.
    let Some(about) = about.filter(|_| answers.jobs.is_none()) else { return Ok(filing) };
    let before = others_behind(&filing.entries, &papers, now, about, at)?;
    Ok(only_news(&filing, &before, &[], now, w.matter.visit().is_some())?.0)
}
/// What its owner has said about it must outlast the next photo.
fn with_answers(matter: &Matter, papers: &[String], now: &CarNow, at: Date, answers: &Answers) -> Answer<(Vec<Entry>, Outcome)> {
    let (mut entries, outcome) = file_matter(matter, papers, now, at, answers)?;
    if answers != &Answers::default() {
        for entry in &mut entries {
            if !now.entries.iter().any(|e| e.id() == entry.id())
                && let Some(auto) = entry.auto()
            {
                let unsure = auto.unsure.clone().unwrap_or_default();
                *entry = entry.with_auto((!unsure.is_empty()).then_some(Auto { unsure: Some(unsure), touched: Some(true), ..Default::default() }));
            }
        }
    }
    Ok((entries, outcome))
}
/// The papers of something that doesn't wait any more, as far as that changes them. With whole_page, nothing on its page does.
pub fn without_open(w: &Waiting, at: Date, whole_page: bool) -> Vec<Same<Paper>> {
    w.papers
        .iter()
        .filter_map(|p| {
            let open = p.open.as_deref().unwrap_or_default();
            let its = places_on(p, &w.matter, &w.papers);
            let place = |m: &Matter| place_of(p, m, &w.papers);
            // Another page of the same invoice can have something of its own that waits.
            let mut left = if let Some(others) = &w.others {
                let elsewhere = open
                    .iter()
                    .copied()
                    .filter(|n| !std::iter::once(&w.matter).chain(others).any(|one| places_on(p, one, &w.papers).iter().any(|other| same_page(*n, *other))));
                all_places(others.iter().filter_map(place).chain(elsewhere))
            } else {
                open.iter().copied().filter(|n| !its.contains(n)).collect()
            };
            if whole_page {
                let n = place(&w.matter).unwrap_or(-1.);
                left.retain(|other| !same_page(n, *other))
            }
            (left != open).then(|| changed(&**p, |p| p.open = (!left.is_empty()).then_some(left), Some(at)).into())
        })
        .collect()
}
/// What Glovebox made from these papers alone and nobody has had a hand in since. It can be made anew when another page comes in.
pub fn made_from(papers: &Papers, entries: &[Entry]) -> Vec<Entry> {
    made_from_ids(papers.iter().map(|p| p.id.as_str()).collect(), entries)
}
fn made_from_ids(ids: HashSet<&str>, entries: &[Entry]) -> Vec<Entry> {
    entries
        .iter()
        .filter(|e| {
            e.auto().is_some_and(|a| a.touched != Some(true))
                && is_as_made(e)
                && !papers_in(e).is_empty()
                && papers_in(e).iter().all(|id| ids.contains(id.as_str()))
        })
        .cloned()
        .collect()
}
/// Whether nothing about it has changed since. An id has the second in which it was made.
pub fn is_as_made(e: &Entry) -> bool {
    Date::parse(e.at()).zip(came_in(e.id())).is_some_and(|(at, when)| at.0 < when.0 + 1000)
}

#[derive(Deserialize)]
struct Became {
    said: Entry,
    there: Option<Entry>,
}
#[derive(Deserialize)]
struct Id {
    id: String,
}
#[derive(Deserialize)]
struct GivenAnswers {
    #[serde(rename = "$map")]
    pairs: Vec<(Matter, Answers)>,
}
fn read_told(g: &mut crate::bridge::Given, at: usize) -> Answer<Vec<(Matter, Answers)>> {
    Ok(g.get::<Option<GivenAnswers>>(at)?.map(|a| a.pairs).unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn places_belong_to_their_own_file() {
        let papers =
            vec![Same::new(Paper { id: "a".into(), pages: Some(2.), ..Default::default() }), Same::new(Paper { id: "b".into(), ..Default::default() })];
        let m =
            MatterOnPaper::Visit { visit: Box::new(super::super::paper::Visit { pages: vec![1., 2.], ..Default::default() }), nth: Some(vec![1., 2.]) }.into();
        assert_eq!(begins_on(&papers[0], &m, &papers), Some(1.1));
        assert_eq!(begins_on(&papers[1], &m, &papers), Some(0.2));
        let work = Entry::from(Work { papers: Some(vec!["a".into(), "b".into()]), ..Default::default() });
        assert_eq!(papers_in(&without(&work, &papers[..1])), ["b"]);
        assert!(without(&work, &papers).papers().is_none());
    }
    #[test]
    fn a_removed_visit_opens_its_reminder_and_an_unread_page_waits() {
        let at = Date(0);
        let car = crate::records::new_car("2020 Gem", Some(at)).into();
        let now = car_now(&car, &[], crate::format::Units::Us, Some("2026-01-01")).expect("test car");
        let paper = Same::new(Paper { pages: Some(2.), ..Default::default() });
        let about = About { today: "2026-01-01".into(), currency: "USD".into(), ..Default::default() };
        assert_eq!(open_again(1., &paper, &now, &about, at), Ok(vec![1.]));
        let facts = Facts::from(&Entry::from(Work::default()));
        assert_eq!(place_for(&facts, &[1., 0.], &paper, &now, &about, at), Ok(1.));
        let work = Work { at: at.iso(), jobs: vec!["oil".into()], on: "2026-01-01".into(), ..Default::default() };
        let todo = Todo { at: work.at.clone(), job: Some("oil".into()), done: Some(work.on.clone()), ..Default::default() };
        let reopened = reopened_by(&[work.into()], &[todo.into()]);
        assert!(matches!(&reopened[..],[Entry::Todo(t)] if t.done.is_none()));
    }
}

bridge! {
    "filePaper" => |g| say(file_paper(&g.get::<Vec<_>>(0)?, &g.get::<Vec<_>>(1)?, &g.get(2)?, &g.get(3)?, g.get(4)?, g.get::<Option<_>>(5)?.unwrap_or(true), &read_told(g,6)?)?),
    "fileNext" => |g| say(file_next(&g.get::<Vec<_>>(0)?, &g.get::<Vec<_>>(1)?, &g.get(2)?, &g.get(3)?, g.get(4)?, g.get::<Option<_>>(5)?.unwrap_or(true), &read_told(g,6)?)?),
    "fileAnew" => |g| say(file_anew(&g.get::<Vec<_>>(0)?, &g.get::<Vec<_>>(1)?, &g.get(2)?, &g.get(3)?, g.get::<Option<_>>(4)?.unwrap_or(true), g.get::<Option<Vec<_>>>(5)?.as_deref())?),
    "fileApart" => |g| say(file_apart(&g.get::<Vec<_>>(0)?, &g.get(1)?, &g.get(2)?)?),
    "without" => |g| say(without(&g.get(0)?, &g.get::<Vec<_>>(1)?)),
    "saidAbout" => |g| say_map(said_about(&g.get::<Vec<_>>(0)?, &g.get(1)?, &g.get(2)?)?),
    "isMain" => |g| say(is_main(&g.get(0)?)),
    "reopenedBy" => |g| say(reopened_by(&g.get::<Vec<_>>(0)?, &g.get::<Vec<_>>(1)?)),
    "openWithout" => |g| say(open_without(&g.get::<Vec<_>>(0)?, &g.get::<Vec<_>>(1)?, &g.get(2)?)),
    "laterThan" => |g| say(later_than(&g.get::<Vec<_>>(0)?)),
    "nowWith" => |g| say(now_with(&g.get(0)?, g.get(1)?, &g.get(2)?)?),
    "beginsOn" => |g| say(begins_on(&g.get(0)?, &g.get(1)?, &g.get::<Vec<_>>(2)?)),
    "waitingOn" => |g| say(waiting_on(&g.get(0)?, &g.get(1)?, &g.get(2)?, g.get(3)?)?),
    "openOn" => |g| say(open_on(&g.get(0)?, &g.get(1)?, &g.get(2)?, g.get(3)?)?),
    "openAgain" => |g| say(open_again(g.get(0)?, &g.get(1)?, &g.get(2)?, &g.get(3)?, g.get(4)?)?),
    "placeFor" => |g| say(place_for(&g.get(0)?, &g.get::<Vec<_>>(1)?, &g.get(2)?, &g.get(3)?, &g.get(4)?, g.get(5)?)?),
    "saidBy" => |g| say_number(said_by(&g.get(0)?, &g.get(1)?, &g.get(2)?, g.get(3)?)?),
    "fileSettled" => |g| say(file_settled(&g.get::<Vec<_>>(0)?, &g.get(1)?, &g.get(2)?, g.get(3)?)?),
    "stillAsks" => |g| say(still_asks(&g.get(0)?, &g.get(1)?, &g.get(2)?, g.get(3)?)?),
    "fileAnswered" => |g| say(file_answered(&g.get(0)?, &g.get(1)?, &g.get(2)?, g.get(3)?, g.get::<Option<_>>(4)?.as_ref())?),
    "withoutOpen" => |g| say(without_open(&g.get(0)?, g.get(1)?, g.get::<Option<_>>(2)?.unwrap_or(false))),
    "isAsMade" => |g| say(is_as_made(&g.get(0)?)),
    "caughtUp"=>|g|{let b:Became=g.get(0)?;say(caught_up(&b.said,b.there.as_ref(),&g.get(1)?)?)},
    "allPlaces"=>|g|{let mut all=vec![];for i in 0..g.len(){all.extend(g.get::<Vec<f64>>(i)?)}say(all_places(all))},
    "madeFrom"=>|g|{let ids=g.get::<Vec<Id>>(0)?;say(made_from_ids(ids.iter().map(|p|p.id.as_str()).collect(),&g.get::<Vec<_>>(1)?))},
}
