use super::{
    fits::Known,
    naming::{numbers_for, says_what, supplies_in},
    supplies::{Supply, jobs_taking, supplies_for},
};
use crate::{
    js::text::trim,
    looks::Looks,
    models::Model,
    papers::visit_words::plain_of,
    records::{Entry, Work, only},
    same::Same,
};
use serde::{Deserialize, Serialize};
use std::cell::{OnceCell, RefCell};
/// What was put in last time, as whoever logged it wrote it down.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LastTime {
    pub work: Same<Work>,
    /// 'oil filter PF47'
    pub text: String,
    /// All that the entry says about parts, because nobody can tell which of it belongs to this one.
    pub is_whole: bool,
}
#[derive(Serialize)]
pub struct History {
    pub last: Option<LastTime>,
    /// The newest work that took one as well, if the log doesn't say which.
    pub silent: Option<Same<Work>>,
}
#[derive(Deserialize)]
pub struct Logged {
    pub entries: Vec<Entry>,
    pub looks: Looks,
    pub care: Known,
}
pub fn history_of(s: &Supply, entries: &[Entry], looks: &Looks, model: Option<&Model>) -> History {
    ReadLog::new(entries, looks, model).history(s)
}
/// The parts that jobs can be about, always or sometimes.
pub fn taken_by(jobs: &[String], looks: &Looks) -> Vec<String> {
    taking(jobs, &supplies_for(looks))
}
fn taking(jobs: &[String], supplies: &[&Supply]) -> Vec<String> {
    supplies.iter().filter(|s| jobs_taking(s).iter().any(|j| jobs.iter().any(|id| id == j))).map(|s| s.id.into()).collect()
}
fn parts_of(work: &Same<Work>, s: &Supply, read: &Read) -> Option<LastTime> {
    let own: Vec<_> = read.pieces.iter().filter(|p| p.names.iter().any(|n| n == s.id)).map(|p| p.text.as_str()).collect();
    let found = |text: String, is_whole| LastTime { work: work.clone(), text, is_whole };
    if !own.is_empty() {
        return Some(found(own.join(", "), false));
    }
    if s.jobs.iter().any(|j| work.jobs.iter().any(|id| id == j)) {
        let open: Vec<_> = read.pieces.iter().filter(|p| p.names.is_empty()).collect();
        let left = read.usual.iter().filter(|id| !read.pieces.iter().any(|p| p.names.iter().any(|n| n == *id))).count();
        // 'Mobil 1 0W-20, PH7317' after an oil change: only the filter is left for the second one.
        if let [one] = open.as_slice()
            && one.is_bare
            && left == 1
            && (read.pieces.len() == 1 || re!(r"\d").test(&one.text))
        {
            return Some(found(one.text.clone(), false));
        }
        if !open.is_empty() {
            return Some(found(work.parts.clone()?, read.pieces.len() > 1));
        }
    }
    if read.replaced.iter().any(|n| n == s.id) { Some(found(work.title.clone()?, false)) } else { None }
}
struct Piece {
    text: String,
    names: Vec<String>,
    /// It doesn't even say what kind of thing it is: 'STP SA9876'
    is_bare: bool,
}
/// What an entry says about parts.
struct Read {
    pieces: Vec<Piece>,
    /// What its jobs take every time.
    usual: Vec<&'static str>,
    /// 'New alternator' in the title says it without any parts.
    replaced: Vec<String>,
}
/// A page asks for many parts of one car. In a long log, reading every entry anew for each of them would take seconds.
pub struct ReadLog<'a> {
    works: Vec<(Same<Work>, OnceCell<Read>)>,
    /// A page asks for them again with every part and every entry of the log.
    supplies: Vec<&'static Supply>,
    model: Option<&'a Model>,
}
impl<'a> ReadLog<'a> {
    pub fn new(entries: &[Entry], looks: &Looks, model: Option<&'a Model>) -> Self {
        let works = only::<Work>(entries);
        let supplies = if works.is_empty() { vec![] } else { supplies_for(looks) };
        Self { works: works.into_iter().map(|w| (w, OnceCell::new())).collect(), supplies, model }
    }
    pub fn history(&self, s: &Supply) -> History {
        let mut silent = None;
        for (work, cached) in &self.works {
            let read = cached.get_or_init(|| read_in(work, &self.supplies, self.model));
            if let Some(last) = parts_of(work, s, read) {
                return History { last: Some(last), silent };
            }
            if silent.is_none() && s.jobs.iter().any(|j| work.jobs.iter().any(|id| id == j)) {
                silent = Some(work.clone())
            }
        }
        History { last: None, silent }
    }
}
fn read_in(work: &Work, supplies: &[&Supply], model: Option<&Model>) -> Read {
    let title = work.title.as_deref().unwrap_or_default();
    let parts = work.parts.as_deref().unwrap_or_default();
    let replace = !title.is_empty() && re!(r"\breplace\b").test(&plain_of(title).text);
    if parts.is_empty() && !replace {
        return Read { pieces: vec![], usual: vec![], replaced: vec![] };
    }
    let numbers = numbers_for(model);
    let taken = taking(&work.jobs, supplies);
    let pieces = pieces_of(parts)
        .into_iter()
        .map(|text| {
            let names = supplies_in(&text, &taken, numbers, &[]);
            Piece { is_bare: names.is_empty() && !says_what(&text, numbers), text, names }
        })
        .collect();
    let usual = supplies.iter().filter(|s| s.jobs.iter().any(|j| work.jobs.iter().any(|id| id == j))).map(|s| s.id).collect();
    let replaced = if replace { supplies_in(title, &taken, numbers, &[]) } else { vec![] };
    Read { pieces, usual, replaced }
}
/// 'Mobil 1 0W-20, 5 qt; oil filter PF47' are two things.
pub fn pieces_of(parts: &str) -> Vec<String> {
    let mut pieces: Vec<String> = vec![];
    // Between semicolons, a comma belongs to the thing itself: 'Brake rotor, front BD126153, 2'.
    let all = if re!(r"[;\n]").test(parts) { re!(r"[;\n]") } else { re!(r",(?!\d)") };
    // '5 qt', '24 in', and '5 qt 383921' with the store's own number for it.
    let amount = re!(
        r#"^(?:about |up to |ca\.? )?\d[\d.,/]*[ -]?(?:x|pcs?|pieces?|packs?|qts?|quarts?|gal(?:lon)?s?|l|liters?|litres?|ml|oz|pints?|bottles?|cans?|jugs?|in|inch(?:es)?|["”″]|mm|ft|lbs?|months?|years?)?\.?(?: #?\d{4,})?$"#,
        "i"
    );
    let side = re!(r"^(?:(?:front|rear|left|right|driver|passenger|upper|lower|inner|outer|side|both|and|pair|set)(?:['’]s)?[ -]?)+$", "i");
    for piece in all.split(parts).into_iter().map(trim).filter(|p| !p.is_empty()) {
        if let Some(last) = pieces.last_mut()
            && (amount.test(piece) || side.test(piece))
        {
            last.push_str(", ");
            last.push_str(piece)
        } else {
            pieces.push(piece.into())
        }
    }
    pieces
}
#[derive(Deserialize)]
struct Drawn {
    looks: Looks,
}
struct LastLog {
    works: Vec<Same<Work>>,
    looks: Looks,
    read: ReadLog<'static>,
}
thread_local! {
    static LAST_LOG: RefCell<Option<LastLog>> = const { RefCell::new(None) };
}
/// The page asks for one part after the other, always with the same log.
fn history_in(s: &Supply, now: Logged) -> History {
    let works = only::<Work>(&now.entries);
    LAST_LOG.with_borrow_mut(|last| {
        let is_known = |last: &LastLog| {
            last.looks == now.looks
                && last.read.model.map(std::ptr::from_ref) == now.care.model.map(std::ptr::from_ref)
                && last.works.len() == works.len()
                && last.works.iter().zip(&works).all(|(a, b)| a.is(b))
        };
        if !last.as_ref().is_some_and(is_known) {
            let read = ReadLog::new(&now.entries, &now.looks, now.care.model);
            *last = Some(LastLog { works, looks: now.looks, read });
        }
        last.as_ref().map(|last| last.read.history(s)).unwrap_or(History { last: None, silent: None })
    })
}
bridge! {
"historyOf"=>|g|{let now=g.get::<Logged>(1)?;say(history_in(g.get(0)?,now))},
"takenBy"=>|g|say(taken_by(&g.get::<Vec<_>>(0)?,&g.get::<Drawn>(1)?.looks)),
"piecesOf"=>|g|say(pieces_of(&g.get::<String>(0)?)),
}
