//! For a paper that turns out to be about another car. The id of a record begins with its car, so everything gets a new one there.
use super::{
    file_paper::{Facts, all_places, begins_on, caught_up, file_next, is_as_made, is_main, later_than, now_with, open_on, open_without, said_about, said_by},
    filing::Answers,
    listed::known_as,
    matters::{Matter, MatterOnPaper, matters_in},
    paper::{About, Listed},
    pieces::clearness_of,
    reminders::settled_by,
    stack::{in_one_row, read_in, stack_of},
    twins::is_list,
};
use crate::sort::InOrder;
use crate::{
    js::{Date, text::locale_compare},
    now::CarNow,
    records::{Entry, GloveboxRecord, Kind, Paper, Work, Writer, came_in, changed, changed_entry, free_moment, happened_on, new_entry_of, only, papers_in},
    same::Same,
};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

use serde_json::{Value, json};
use std::collections::HashMap;
type Papers = [Same<Paper>];
type Answer<T> = Result<T, String>;
#[derive(Serialize, Deserialize)]
pub struct Bound {
    pub papers: Vec<Same<Paper>>,
    pub entries: Vec<Entry>,
}

/// The entries that have one of these papers.
fn entries_of(papers: &Papers, entries: &[Entry]) -> Vec<Entry> {
    entries.iter().filter(|e| papers.iter().any(|p| papers_in(e).contains(&p.id))).cloned().collect()
}
/// These papers and the other pages of theirs, one stack for each invoice.
fn stacks_of(those: &Papers, papers: &Papers) -> Vec<Vec<Same<Paper>>> {
    let mut first = vec![];
    for p in those {
        let head = stack_of(p, papers).remove(0);
        if !first.contains(&head) {
            first.push(head)
        }
    }
    first.iter().map(|p| stack_of(p, papers)).collect()
}
/// What has to go along: the other pages, what was made from them, and the other papers of that. The first page of an
/// invoice comes before the rest. A list that is mostly about other visits stays, and so does what it says about this one.
pub fn bound_to(paper: &Same<Paper>, papers: &Papers, entries: &[Entry]) -> Bound {
    // Other papers that go along have more of its visits on them, and those are no reason to take it with them.
    let mut staying: Vec<Same<Paper>> = vec![];
    let mut all = stack_of(paper, papers);
    loop {
        let its = entries_of(&all, entries);
        let others = papers
            .iter()
            .filter(|one| !all.contains(one) && !staying.contains(one) && its.iter().any(|e| papers_in(e).contains(&one.id)))
            .map(|one| stack_of(one, papers))
            .collect::<Vec<_>>();
        let mut more = vec![];
        for stack in others {
            let lines = entries_of(&stack, entries).into_iter().filter(is_main).collect::<Vec<_>>();
            if lines.iter().filter(|e| !its.contains(e)).count() * 2 > lines.len() && stack.iter().any(is_list) {
                staying.extend(stack)
            } else {
                more.extend(stack)
            }
        }
        if more.is_empty() {
            let stay = entries_of(&staying, entries);
            return Bound { papers: all, entries: its.into_iter().filter(|e| !stay.contains(e)).collect() };
        }
        for p in more {
            if !all.contains(&p) {
                all.push(p)
            }
        }
    }
}
#[derive(Serialize, Deserialize)]
pub struct Along {
    pub papers: Vec<Same<Paper>>,
    pub entries: Vec<Entry>,
    /// These only lose the papers, because the log had them before any of those came in, or has them from a list that stays.
    pub left: Vec<Entry>,
}
/// What somebody has written down so shortly before a paper is about the same as that.
const JUST: i64 = 10 * 60_000;
/// Whether the log had it before any of its papers.
fn was_there(e: &Entry, papers: &Papers) -> bool {
    !is_as_made(e) && papers.iter().all(|p| !papers_in(e).contains(&p.id) || came_in(e.id()).zip(came_in(&p.id)).is_some_and(|(a, b)| a.0 < b.0 - JUST))
}
pub fn going_along(paper: &Same<Paper>, papers: &Papers, entries: &[Entry]) -> Along {
    let bound = bound_to(paper, papers, &entries.iter().filter(|e| !was_there(e, papers)).cloned().collect::<Vec<_>>());
    let left = entries_of(&bound.papers, entries).into_iter().filter(|e| !bound.entries.contains(e)).collect();
    Along { papers: bound.papers, entries: bound.entries, left }
}
#[derive(Deserialize)]
pub struct Move {
    pub from: CarNow,
    pub to: CarNow,
    /// The record at the other car for each paper that goes along, by its old id.
    #[serde(deserialize_with = "paper_map")]
    pub papers: HashMap<String, Same<Paper>>,
    pub about: About,
}
fn paper_map<'de, D: serde::Deserializer<'de>>(d: D) -> Result<HashMap<String, Same<Paper>>, D::Error> {
    #[derive(Deserialize)]
    struct Pairs {
        #[serde(rename = "$map")]
        pairs: Vec<(String, Same<Paper>)>,
    }
    Ok(Pairs::deserialize(d)?.pairs.into_iter().collect())
}
/// What changes in both logs.
#[derive(Serialize)]
pub struct Moved {
    pub saved: Vec<GloveboxRecord>,
    pub gone: Vec<GloveboxRecord>,
}
pub fn moved_along(along: &Along, moving: &Move) -> Answer<Moved> {
    let Move { from, to, papers, about } = moving;
    let stays = left_behind(along, from, about)?;
    let left = stays.iter().map(Stays::changed).collect::<Answer<Vec<_>>>()?;
    let others = from.entries.iter().filter(|e| !along.entries.contains(e) && !along.left.contains(e)).chain(&left).cloned().collect::<Vec<_>>();
    let reopened = open_without(&work_lost(along, &stays), &others, from);
    let entries = entries_for(to, &along.entries, papers, about)?;
    let mut saved = IndexMap::new();
    for record in filed_there(along, &entries, moving)?.into_iter().chain(left.into_iter().chain(reopened).map(GloveboxRecord::Entry)) {
        saved.insert(record.id().to_owned(), record);
    }
    let gone = along.papers.iter().cloned().map(GloveboxRecord::Paper).chain(along.entries.iter().cloned().map(GloveboxRecord::Entry)).collect();
    Ok(Moved { saved: saved.into_values().collect(), gone })
}
/// The papers at the other car, and its log with them. What stays here is new there. Its papers are filed one by one,
/// because two receipts of one visit aren't pages of one invoice.
fn filed_there(along: &Along, entries: &[Entry], moving: &Move) -> Answer<Vec<GloveboxRecord>> {
    let Move { from, to, papers, about } = moving;
    let mut there = vec![];
    let mut was = HashMap::new();
    for paper in &along.papers {
        let copy = papers.get(&paper.id).ok_or_else(|| "Cannot read properties of undefined (reading 'id')".to_string())?;
        there.push(still_open(copy, to, &open_on(paper, from, about, Date::now())?, about)?);
        was.insert(&copy.id, paper);
    }
    let mut made = IndexMap::new();
    for r in there.iter().cloned().map(GloveboxRecord::Paper).chain(entries.iter().cloned().map(GloveboxRecord::Entry)) {
        made.insert(r.id().to_owned(), r);
    }
    let was_in = |those: &Papers, log: &[Entry]| entries_of(&those.iter().filter_map(|p| was.get(&p.id).copied().cloned()).collect::<Vec<_>>(), log);
    let known = |p: &Same<Paper>| to.papers.iter().any(|one| one.id == p.id);
    let clearness = |stack: &Papers| clearness_of(in_one_row(&stack.iter().map(read_in).collect::<Vec<_>>()).iter().map(|p| (p.text.as_str(), p.sure)));
    let mut now = now_with(to, made.values().cloned().collect(), about)?;
    // The others find the entry that the clearest one has made.
    let mut stacks = stacks_of(&there, &now.papers);
    stacks.order_by(|a, b| clearness(b).total_cmp(&clearness(a)));
    for stack in stacks {
        let stays = was_in(&stack, &along.left).into_iter().filter(is_main).collect::<Vec<_>>();
        let matters = if stays.is_empty() { vec![] } else { read_stack(&stack, about, to) };
        // The other car has dealt with the rest of it already.
        let all = !stack.iter().any(known) && !entries_of(&stack, entries).iter().any(is_main);
        let news = if all { matters.clone() } else { about_those(&stays, &matters, from)? };
        let changes = if !news.is_empty() {
            let filing = file_next(&news, &stack, &now, about, Date::now(), all, &told_by(&stays, &matters, from)?)?;
            filing.papers.into_iter().map(GloveboxRecord::Paper).chain(filing.entries.into_iter().map(GloveboxRecord::Entry)).collect::<Vec<_>>()
        } else {
            // Nothing on it is new to the other car, so nobody has to do anything about it.
            stack
                .iter()
                .filter(|p| {
                    !known(p)
                        && p.open.is_none()
                        && !was_in(std::slice::from_ref(p), &from.entries).is_empty()
                        && entries_of(std::slice::from_ref(p), &now.entries).is_empty()
                })
                .map(|p| GloveboxRecord::Paper(changed(&**p, |p| p.kept = Some(true), None).into()))
                .collect()
        };
        for record in &changes {
            made.insert(record.id().to_owned(), record.clone());
        }
        now = now_with(&now, changes, about)?;
    }
    Ok(made.into_values().collect())
}
fn read_stack(stack: &Papers, about: &About, now: &CarNow) -> Vec<Matter> {
    matters_in(&stack.iter().map(read_in).collect::<Vec<_>>(), about, std::slice::from_ref(now))
}
const BROUGHT: [&str; 6] = ["odometer", "cost", "shop", "title", "parts", "text"];
#[derive(Deserialize, Serialize)]
pub struct Stays {
    pub entry: Entry,
    pub changes: serde_json::Map<String, Value>,
    #[serde(skip)]
    pub removed: Vec<&'static str>,
}
impl Stays {
    fn changed(&self) -> Answer<Entry> {
        let mut fields = json!(self.entry);
        if let Some(fields) = fields.as_object_mut() {
            fields.shift_remove("papers");
            for &field in &self.removed {
                fields.shift_remove(field);
            }
            fields.extend(self.changes.clone());
        }
        let after = serde_json::from_value(fields).map_err(|e| e.to_string())?;
        Ok(changed_entry(&self.entry, |_| after, None))
    }
}
/// Whether its owner wrote it, even if that was just before its papers. What comes from a list has moments from before that too, a second for each line.
fn is_written(entry: &Entry, from: &CarNow) -> bool {
    if entry.auto().is_some() {
        return false;
    }
    from.papers.iter().all(|p| {
        if !papers_in(entry).contains(&p.id) {
            return true;
        }
        let back = if is_list(p) { 1000 * entries_of(std::slice::from_ref(p), &from.entries).len() as i64 } else { 0 };
        came_in(entry.id()).zip(came_in(&p.id)).is_some_and(|(a, b)| a.0 < b.0 - back)
    })
}
/// What stays with the old car loses the papers, and what only those have said about it. A spreadsheet doesn't tell any
/// more what it had said, and nobody can tell what was added to an entry that its owner wrote before.
pub fn left_behind(along: &Along, from: &CarNow, about: &About) -> Answer<Vec<Stays>> {
    if along.left.is_empty() {
        return Ok(vec![]);
    }
    let others = from.papers.iter().filter(|p| !along.papers.contains(p)).cloned().collect::<Vec<_>>();
    let mut log = from.clone();
    log.papers = along.papers.clone();
    let theirs = said_about(&along.left, &log, about)?;
    log.papers = others;
    let rest = said_about(&along.left, &log, about)?;
    let mut stays = vec![];
    for entry in &along.left {
        let names = papers_in(entry).iter().filter(|id| !along.papers.iter().any(|p| p.id == **id)).collect::<Vec<_>>();
        let mut changes = serde_json::Map::new();
        let mut removed = vec![];
        if !names.is_empty() {
            changes.insert("papers".into(), json!(names));
        }
        let unknown = is_written(entry, from)
            || was_there(entry, &from.papers)
            || log.papers.iter().any(|p| names.contains(&&p.id) && p.read.as_ref().is_none_or(Vec::is_empty));
        if !unknown && let (Entry::Work(w), Some(Entry::Work(said)), Some(Entry::Work(still))) = (entry, theirs.get(entry.id()), rest.get(entry.id())) {
            let (own, before, after) = (json!(w), json!(said), json!(still));
            for field in BROUGHT {
                if own.get(field).is_some() && own.get(field) == before.get(field) && before.get(field) != after.get(field) {
                    if let Some(value) = after.get(field) {
                        changes.insert(field.into(), value.clone());
                    } else {
                        removed.push(field)
                    }
                }
            }
            let jobs = w.jobs.iter().filter(|job| !said.jobs.contains(job) || still.jobs.contains(job)).collect::<Vec<_>>();
            changes.insert("jobs".into(), json!(jobs));
        }
        stays.push(Stays { entry: entry.clone(), changes, removed });
    }
    Ok(stays)
}
/// The work that isn't in the old log any more: all of what goes, and of what stays the jobs that only the papers had said.
pub fn work_lost(along: &Along, stays: &[Stays]) -> Vec<Entry> {
    let mut lost = only::<Work>(&along.entries).into_iter().map(Entry::Work).collect::<Vec<_>>();
    for one in stays {
        if let Entry::Work(w) = &one.entry
            && let Some(jobs) = one.changes.get("jobs").and_then(Value::as_array)
        {
            lost.push(Entry::Work(w.with(|w| {
                w.jobs.retain(|job| !jobs.iter().any(|v| v == job));
                w.fixes = None
            })));
        }
    }
    lost
}
/// Where receipts on these papers wait once those are with the other car, by the ids of the papers: where they did before,
/// and where one is whose entry stays. A paper that no entry goes along with waits as a whole, so it isn't in here.
pub fn open_there(along: &Along, from: &CarNow, about: &About) -> Answer<IndexMap<String, Vec<f64>>> {
    let mut result = IndexMap::new();
    for stack in stacks_of(&along.papers, &along.papers) {
        let stays = entries_of(&stack, &along.left).into_iter().filter(is_main).collect::<Vec<_>>();
        let matters = if stays.is_empty() { vec![] } else { about_those(&stays, &read_stack(&stack, about, from), from)? };
        for p in &stack {
            if p.open.is_none() && entries_of(std::slice::from_ref(p), &along.entries).is_empty() {
                continue;
            }
            let open = all_places(p.open.iter().flatten().copied().chain(matters.iter().filter_map(|m| begins_on(p, m, &stack))));
            if !open.is_empty() {
                result.insert(p.id.clone(), open);
            }
        }
    }
    Ok(result)
}
/// Where a receipt waits again once its entry is gone, by the ids of the papers. A paper that has no other entry waits as a
/// whole, so it is only in here if something on it waits already.
pub fn open_without_its(entry: &Entry, now: &CarNow, about: &About) -> Answer<IndexMap<String, Vec<f64>>> {
    let mut result = IndexMap::new();
    if !is_main(entry) {
        return Ok(result);
    }
    for p in now.papers.iter().filter(|p| papers_in(entry).contains(&p.id) && !is_list(p)) {
        let theirs = now.entries.iter().filter(|e| e.id() != entry.id() && is_main(e) && papers_in(e).contains(&p.id)).cloned().collect::<Vec<_>>();
        if theirs.is_empty() && p.open.is_none() {
            continue;
        }
        let stack = stack_of(p, &now.papers);
        let matters = read_stack(&stack, about, now);
        let still = about_those(&theirs, &matters, now)?;
        let places = about_those(std::slice::from_ref(entry), &matters, now)?
            .iter()
            .filter(|m| !still.contains(m))
            .filter_map(|m| begins_on(p, m, &stack))
            .collect::<Vec<_>>();
        if !places.is_empty() {
            result.insert(p.id.clone(), all_places(p.open.iter().flatten().copied().chain(places)));
        }
    }
    Ok(result)
}
/// What its owner had to say about a receipt before stands in the entry that stays.
fn told_by(left: &[Entry], matters: &[Matter], from: &CarNow) -> Answer<Vec<(Matter, Answers)>> {
    let mut works = left.iter().filter(|e| is_main(e)).collect::<Vec<_>>();
    works.order_by_key(|e| e.kind() == Kind::Work);
    let mut told = vec![];
    for e in works {
        if let Some(m) = mostly_of(e, matters, from)? {
            let answer = Answers { on: Some(happened_on(e)), done: Some(true), ..Default::default() };
            if let Some((_, before)) = told.iter_mut().find(|(one, _)| one == m) { *before = answer } else { told.push((m.clone(), answer)) }
        }
    }
    Ok(told)
}
/// The receipt on some papers that this entry has the most in common with.
fn mostly_of<'a>(entry: &Entry, matters: &'a [Matter], now: &CarNow) -> Answer<Option<&'a Matter>> {
    let facts = Facts::from(entry);
    let (mut best, mut top) = (None, 0.);
    for m in matters {
        let much = said_by(&facts, m, now, Date::now())?;
        if much > top {
            top = much;
            best = Some(m)
        }
    }
    Ok(best)
}
/// What on some papers these entries are about.
fn about_those(entries: &[Entry], matters: &[Matter], now: &CarNow) -> Answer<Vec<Matter>> {
    let best = entries.iter().map(|e| mostly_of(e, matters, now)).collect::<Answer<Vec<_>>>()?;
    let mut found = vec![];
    for m in matters {
        match &**m {
            MatterOnPaper::Visit { .. } => {
                if best.contains(&Some(m)) {
                    found.push(m.clone())
                }
            }
            MatterOnPaper::List { listed, name, left } => {
                let mut log = now.clone();
                log.entries = entries.to_vec();
                let listed = listed.iter().filter(|one| known_as(one, &log, &[]).is_some()).cloned().collect::<Vec<_>>();
                if !listed.is_empty() {
                    found.push(MatterOnPaper::List { listed, name: name.clone(), left: left.clone() }.into())
                }
            }
        }
    }
    Ok(found)
}
/// The other car can have had the same file before, with a receipt of its own on it. More is what waited on the one that comes.
fn still_open(paper: &Same<Paper>, to: &CarNow, more: &[f64], about: &About) -> Answer<Same<Paper>> {
    let Some(known) = to.papers.iter().find(|p| p.id == paper.id) else { return Ok(paper.clone()) };
    let open = open_on(known, to, about, Date::now())?;
    // One of several that wait as a whole may be filed now, and then the paper has to say where the others are.
    if more.is_empty() && (known.open.is_some() || open.len() < 2) {
        return Ok(known.clone());
    }
    Ok(changed(
        &**known,
        |p| {
            p.kept = None;
            p.open = Some(all_places(open.into_iter().chain(more.iter().copied())))
        },
        None,
    )
    .into())
}

