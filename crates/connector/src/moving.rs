//! The tool for papers that need no entry or are with the wrong car.
use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![tool(
        "change_paper",
        "Keep a paper or move it to another car",
        "Keeps a paper that needs no entry, such as a warranty or an old estimate, so that nobody is asked about it again. Or moves a paper to the car it is really about, with the entries that Glovebox or Claude made from it. What the old car also has from a list, or had before the paper, stays there. A paper that gets an entry doesn’t need this, because the tools that write entries take it in papers. Returns what changed, with the new keys.",
        Changes,
        &["paper"],
        json!({
            "paper": described(words(1000), "The key of the paper, or the name of a file in the inbox"),
            "car": described(json!({"type": "string"}), "The car it is about, by its name or a part of it. If the paper is with another car, it moves."),
            "kept": described(json!({"type": "boolean"}), "true: it needs no entry. false: it waits for one again."),
            "owner_confirmed": owner_confirmed()
        }),
    )]
}

use crate::{
    answers::*,
    correcting::{check_whole, is_open_to_claude},
    filled_in::{about_entry, called_in, entries_from},
    finding::key_of,
    fuel::same_fill,
    garage::{Found, Tell, say},
    papers::{Meant, Taken, about_in, key_of_page, keys_at, known_by, meant_by, open_in, take},
    pen::Pen,
    settling::{reopen, settled_text},
};
use glovebox_core::{
    for_claude::entry_line,
    js::Date,
    now::CarNow,
    papers::{
        file_paper::{all_places, open_again},
        moving::{going_along, left_behind, open_there, work_lost},
        stack::stack_of,
        twins::{Read, twin_of},
    },
    records::{Entry, Kind, Paper, filled_in, happened_on, papers_in},
    same::Same,
};
use glovebox_files::{
    Done,
    papers::{file_of, read_file_at},
};
use std::collections::HashMap;
pub fn change_paper(a: &Args, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let (meant, page) = meant_by(a.s("paper"), &now.all)?;
    let kept = a.0["kept"].as_bool();
    let p = match meant {
        Meant::Paper(p) => p,
        Meant::File { path, from } => {
            let file = read_file_at(&path, from)?;
            if let Some(known) = known_by(&file, &now.all, Some(&now.car.id)) {
                return Err(format!(
                    "Nothing was changed, because this is a copy of a paper that is there already: {}.{}",
                    called_in(&known),
                    when!(file.from.is_some(), " delete_entry takes the copy out of the inbox.")
                )
                .into());
            }
            let paper = pen.keep(&file, |p| p.kept = kept.filter(|k| *k))?;
            return say(format!(
                "Saved as a paper of the {}. {}: {}",
                now.car.name,
                if kept == Some(true) { "It needs no entry" } else { "It waits for an entry" },
                called_in(&paper)
            ));
        }
    };
    let page = page.filter(|_| p.pages.unwrap_or(1.) > 1.);
    if p.car != now.car.id {
        if let Some(n) = page {
            return Err(format!(
                "Only the whole paper can move. If one receipt in it is about the {}, log it for that car with {} in papers, and it gets a copy.",
                now.car.name,
                key_of_page(&p, n)
            )
            .into());
        }
        return move_paper(&p, kept, a.yes("owner_confirmed"), now, pen);
    }
    let Some(kept) = kept else {
        return Err(format!("This paper is with the {}. Say in car which other one it is about, or in kept whether it needs an entry.", now.car.name).into());
    };
    if let Some(page) = page { keep_page(&p, page, kept, now, pen) } else { keep_paper(&p, kept, now, pen) }
}
/// All pages of it, if each has a photo of its own.
fn keep_paper(p: &Same<Paper>, kept: bool, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let stack = stack_of(p, &now.papers);
    let others = stack.iter().filter(|one| one.kept.unwrap_or_default() != kept).collect::<Vec<_>>();
    let waiting = now.waiting.iter().any(|w| stack.iter().any(|s| w.id == s.id));
    if others.is_empty() || waiting != kept {
        let why = if waiting {
            "waits for an entry already"
        } else if !entries_from(p, now).is_empty() {
            "has an entry"
        } else {
            "is kept without an entry already"
        };
        return say(format!("Nothing was changed, because this paper {why}: {}", called_in(p)));
    }
    for one in others {
        pen.paper(one, |p| p.kept = kept.then_some(true))?;
    }
    say(format!("{}: {}", if kept { "It needs no entry any more" } else { "It waits for an entry again" }, called_in(p)))
}
/// One of several receipts in a file. If two are on that page, both.
fn keep_page(p: &Same<Paper>, page: usize, kept: bool, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let about = about_in(now);
    let open = open_in(p, now, &about)?;
    let places = open.iter().copied().filter(|n| n.floor() as usize == page).collect::<Vec<_>>();
    if places.is_empty() == kept {
        return say(format!(
            "Nothing was changed, because page {} of this paper {}: {}",
            page + 1,
            if kept { "doesn’t wait for an entry" } else { "waits for an entry already" },
            called_in(p)
        ));
    }
    let changed = if kept {
        take(&Taken { paper: p.clone(), open, places, unused: entries_from(p, now).is_empty() }, pen)?
    } else {
        let places = all_places(open.into_iter().chain(open_again(page as f64, p, now, &about, Date::now())?));
        pen.paper(p, |one| {
            one.open = Some(places);
            one.kept = None;
        })?
    };
    let left = changed.open.unwrap_or_default();
    say(format!(
        "Page {} {}: {}. {}.",
        page + 1,
        if kept { "needs no entry any more" } else { "waits for an entry again" },
        called_in(p),
        if left.is_empty() { "Nothing in this file waits any more".into() } else { format!("Still without an entry: {}", keys_at(p, &left).join(", ")) }
    ))
}
fn move_paper(p: &Same<Paper>, kept: Option<bool>, confirmed: bool, now: &Found, pen: &mut Pen) -> Done<Tell> {
    let old = now.cars_now(&p.car)?;
    let along = going_along(p, &old.papers, &old.entries);
    expect_movable(&along.papers, &along.entries, &old, now)?;
    if !confirmed {
        for e in &along.entries {
            expect_fits(e, now)?;
        }
    }
    let about = about_in(now);
    let places = open_there(&along, &old, &about)?;
    let stays = left_behind(&along, &old, &about)?;
    let mut ids = HashMap::<String, String>::new();
    for one in &along.papers {
        let moved = pen.keep(&file_of(&now.all.root, one)?, |paper| {
            let name = paper.name.take();
            *paper = (**one).clone();
            if paper.name.is_none() {
                paper.name = name;
            }
            paper.open = places.get(&one.id).cloned();
            paper.with = one.with.as_ref().and_then(|id| ids.get(id)).cloned();
            if let Some(k) = kept {
                paper.kept = k.then_some(true);
            }
        })?;
        ids.insert(one.id.clone(), moved.id);
    }
    let mut moved = vec![];
    for e in along.entries.iter().rev() {
        moved.push(pen.add(e.kind(), elsewhere(e, &ids))?);
        pen.remove(e.clone().into())?;
    }
    moved.reverse();
    let mut others = old.entries.iter().filter(|e| !along.entries.contains(e) && !along.left.contains(e)).cloned().collect::<Vec<_>>();
    for stay in &stays {
        // No papers left means the field goes away, as do the details only those papers supplied.
        let mut changes = stay.changes.clone();
        changes.entry("papers").or_insert(Value::Null);
        for field in &stay.removed {
            changes.insert((*field).to_owned(), Value::Null);
        }
        others.push(pen.change(&stay.entry, Value::Object(changes))?);
    }
    let settled = reopen(&work_lost(&along, &stays), &others, &old, pen)?;
    for one in &along.papers {
        pen.remove(one.clone().into())?;
    }
    let left = stays.into_iter().map(|s| s.entry).collect::<Vec<_>>();
    let touched = along.entries.into_iter().chain(moved.iter().cloned()).chain(left.iter().cloned()).collect::<Vec<_>>();
    Ok(Box::new(move |before, after| {
        let is_moved = |p: &&Same<Paper>| ids.values().any(|id| id == &p.id);
        let papers = after.papers.iter().filter(is_moved).collect::<Vec<_>>();
        let mut lines = list_of(&papers, |p| format!("the paper {}", called_in(p)));
        lines.extend(list_of(&moved, |e| format!("{} ({})", line_of(e, after, after.units), about_entry(e, after))));
        let was = after.cars_now(&old.car.id)?;
        let waiting = after.waiting.iter().filter(is_moved).collect::<Vec<_>>();
        let keys = waiting.iter().flat_map(|p| p.open.as_ref().map_or_else(|| vec![key_of(&p.id).to_owned()], |places| keys_at(p, places))).collect::<Vec<_>>();
        Ok(paragraphs!(
            bullets(&format!("Moved from the {} to the {}. Everything has a new key now:", old.car.name, before.car.name), lines),
            bullets(
                &format!("This stays with the {}, because that log had it before the paper or has it from a list as well:", old.car.name),
                list_of(&left, |e| format!("{} (key {})", line_of(e, &was, after.units), key_of(e.id())))
            ),
            when!(
                !waiting.is_empty(),
                format!("Without an entry there: {}. Log what is on it for the {}, with this key in papers.", keys.join(", "), before.car.name)
            ),
            settled_text(&settled),
            effects_text(before, after, &touched)?
        ))
    }))
}
/// The problems it fixed stay with the old car.
fn elsewhere(e: &Entry, ids: &HashMap<String, String>) -> Value {
    let mut fields = filled_in(e);
    fields["papers"] = json!(papers_in(e).iter().map(|id| ids.get(id).unwrap_or(id)).collect::<Vec<_>>());
    if e.kind() == Kind::Note {
        fields["on"] = happened_on(e).into();
    }
    if e.kind() == Kind::Work {
        fields["fixes"] = Value::Null;
    }
    fields
}
fn expect_movable(papers: &[Same<Paper>], entries: &[Entry], old: &CarNow, now: &Found) -> Done<()> {
    if let Some(e) = entries.iter().find(|e| !is_open_to_claude(e, old)) {
        return Err(format!("Nothing was moved, because the owner wrote an entry that has this paper: {} (key {}). Only they can move that one, in Glovebox. If the paper doesn’t belong to it, take it off first with change_entry (clear: papers).",entry_line(e,old,now.units),key_of(e.id())).into());
    }
    // Whoever put a whole spreadsheet with the wrong car is faster in the app.
    if entries.len() > 60 {
        return Err(format!(
            "Nothing was moved, because {} came from this paper. Ask the owner to delete it in Glovebox and to add the file again on the page of the {}.",
            count(entries.len(), "entry", "entries"),
            now.car.name
        )
        .into());
    }
    if let Some(p) = now.papers.iter().find(|p| papers.iter().any(|o| o.hash == p.hash)) {
        return Err(format!(
            "Nothing was moved, because the {} has the same paper already: {}. If this one is only a copy, take it away with delete_entry.",
            now.car.name,
            called_in(p)
        )
        .into());
    }
    Ok(())
}
/// An entry that is right for one car can be wrong for another.
fn expect_fits(e: &Entry, now: &Found) -> Done<()> {
    let twin = match e {
        Entry::Work(w) => twin_of(&Read::from(&**w), None, &now.entries, &now.papers).map(Entry::from),
        Entry::Fuel(f) => same_fill(&f.on, f.liters, now),
        _ => None,
    };
    if let Some(twin) = twin {
        return Err(format!("Nothing was moved, because the {} has this already:\n- {} ({})\nIf it is the same, delete the entry of this paper with delete_entry, move the paper, and add it to that one with change_entry (papers). If the owner says that there were two, call this again with owner_confirmed.",now.car.name,entry_line(&twin,now,now.units),about_entry(&twin,now)).into());
    }
    if let Err(e) = check_whole(e, now, false, None) {
        let reason = e.to_string().replacen("Nothing was saved, because ", "The reason: ", 1);
        return Err(format!("Nothing was moved, because an entry from this paper doesn’t fit the {}. {reason} If the paper is about that car all the same, you can also delete the entry with delete_entry, move the paper, and log it there.",now.car.name).into());
    }
    Ok(())
}
