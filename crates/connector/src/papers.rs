//! Which paper is meant, and what an entry needs from it.
use crate::{
    answers::unique,
    finding::key_of,
    garage::{Everything, Found},
    inputs::{Args, some},
    pen::Pen,
};
use glovebox_core::{
    days::may_be_same,
    js::{Date, text},
    now::CarNow,
    papers::{
        file_paper::{open_on, place_for},
        matters::about_for,
        paper::About,
        stack::stack_of,
    },
    re,
    records::{CarRecord, Entry, INBOX, Kind, Paper, cars_in, file_path, is_inbox, only, papers_in},
    same::Same,
    vin::without_vin,
    words::listed,
};
use glovebox_files::{
    Done,
    files::is_there,
    papers::{NewFile, file_of, read_file_at},
};
use serde_json::Value;
use std::path::{Component, Path, PathBuf};

/// A paper, or a file that isn't one yet. The page was said along with it, as in '20261227T102900Z-paper#3', but is counted from 0 here.
pub enum Meant {
    Paper(Same<Paper>),
    File { path: PathBuf, from: Option<String> },
}
pub fn meant_by(typed: &str, all: &Everything) -> Done<(Meant, Option<usize>)> {
    let wanted = text::trim(typed);
    if let Some(found) = named(wanted, all)? {
        return Ok((found, None));
    }
    let Some(parts) = re!(r"^(.+)#(\d{1,4})$", "s").exec(wanted) else { return Ok((at_path(wanted, all)?, None)) };
    let name = parts.or(1);
    let page = parts.or(2);
    let meant = match named(name, all)? {
        Some(m) => m,
        None => at_path(name, all)?,
    };
    let most = match &meant {
        Meant::Paper(p) => p.pages.unwrap_or(1.),
        _ => f64::INFINITY,
    };
    let n = page.parse::<usize>().unwrap_or_default();
    if n == 0 || n as f64 > most {
        let range = if most == 1. {
            "only one".into()
        } else if most.is_infinite() {
            "pages 1 to Infinity".into()
        } else {
            format!("pages 1 to {most}")
        };
        return Err(format!("This paper has no page {page}. It has {range}.").into());
    }
    Ok((meant, Some(n - 1)))
}
/// How the tools name one of the receipts in a file.
pub fn key_of_page(p: &Paper, page: usize) -> String {
    format!("{}#{}", key_of(&p.id), page + 1)
}
/// The pages with these places, which are as `open` of a paper says them.
fn pages_with(places: &[f64]) -> Vec<usize> {
    unique(places.iter().map(|p| p.floor() as usize))
}
/// Two receipts on one page have the same key.
pub fn keys_at(p: &Paper, places: &[f64]) -> Vec<String> {
    pages_with(places).into_iter().map(|page| key_of_page(p, page)).collect()
}
/// 'pages 3 and 5'
pub fn pages_text(places: &[f64]) -> String {
    let numbers = pages_with(places).iter().map(|n| (n + 1).to_string()).collect::<Vec<_>>();
    format!("page{} {}", if numbers.len() > 1 { "s" } else { "" }, listed(&numbers))
}
fn named(wanted: &str, all: &Everything) -> Done<Option<Meant>> {
    let papers = only::<Paper>(&all.records);
    let by_key = papers.iter().filter(|p| [key_of(&p.id), &p.id].contains(&wanted)).collect::<Vec<_>>();
    if by_key.len() > 1 {
        return Err(format!(
            "Several cars have a paper with this key. Use one of these instead: {}.",
            listed(&by_key.iter().map(|p| &p.id).collect::<Vec<_>>())
        )
        .into());
    }
    if let Some(p) = by_key.first() {
        return Ok(Some(Meant::Paper((*p).clone())));
    }
    let wanted_file = re!(r"^inbox[\\/]", "i").replace(wanted, "");
    if let Some(f) = all.inbox.iter().find(|f| is_named(&f.name, &wanted_file)) {
        return Ok(Some(Meant::File { path: all.root.join(INBOX).join(&f.name), from: Some(format!("{INBOX}/{}", f.name)) }));
    }
    let called = papers.into_iter().filter(|p| p.name.as_ref().is_some_and(|n| !n.is_empty() && is_named(n, wanted))).collect::<Vec<_>>();
    if called.len() > 1 {
        return Err(format!(
            "Several papers were called “{wanted}”. Use the key of the right one: {}.",
            listed(&called.iter().map(|p| key_of(&p.id)).collect::<Vec<_>>())
        )
        .into());
    }
    Ok(called.into_iter().next().map(Meant::Paper))
}
fn is_named(name: &str, wanted: &str) -> bool {
    name.to_lowercase() == wanted.to_lowercase() || without_vin(name).to_lowercase() == wanted.to_lowercase()
}

