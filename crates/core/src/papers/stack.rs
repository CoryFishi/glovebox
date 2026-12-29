//! Photos that belong together. An invoice of three pages is three photos, and whoever isn't happy with one takes another.
//! Nobody should have to tell Glovebox which is which.
use super::{
    made_out::{Known, Pieces},
    pages::{Page, belong_together, is_rest, is_retake, pages_in, strip_of},
    paper::About,
    pieces::{clearness_of, pieces_of},
    workbook::Sheet,
};
use crate::sort::InOrder;
use crate::{
    js::text::locale_compare,
    records::{Extra, Paper, Piece},
    same::Same,
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::collections::HashSet;

/// What was read in one file.
#[skip_serializing_none]
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct ReadIn {
    pub pages: f64,
    /// Each with the page it is on, counted from 0.
    pub pieces: Pieces,
    /// Only for a spreadsheet.
    pub sheets: Option<Vec<Sheet>>,
    #[serde(flatten)]
    pub extra: Extra,
}
pub fn read_in(paper: &Same<Paper>) -> Same<ReadIn> {
    thread_local! {static KNOWN:Known<Paper,Option<Same<ReadIn>>>=Known::default();}
    KNOWN.with(|known| {
        known.get(paper, || ReadIn { pages: paper.pages.unwrap_or(1.), pieces: pieces_of(paper.read.as_deref()).into(), ..ReadIn::default() }.into())
    })
}

/// So little is clear on all of them that another photo helps more than an answer.
pub fn are_blurred(files: &[Same<ReadIn>]) -> bool {
    !files.is_empty() && files.iter().all(|f| f.pieces.len() >= 5 && clearness_of(f.pieces.iter().map(|p| (p.text.as_str(), p.sure))) < 0.6)
}
/// The papers of one invoice, in the order of their pages. The paper can be any of them.
pub fn stack_of(paper: &Same<Paper>, papers: &[Same<Paper>]) -> Vec<Same<Paper>> {
    let first = papers.iter().find(|p| paper.with.as_ref() == Some(&p.id)).unwrap_or(paper);
    let mut stack = vec![first.clone()];
    stack.extend(papers.iter().filter(|p| p.with.as_ref() == Some(&first.id)).cloned());
    stack[1..].order_by(|a, b| locale_compare(&a.id, &b.id));
    stack
}
/// All pieces, with their pages counted through all of the files.
pub fn in_one_row(files: &[Same<ReadIn>]) -> Pieces {
    if let [file] = files {
        return file.pieces.clone();
    }
    let mut before = 0.;
    let mut pieces = vec![];
    for file in files {
        for piece in file.pieces.iter() {
            pieces.push(if before == 0. { piece.clone() } else { piece.with(|p| p.page += before) });
        }
        before += file.pages;
    }
    pieces.into()
}
fn first_of(file: &ReadIn) -> Same<Page> {
    pages_in(&file.pieces).into_iter().next().unwrap_or_else(|| Page::new(0., file.pieces.clone()).into())
}
/// The number of the invoice says that the next file is another page of it, so it doesn't matter when that comes in.
pub fn is_rest_of(last: &[Same<ReadIn>], next: &ReadIn, about: &About) -> bool {
    let page = first_of(next);
    last.iter().any(|file| is_rest(&first_of(file), &page, about))
}
/// The next photo shows another page of the same invoice: all of them in the order of their pages. None if it doesn't.
pub fn with_page(last: &[Same<ReadIn>], next: &Same<ReadIn>, about: &About) -> Option<Vec<Same<ReadIn>>> {
    let page = first_of(next);
    let pages = last.iter().map(|f| first_of(f)).collect::<Vec<_>>();
    if pages.iter().any(|p| p.mark().zip(page.mark()).is_some_and(|(a, b)| a.page == b.page)) || !pages.iter().any(|p| belong_together(p, &page, about)) {
        return None;
    }
    let first = if let Some(mark) = page.mark() {
        pages.iter().all(|p| p.mark().is_some_and(|m| m.page > mark.page))
    } else {
        pages.first()?.is_back(about) || strip_of(page.rows(), pages.first()?.rows()) > 0
    };
    let mut all = last.to_vec();
    all.insert(if first { 0 } else { last.len() }, next.clone());
    Some(all)
}
/// The next file shows a page that is in the stack already.
pub fn with_retake(last: &[Same<ReadIn>], next: &Same<ReadIn>, about: &About) -> Option<Vec<Same<ReadIn>>> {
    let pages = pages_in(&next.pieces);
    last.iter()
        .flat_map(|file| pages_in(&file.pieces))
        .any(|one| pages.iter().any(|p| is_retake(&one, p, about)))
        .then(|| last.iter().chain([next]).cloned().collect())
}
/// What is in the files of one invoice, without what is there twice. Pages are counted through all of them.
pub struct Once {
    pub pieces: Pieces,
    /// Pages that another photo shows better, each with the page of that one.
    pub again: Vec<(f64, f64)>,
}
pub fn only_once(files: &[Same<ReadIn>], about: &About) -> Once {
    let mut before = 0.;
    let mut pages = vec![];
    for file in files {
        for page in pages_in(&file.pieces) {
            pages.push((before + page.number, page.legible(), page))
        }
        before += file.pages;
    }
    let mut again = vec![];
    let mut best = pages.iter().collect::<Vec<_>>();
    best.order_by(|a, b| b.1.total_cmp(&a.1));
    for (i, &&(number, _, ref page)) in best.iter().enumerate() {
        // A poor photo often only looks like the second best.
        let mut better = None;
        for (n, _, other) in &best[..i] {
            if !is_retake(other, page, about) {
                continue;
            }
            if let Some((_, old)) = again.iter().find(|(a, _)| a == n) {
                better.get_or_insert(*old);
            } else {
                better = Some(*n);
                break;
            }
        }
        if let Some(n) = better {
            again.push((number, n))
        }
    }
    pages.retain(|(n, _, _)| !again.iter().any(|(a, _)| a == n));
    pages.order_by(|a, b| a.0.total_cmp(&b.0));
    let mut pieces = vec![];
    for (i, (n, _, page)) in pages.iter().enumerate() {
        let twice = if i == 0 { 0 } else { strip_of(pages[i - 1].2.rows(), page.rows()) };
        let those = page.rows().iter().take(twice).flat_map(|row| row.pieces.iter().map(place_of)).collect::<HashSet<_>>();
        pieces.extend(page.pieces.iter().filter(|p| !those.contains(&place_of(p))).map(|p| p.with(|piece| piece.page = *n)));
    }
    Once { pieces: pieces.into(), again }
}
fn place_of(piece: &Piece) -> (u64, u64, &str) {
    let bits = |n: f64| if n == 0. { 0 } else { n.to_bits() };
    (bits(piece.x), bits(piece.y), &piece.text)
}

#[cfg(test)]
mod tests {
    use super::super::pages::tests::invoice;
    use super::*;
    #[test]
    fn puts_the_first_page_before_the_second_and_keeps_retakes() {
        let file = |n| Same::new(ReadIn { pages: 1., pieces: invoice(n), ..ReadIn::default() });
        let how = About { today: "2026-01-01".into(), currency: "USD".into(), ..About::default() };
        let (one, two) = (file(1), file(2));
        let last = std::slice::from_ref(&two);
        assert!(is_rest_of(last, &one, &how));
        assert_eq!(with_page(last, &one, &how), Some(vec![one.clone(), two.clone()]));
        assert!(with_page(last, &two, &how).is_none());
        assert!(with_retake(last, &one, &how).is_none());
        assert_eq!(with_retake(last, &file(2), &how), Some(vec![two.clone(), two.clone()]));
    }
}
bridge! {
    "readIn"=>|given|say(read_in(&given.get(0)?)),
    "areBlurred"=>|given|say(are_blurred(&given.get::<Vec<_>>(0)?)),
    "stackOf"=>|given|say(stack_of(&given.get(0)?,&given.get::<Vec<_>>(1)?)),
    "inOneRow"=>|given|say(in_one_row(&given.get::<Vec<_>>(0)?)),
    "isRestOf"=>|given|say(is_rest_of(&given.get::<Vec<_>>(0)?,&given.get(1)?,&given.get(2)?)),
    "withPage"=>|given|say(with_page(&given.get::<Vec<_>>(0)?,&given.get(1)?,&given.get(2)?)),
    "withRetake"=>|given|say(with_retake(&given.get::<Vec<_>>(0)?,&given.get(1)?,&given.get(2)?)),
    "onlyOnce"=>|given|{
        let Once{pieces,again}=only_once(&given.get::<Vec<_>>(0)?,&given.get(1)?);
        Ok(serde_json::json!({"pieces":say(pieces)?,"again":say_map(again)?}))
    },
}