/// What changes in the log of the other car. A visit that is in there already only gets the papers and what is new, unless its owner has had a hand in both.
fn entries_for(to: &CarNow, entries: &[Entry], papers: &HashMap<String, Same<Paper>>, about: &About) -> Answer<Vec<Entry>> {
    let mut made = IndexMap::<String, Entry>::new();
    let copies = copies_for(to, entries, papers)
        .into_iter()
        .map(|(copy, was)| {
            let twin = if is_as_made(&was) && was.by() == Some(Writer::Owner) {
                let behind = papers_in(&was).iter().filter_map(|id| papers.get(id).cloned()).collect::<Vec<_>>();
                known_as(&Listed::new(copy.clone(), Some(0.)), to, &behind)
            } else {
                None
            };
            (copy, was, twin)
        })
        .collect::<Vec<_>>();
    let said = said_about(&copies.iter().filter_map(|(_, _, twin)| twin.clone()).collect::<Vec<_>>(), to, about)?;
    for (copy, was, twin) in copies {
        let known = twin.as_ref().map(|t| made.get(t.id()).unwrap_or(t)).cloned();
        let after = if let Some(known) = &known {
            caught_up(said.get(known.id()).unwrap_or(known), Some(known), &copy)?.unwrap_or_else(|| known.clone())
        } else {
            copy
        };
        // Whoever has had a hand in it still has.
        if Some(&after) != twin.as_ref() {
            let record =
                if known.is_some() || is_as_made(&was) { after.clone() } else { changed_entry(&after, |e| e, Some(later_than(std::slice::from_ref(&after)))) };
            made.insert(after.id().to_owned(), record);
        }
        let Entry::Work(work) = after else { continue };
        let jobs = work.jobs.iter().filter(|job| !matches!(&known,Some(Entry::Work(w)) if w.jobs.contains(job))).cloned().collect::<Vec<_>>();
        for todo in settled_by(&work, &jobs, to) {
            made.entry(todo.id.clone()).or_insert(Entry::Todo(todo));
        }
    }
    Ok(made.into_values().collect())
}
/// Each entry as the other car gets it, with what it was.
fn copies_for(to: &CarNow, entries: &[Entry], papers: &HashMap<String, Same<Paper>>) -> Vec<(Entry, Entry)> {
    let mut made: Vec<(Entry, Entry)> = vec![];
    let mut sorted = entries.to_vec();
    sorted.order_by(|a, b| locale_compare(a.id(), b.id()));
    for entry in sorted {
        let ids = papers_in(&entry).iter().map(|id| papers.get(id).map_or_else(|| id.clone(), |p| p.id.clone())).collect();
        let filled = match &entry {
            // Without a day of its own, a note is from when it was written.
            Entry::Note(n) => Entry::Note(n.with(|n| n.on = Some(happened_on(&entry)))),
            // The problems it fixed stay with the old car.
            Entry::Work(w) => Entry::Work(w.with(|w| w.fixes = None)),
            _ => entry.clone(),
        }
        .with_papers(Some(ids));
        let taken = to.entries.iter().map(Entry::id).chain(made.iter().map(|(copy, _)| copy.id()));
        let at = free_moment(taken, entry.kind(), &to.car.id, came_in(entry.id()), 1);
        made.push((new_entry_of(&to.car.id, &filled, Some(at)), entry));
    }
    made
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        format::Units,
        now::car_now,
        records::{new_car, new_entry},
    };
    #[test]
    fn a_paper_leaves_the_owners_work_and_its_other_papers_behind() {
        let car = Same::new(new_car("2020 Gem", Some(Date(0))));
        let paper = Same::new(new_entry(&car.id, Paper { open: Some(vec![0.1]), ..Default::default() }, Some(Date(900_000))));
        let work = Entry::from(new_entry(
            &car.id,
            Work {
                on: "2024-02-01".into(),
                papers: Some(vec![paper.id.clone(), "other".into()]),
                jobs: vec!["oil".into(), "air-filter".into()],
                ..Default::default()
            },
            Some(Date(0)),
        ));
        let now = car_now(&car, &[GloveboxRecord::Paper(paper.clone()), GloveboxRecord::Entry(work.clone())], Units::Us, Some("2026-01-01")).expect("test car");
        let about = About { today: "2026-01-01".into(), currency: "USD".into(), ..Default::default() };
        let along = Along { papers: vec![paper.clone()], entries: vec![], left: vec![work.clone()] };
        let mut stays = left_behind(&along, &now, &about).expect("test paper");
        assert_eq!(stays[0].changes["papers"], json!(["other"]));
        assert_eq!(open_there(&along, &now, &about).expect("test paper")[&paper.id], vec![0.1]);
        assert!(open_without_its(&work, &now, &about).expect("test paper").is_empty());
        stays[0].changes.insert("jobs".into(), json!(["oil"]));
        assert!(matches!(&work_lost(&along,&stays)[..],[Entry::Work(w)] if w.jobs==["air-filter"]));
    }
}

bridge! {
    "boundTo" => |g| {let log:Bound=g.get(1)?;say(bound_to(&g.get(0)?,&log.papers,&log.entries))},
    "goingAlong" => |g| {let log:Bound=g.get(1)?;say(going_along(&g.get(0)?,&log.papers,&log.entries))},
    "movedAlong" => |g| say(moved_along(&g.get(0)?,&g.get(1)?)?),
    "leftBehind" => |g| say(left_behind(&g.get(0)?,&g.get(1)?,&g.get(2)?)?),
    "workLost" => |g| say(work_lost(&g.get(0)?,&g.get::<Vec<_>>(1)?)),
    "openThere" => |g| say_map(open_there(&g.get(0)?,&g.get(1)?,&g.get(2)?)?),
    "openWithoutIts" => |g| say_map(open_without_its(&g.get(0)?,&g.get(1)?,&g.get(2)?)?),
}