pub fn resolved(root: &Path, wanted: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for c in root.join(wanted).components() {
        match c {
            Component::ParentDir => {
                out.pop();
            }
            Component::CurDir => {}
            other => out.push(other),
        }
    }
    out
}
fn at_path(wanted: &str, all: &Everything) -> Done<Meant> {
    // Windows would sign in at any computer on the internet that a paper names here.
    if cfg!(windows) && re!(r"^[\\/]{2}").test(wanted) {
        return Err("Glovebox only takes files from this computer. Ask the owner to put it into the inbox.".into());
    }
    let path = resolved(&all.root, Path::new(wanted));
    let inside = path.strip_prefix(&all.root).ok();
    let mut parts = inside.into_iter().flat_map(Path::iter);
    let folder = parts.next().unwrap_or_default().to_string_lossy();
    if let Some(file) = parts.next() {
        if !is_inbox(&folder) {
            let stem = format!("{folder}/{}", re!(r"[^.]*$").replace(&file.to_string_lossy(), ""));
            if let Some(p) = only::<Paper>(&all.records).into_iter().find(|p| {
                let (dir, file) = file_path(&p.id);
                format!("{dir}/{}", file.trim_end_matches("json")) == stem
            }) {
                return Ok(Meant::Paper(p));
            }
        }
    } else if is_there(&path) {
        return Ok(Meant::File { path, from: None });
    }
    let names = all.inbox.iter().take(10).map(|f| format!("“{}”", without_vin(&f.name))).collect::<Vec<_>>();
    let inbox = if names.is_empty() {
        "The inbox is empty.".into()
    } else {
        format!("The inbox has {}{}.", listed(&names), when!(all.inbox.len() > names.len(), " and more"))
    };
    Err(format!(
        "There is no paper “{}”. {inbox}{}",
        without_vin(wanted),
        when!(!only::<Paper>(&all.records).is_empty(), " get_papers has the keys of the papers.")
    )
    .into())
}

/// A file in the inbox is about none of them yet, so any car will do.
pub fn car_with(car: Option<&str>, key: &str, all: &Everything) -> Option<String> {
    if let Some(c) = car.filter(|s| !s.is_empty()) {
        return Some(c.into());
    }
    let cars = all.records.iter().filter(|r| [key_of(r.id()), r.id()].contains(&text::trim(key))).filter_map(|r| r.car()).collect::<Vec<_>>();
    if !cars.is_empty() {
        // Every car has a plan, for example.
        return (cars.len() == 1).then(|| cars[0].into());
    }
    if let Ok((Meant::Paper(p), _)) = meant_by(key, all) {
        return Some(p.car.clone());
    }
    cars_in(&all.records).first().map(|c| c.id.clone())
}
pub fn car_of(p: &Paper, all: &Everything) -> Option<Same<CarRecord>> {
    only::<CarRecord>(&all.records).into_iter().find(|c| c.id == p.car)
}
/// The paper that a file was made into before. If it is about two cars, both have it.
pub fn known_by(file: &NewFile, all: &Everything, car: Option<&str>) -> Option<Same<Paper>> {
    let mut known = only::<Paper>(&all.records).into_iter().filter(|p| p.hash == file.hash);
    known.clone().find(|p| Some(p.car.as_str()) == car).or_else(|| known.next())
}

