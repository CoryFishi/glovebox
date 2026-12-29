//! What nobody has filed yet and what wasn't clear on a paper, in words for Claude.
use crate::{
    answers::*,
    filled_in::{about_entry, app_entries, came_on, unsure_of},
    finding::key_of,
    garage::Found,
    papers::{keys_at, pages_text},
};
use glovebox_core::{
    days::format_on,
    for_claude::entry_line,
    js::text,
    now::CarNow,
    papers::{pieces::pieces_of, rows::rows_of, stack::stack_of},
    records::{Entry, Paper},
    same::Same,
    vin::without_vin,
};
use glovebox_files::papers::{Arrived, kind_of, size_text};
pub fn inbox_text(inbox: &[Arrived]) -> String {
    bullets("In the inbox, and not filed yet:", list_of(inbox, |f| format!("“{}” ({}, since {})", without_vin(&f.name), size_text(f.size), format_on(&f.on))))
}
/// What waits for one car. Empty if nothing does.
pub fn waiting_text(now: &Found) -> String {
    waiting_for(now, now.units)
}
pub fn waiting_for(now: &CarNow, units: glovebox_core::format::Units) -> String {
    let unclear = unclear_entries(now);
    let unseen = app_entries(now).filter(|e| !is_unclear(e)).count();
    let how_many = if unclear.is_empty() { count(unseen, "entry", "entries") } else { count(unseen, "more entry", "more entries") };
    paragraphs!(
        bullets("Papers without an entry:", list_of(&now.waiting, |p| paper_line(p, now))),
        bullets(
            "Entries with something that wasn’t clear on their paper:",
            list_of(&unclear, |e| format!("{} ({})", entry_line(e, now, units), about_entry(e, now)))
        ),
        when!(
            unseen > 0,
            format!(
                "The app has filled in {how_many} from papers that were clear. Nobody has looked {} over yet, and nobody has to.",
                if unseen > 1 { "them" } else { "it" }
            )
        )
    )
}
/// Whether the tank was full stands on no receipt, so that alone is no reason to ask.
pub fn unclear_entries(now: &CarNow) -> Vec<&Entry> {
    now.entries.iter().filter(|e| is_unclear(e)).collect()
}
fn is_unclear(entry: &Entry) -> bool {
    unsure_of(entry).iter().any(|s| s != "full")
}
/// '20261227T102900Z-paper: PDF “invoice.pdf”, 3 pages, since Dec 27, 2026; it begins with “QUICK LUBE / Invoice 20418”'
pub fn paper_line(p: &Same<Paper>, now: &CarNow) -> String {
    let n = pages_of(&stack_of(p, &now.papers)).len();
    let begins = first_words(p);
    let name = p.name.as_deref().filter(|s| !s.is_empty()).map(|name| format!(" “{}”", without_vin(name))).unwrap_or_default();
    join(
        [
            format!("{}: {}{name}{}, since {}", key_of(&p.id), kind_of(&p.type_), when!(n > 1, format!(", {n} pages")), came_on(p)),
            open_text(p),
            when!(!begins.is_empty(), format!("it begins with “{begins}”")),
        ],
        "; ",
    )
}
/// 'of its receipts, those on pages 3 and 5 have no entry yet (20261227T102900Z-paper#3, 20261227T102900Z-paper#5)'
pub fn open_text(p: &Paper) -> String {
    let open = p.open.as_deref().unwrap_or_default();
    let many = open.len() > 1;
    when!(
        !open.is_empty(),
        format!(
            "of its receipts, the {} on {} {} no entry yet ({})",
            if many { "ones" } else { "one" },
            pages_text(open),
            if many { "have" } else { "has" },
            keys_at(p, open).join(", ")
        )
    )
}
/// Every page of a paper with the file it is in. All photos of one invoice count as one paper.
pub fn pages_of(stack: &[Same<Paper>]) -> Vec<(&Same<Paper>, usize)> {
    stack.iter().flat_map(|p| (0..p.pages.unwrap_or(1.) as usize).map(move |page| (p, page))).collect()
}
fn first_words(p: &Paper) -> String {
    let pieces = pieces_of(p.read.as_deref()).into_iter().filter(|piece| piece.page == 0.).collect::<Vec<_>>();
    let words = without_vin(&rows_of(&pieces).iter().take(4).map(|r| r.text.replace('\t', " ")).collect::<Vec<_>>().join(" / "));
    if text::len(&words) > 80 { format!("{}…", text::slice(&words, 0, Some(80))) } else { words }
}