/// A paper for an entry, or a file that becomes one.
pub struct Behind {
    /// With its other pages, if each has a photo of its own. Empty if there is only the file.
    papers: Vec<Same<Paper>>,
    /// With papers, it is only a copy of those.
    file: Option<NewFile>,
    /// If a file has several receipts in it: the paper where this one waits for an entry, and where on it.
    open: Option<Taken>,
    /// Whether the page was named, so that nobody has to wonder which receipt it is.
    said: bool,
}
/// Some of the receipts that wait in a file.
pub struct Taken {
    pub paper: Same<Paper>,
    /// Where all of them wait, as `open` of the paper says it.
    pub open: Vec<f64>,
    pub places: Vec<f64>,
    /// No entry names the file.
    pub unused: bool,
}
/// How the app reads papers on this computer.
pub fn about_in(now: &Found) -> About {
    about_for(&now.all.records, now.units, &now.care.today, &crate::locale())
}
/// Where receipts wait in a file that has several. One that Claude has added doesn't say so itself.
pub fn open_in(p: &Same<Paper>, now: &CarNow, about: &About) -> Done<Vec<f64>> {
    let open = open_on(p, now, about, Date::now())?;
    Ok(if p.open.is_some() || open.len() > 1 { open } else { vec![] })
}
/// Writes nothing, so everything else can still be checked first.
pub fn papers_for(a: &Args, facts: &Value, now: &Found) -> Done<Vec<Behind>> {
    let mut found: Vec<Behind> = vec![];
    for typed in a.list("papers") {
        let (meant, page) = meant_by(&typed, &now.all)?;
        let (paper, file) = match meant {
            Meant::Paper(p) => (Some(p), None),
            Meant::File { path, from } => {
                let f = read_file_at(&path, from)?;
                (known_by(&f, &now.all, Some(&now.car.id)), Some(f))
            }
        };
        let next = if let Some(p) = paper { behind_of(p, file, page, facts, now)? } else { Behind { papers: vec![], file, open: None, said: false } };
        if let Some(same) = found.iter_mut().find(|other| {
            if let Some(first) = next.papers.first() {
                other.papers.first().is_some_and(|p| p.id == first.id)
            } else {
                other.file.as_ref().map(|f| &f.hash) == next.file.as_ref().map(|f| &f.hash)
            }
        }) {
            // One invoice can begin on a page that the app took for the next receipt.
            if let Some(mut open) = next.open {
                open.places = unique(same.open.take().into_iter().flat_map(|o| o.places).chain(open.places));
                same.open = Some(open);
            }
        } else {
            found.push(next);
        }
    }
    Ok(found)
}
fn behind_of(p: Same<Paper>, file: Option<NewFile>, page: Option<usize>, facts: &Value, now: &Found) -> Done<Behind> {
    let about = about_in(now);
    let other = p.car != now.car.id;
    let car = car_of(&p, &now.all);
    let its = now.cars_now(&p.car)?;
    let open = if other && car.is_none() { vec![] } else { open_in(&p, &its, &about)? };
    let places = open.iter().copied().filter(|v| page.is_none_or(|n| v.floor() as usize == n)).collect::<Vec<_>>();
    // Only a look at the file tells which one is meant.
    if !other && pages_with(&places).len() > 1 {
        return Err(format!(
            "This file has several receipts, and {} have no entry yet. Say which one this is about: {}.",
            pages_text(&places),
            keys_at(&p, &places).join(" or ")
        )
        .into());
    }
    if other && (page.is_none() || places.is_empty()) {
        let one = when!(!open.is_empty(), format!(" If only one receipt in it is, name its page: {}.", keys_at(&p, &open).join(" or ")));
        return Err(format!(
            "This paper is with the {} (key {}). If it is about the {}, move it with change_paper first.{one}",
            car.as_ref().map_or(&p.car, |c| &c.name),
            key_of(&p.id),
            now.car.name
        )
        .into());
    }
    let taken = if places.is_empty() {
        None
    } else {
        let facts = serde_json::from_value(facts.clone()).map_err(|_| "This doesn’t fit into the log, so nothing was saved. Please check the values.")?;
        // If two receipts wait on one page, only the one that the entry is about gets it.
        let place = place_for(&facts, &places, &p, &its, &about, Date::now())?;
        let unused = other && !now.all.records.iter().filter_map(|r| r.entry()).any(|e| papers_in(e).contains(&p.id));
        Some(Taken { paper: p.clone(), open, places: vec![place], unused })
    };
    // One of several receipts in a file can be about another car. Then that one gets a copy.
    if other {
        let mut copy = file_of(&now.all.root, &p)?;
        copy.from = None;
        return Ok(Behind { papers: vec![], file: Some(copy), open: taken, said: true });
    }
    Ok(Behind { papers: stack_of(&p, &now.papers), file, open: taken, said: page.is_some() })
}
/// Makes papers from the files, and gives back what an entry has to name.
pub fn keep_all(behind: &[Behind], pen: &mut Pen) -> Done<Option<Vec<String>>> {
    let mut ids = vec![];
    for b in behind {
        if let Some(open) = &b.open {
            take(open, pen)?;
        }
        if let Some(file) = &b.file {
            if b.papers.is_empty() {
                let kept = pen.keep(file, |p| {
                    if let Some(o) = &b.open {
                        let one = &o.paper;
                        p.pages = one.pages;
                        p.turned.clone_from(&one.turned);
                        p.read.clone_from(&one.read);
                        p.preview.clone_from(&one.preview);
                    }
                })?;
                ids.push(kept.id);
            } else if file.from.is_some() {
                pen.drop_file(&file.name)?;
            }
        }
        ids.extend(b.papers.iter().map(|p| p.id.clone()));
    }
    Ok(some(ids))
}
/// A file that no entry names would wait as a whole after the last of them, so it is just kept then.
pub fn take(t: &Taken, pen: &mut Pen) -> Done<Paper> {
    let left = some(t.open.iter().copied().filter(|v| !t.places.contains(v)).collect());
    pen.paper(&t.paper, |p| {
        if left.is_none() && t.unused {
            p.kept = Some(true);
        }
        p.open = left;
    })
}
/// 'It counts as the receipt on page 5 of its paper. Page 3 still has no entry (20261227T102900Z-paper#3).'
pub fn pages_left_text(behind: &[Behind], now: &Found) -> String {
    behind
        .iter()
        .filter_map(|b| b.open.as_ref())
        .map(|o| {
            let papers = only::<Paper>(&now.all.records);
            let left = papers.iter().find(|p| p.id == o.paper.id).and_then(|p| p.open.as_deref()).unwrap_or_default();
            let shared = pages_with(&o.places).iter().any(|n| left.iter().any(|p| p.floor() as usize == *n));
            format!(
                "It counts as {} on {} of its paper. {}",
                if shared { "one of the receipts" } else { "the receipt" },
                pages_text(&o.places),
                if left.is_empty() {
                    "Every receipt in that file has an entry now.".into()
                } else {
                    format!("Still without an entry: {}.", keys_at(&o.paper, left).join(", "))
                }
            )
        })
        .collect::<Vec<_>>()
        .join(" ")
}
/// What to do with a paper if its entry was in the log before.
pub fn attach_text(behind: &[Behind]) -> String {
    when!(!behind.is_empty(), "To add the paper to that entry, use change_entry (papers).")
}
/// A paper can list many visits, so one from another day doesn't count unless it is all that the app could make of it.
pub fn twin_from(behind: &[Behind], on: &str, now: &Found, kind: Kind) -> Option<Entry> {
    let unsaid = behind.iter().filter(|b| b.open.is_none() || !b.said).flat_map(|b| b.papers.iter().map(|p| &p.id)).collect::<Vec<_>>();
    let same = now.entries.iter().filter(|e| e.kind() == kind && papers_in(e).iter().any(|id| unsaid.contains(&id))).collect::<Vec<_>>();
    same.iter()
        .find(|e| may_be_same(e.on().unwrap_or_default(), on))
        .map(|e| (*e).clone())
        .or_else(|| (same.len() == 1 && !behind.iter().any(|b| b.open.is_some()) && same[0].auto().is_some()).then(|| same[0].clone()))
}
