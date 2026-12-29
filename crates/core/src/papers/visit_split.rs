//! Which lines are about the same visit: a file can be one long invoice, or a whole stack of receipts from the glove box.

use super::{
    paper::{About, Row},
    rows::rows_of,
    same_page::as_seen,
    visit_day::{day_of, days_in},
    visit_lines::{Line, legibility, lines_of, says, shape_of},
    visit_money::{Kind, amounts_in},
    visit_number::number_of,
    visit_shop::shop_of,
};
use crate::sort::InOrder;
use crate::{
    js::{Re, num::number, text::len},
    records::Piece,
};
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, sync::LazyLock};

/// The pages of one visit.
#[derive(Debug, Default, Serialize, Deserialize)]
pub struct Pile {
    /// All of them, also those with nothing but small print.
    pub pages: Vec<f64>,
    /// What the others say.
    pub rows: Vec<Row>,
}

#[derive(Default)]
struct Page {
    rows: Vec<Row>,
    number: Option<String>,
    shop: Option<String>,
    day: Option<String>,
    mark: Option<Mark>,
    /// The first lines, and the days in them.
    head: Vec<String>,
    days: Vec<String>,
    /// The back of an invoice: terms from top to bottom, and no prices.
    is_terms: bool,
    /// It says that the next page belongs to it.
    goes_on: bool,
    /// The words of a title or a total: 'INVOICE', 'TOTAL'.
    is_whole: bool,
    /// It ends in the middle of a table, so its total has to be somewhere else.
    is_cut: bool,
    /// It begins in the middle of one, without saying whose it is.
    is_rest: bool,
    /// All of it could be read, so what isn't there was never on it.
    is_legible: bool,
}

/// 'Page 2 of 3'
#[derive(Clone, Copy)]
struct Mark {
    at: f64,
    of: Option<f64>,
}

/// The rows of each visit, in the order of its pages.
pub fn piles_of(rows: &[Row], about: &About) -> Vec<Pile> {
    let mut pages = indexmap::IndexMap::<_, Vec<Row>>::new();
    for row in rows {
        pages.entry(row.page.to_bits()).or_default().push(row.clone())
    }
    let mut sheets = vec![];
    for page in pages.into_values() {
        if !is_terms(&page)
            && let Some(halves) = halves_of(&page, about)
        {
            sheets.extend(halves)
        } else {
            sheets.push(page)
        }
    }
    if sheets.len() < 2 {
        return sheets.into_iter().map(|rows| Pile { pages: rows.first().map(|r| r.page).into_iter().collect(), rows }).collect();
    }
    let mut piles: Vec<Vec<Page>> = vec![];
    for sheet in sheets {
        let mut page = page_of(sheet, about);
        let Some(at) = pile_for(&page, &piles) else {
            piles.push(vec![page]);
            continue;
        };
        // A page without a number between the second and the third belongs to them.
        if is_next(front_of(&piles[at]), &page) {
            let later = piles.split_off(at + 1);
            piles[at].extend(later.into_iter().flatten());
        }
        if page.is_terms
            && let Some(mark) = piles[at].last().and_then(|p| p.mark)
        {
            page.mark = Some(mark)
        }
        piles[at].push(page)
    }
    piles
        .into_iter()
        .map(|mut pile| {
            in_order(&mut pile);
            let only_terms = pile.iter().all(|page| page.is_terms);
            let mut result = Pile::default();
            for page in pile {
                if let Some(first) = page.rows.first()
                    && !result.pages.contains(&first.page)
                {
                    result.pages.push(first.page)
                }
                if only_terms || !page.is_terms {
                    result.rows.extend(page.rows)
                }
            }
            result
        })
        .collect()
}

/// The last page of a pile that says something.
fn front_of(pile: &[Page]) -> Option<&Page> {
    pile.iter().rfind(|p| !p.is_terms)
}

fn pile_for(page: &Page, piles: &[Vec<Page>]) -> Option<usize> {
    let last = piles.last()?;
    if page.is_terms || last.iter().all(|p| p.is_terms) {
        return Some(piles.len() - 1);
    }
    piles
        .iter()
        .position(|pile| pile.iter().any(|one| have_same_number(one, page)))
        .or_else(|| follows(front_of(last), page).then_some(piles.len() - 1))
        .or_else(|| {
            (0..piles.len()).rfind(|&at| {
                let front = front_of(&piles[at]);
                is_next(front, page)
                    && front.is_some_and(|one| !is_other(one, page))
                    && piles[at + 1..].iter().all(|some| some.len() == 1 && some[0].mark.is_none() && some[0].number.is_none())
            })
        })
}

/// Somebody may have put the second page first.
fn in_order(pile: &mut [Page]) {
    if pile.iter().all(|p| p.mark.is_some()) {
        pile.order_by(|a, b| a.mark.map_or(0., |m| m.at).total_cmp(&b.mark.map_or(0., |m| m.at)))
    }
}
static GOES_ON: LazyLock<Re> = LazyLock::new(|| {
    says(&["continued on next page", "continued on page", "continued next page", "continues on", "see next page", "more on next page", "continued"])
});
static WHOLE: LazyLock<Re> =
    LazyLock::new(|| says(&["invoice", "receipt", "estimate", "repair order", "work order", "statement", "total", "grand total", "amount due", "balance due"]));
/// So many lines have the name of the shop, the day and the car.
const HEAD: usize = 14;
static LONG: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(?:[A-Za-z']{2,}[^A-Za-z]+){7}"##, ""));
/// Words of lawyers. A mechanic may use one or two of them.
static TERMS: LazyLock<Vec<Re>> = LazyLock::new(|| {
    [
        "warrant",
        "liab",
        "agree",
        "shall",
        "law",
        "damages",
        "hereby",
        "responsib",
        "pursuant",
        "arbitrat",
        "privacy",
        "consent",
        "rights",
        "obligat",
        "exclusive",
        "implied",
        "entitled",
        "consumer",
        "regulation",
    ]
    .into_iter()
    .map(|word| Re::new(format!(r"\b{word}"), "i"))
    .collect()
});

fn is_terms(rows: &[Row]) -> bool {
    if rows.len() < 20 {
        return false;
    }
    let written: Vec<_> = rows.iter().filter(|r| re!(r#"[A-Za-z]"#).test(&r.text)).collect();
    written.len() >= 20
        && written.iter().filter(|r| LONG.test(&r.text)).count() as f64 > 0.6 * written.len() as f64
        && !rows.iter().any(|r| re!(r#"\d\.\d\d(?!\d)|^\W*dear\b"#, "i").test(&r.text))
        && TERMS.iter().filter(|word| rows.iter().any(|r| word.test(&r.text))).nth(3).is_some()
}

fn page_of(rows: Vec<Row>, about: &About) -> Page {
    let lines = lines_of(&rows);
    let mark = mark_on(&lines);
    if is_terms(&rows) {
        return Page { rows, mark, is_legible: true, is_terms: true, ..Default::default() };
    }
    let all = days_in(&lines, about);
    let number = number_of(&lines).map(|n| n.value);
    let shop = shop_of(&lines, about).filter(|s| s.sure).map(|s| s.value);
    let day = day_of(&all, about, None).filter(|d| d.sure).map(|d| d.value);
    let amounts = amounts_in(&lines);
    let has_amount = |those: &[Line]| amounts.iter().any(|a| those.contains(&a.line));
    let mut days: Vec<_> = all.iter().filter(|d| d.line.at < HEAD).map(|d| d.value.clone()).collect();
    days.order();
    days.dedup();
    Page {
        head: rows.iter().take(HEAD).map(|r| plain(&r.text)).filter(|t| len(t) > 3).collect(),
        days,
        goes_on: lines.iter().rev().take(6).any(|l| GOES_ON.test(&l.shape)),
        is_whole: lines.iter().any(|l| WHOLE.test(&l.shape)),
        is_cut: has_amount(&lines[lines.len().saturating_sub(EDGE)..])
            && !amounts.iter().any(|a| matches!(a.kind, Kind::Total | Kind::Balance | Kind::Payment)),
        is_rest: has_amount(&lines[..EDGE.min(lines.len())]) && number.is_none() && shop.is_none() && day.is_none(),
        is_legible: lines.iter().all(|line| legibility(&super::visit_lines::place(line, 0, len(&line.text))) > 0.5),
        rows,
        number,
        shop,
        day,
        mark,
        is_terms: false,
    }
}

/// So many lines at the edge of a page tell whether a table goes on there.
const EDGE: usize = 3;

fn mark_on(lines: &[Line]) -> Option<Mark> {
    lines.iter().find_map(|line| {
        let found = re!(r#"\b(?:page|pg\.?|p\.)\W{0,3}(\d{1,2})\b(?: ?(?:of|\/) ?(\d{1,2})\b)?"#, "i")
            .exec(&line.digits)
            .or_else(|| re!(r#"^\W*(\d{1,2}) ?(?:of|\/) ?(\d{1,2})\W*$"#, "i").exec(&line.text))?;
        let at = number(found.or(1));
        (at > 0.).then(|| Mark { at, of: found.get(2).map(number) })
    })
}

fn plain(name: &str) -> String {
    as_seen(&re!(r#"[^A-Za-z\d]"#, "g").replace(name, ""))
}

fn different_shops(one: &Page, other: &Page) -> bool {
    one.shop.as_deref().zip(other.shop.as_deref()).is_some_and(|(a, b)| !a.is_empty() && !b.is_empty() && plain(a) != plain(b))
}

fn have_same_number(one: &Page, other: &Page) -> bool {
    let (Some(first), Some(second)) = (&one.number, &other.number) else { return false };
    let (a, b) = (plain(first), plain(second));
    let two = different_shops(one, other);
    let digits = re!(r#"\D"#, "g").replace(first, "");
    // Two shops can both be at number 3318. And a photo may have lost a letter: 'CVS301266' and 'CVCS301266'.
    (a == b && a.len() > 2 && !(two && a.len() < 6)) || (digits.len() > 4 && digits == re!(r#"\D"#, "g").replace(second, "") && !two)
}

/// Whether two pages can't be about the same visit.
fn is_other(one: &Page, other: &Page) -> bool {
    (one.number.is_some() && other.number.is_some())
        || different_shops(one, other)
        || one.day.as_deref().zip(other.day.as_deref()).is_some_and(|(a, b)| !a.is_empty() && !b.is_empty() && a != b)
}

/// 'Page 3 of 5' after 'Page 2 of 5'
fn is_next(one: Option<&Page>, other: &Page) -> bool {
    one.and_then(|p| p.mark).zip(other.mark).is_some_and(|(a, b)| b.at == a.at + 1. && (b.of.is_none() || a.of.is_none() || a.of == b.of))
}

/// Every page of a long invoice has the same day and the same car at the top. Another receipt from the same shop doesn't.
fn has_same_head(one: &Page, other: &Page) -> bool {
    let same = other.head.iter().filter(|line| one.head.contains(line)).count();
    same >= 8 && same as f64 > other.head.len() as f64 * 0.7 && !other.days.is_empty() && one.days == other.days
}

/// Whether a page goes on where the one before it ended, although it has no number.
fn follows(last: Option<&Page>, page: &Page) -> bool {
    let Some(last) = last else { return false };
    if is_other(last, page) || page.mark.is_some_and(|m| m.at == 1.) {
        return false;
    }
    if last.goes_on || (last.is_cut && page.is_rest) || (page.mark.is_some() && last.mark.is_none()) || is_next(Some(last), page) || has_same_head(last, page) {
        return true;
    }
    // The back of an invoice has nothing but small print.
    !page.is_whole && page.day.is_none() && page.shop.is_none() && page.is_legible
}

/// So many lines are a receipt, and not only a column of numbers.
const ENOUGH: usize = 8;
/// A receipt has pieces with words like these, however badly it was read.
static SUM: LazyLock<Re> = LazyLock::new(|| Re::new(r##"total|ttl|amount|amt|(?<!re)pa[ly]|charged|sale|purchase|cost"##, ""));
static AMOUNT: LazyLock<Re> = LazyLock::new(|| Re::new(r##"[\dOoIlSB][.,] ?[\dOoIlSB]{2}(?![\dA-Za-z])|\$ ?\d"##, ""));
static DATED: LazyLock<Re> =
    LazyLock::new(|| Re::new(r##"\d ?[/.-] ?[\dOoIl|SB]|\d{4}|(?<![a-z])(?:jan|feb|mar|apr|may|jun|jul|aug|sep|[o0]ct|n[o0]v|dec)"##, "i"));

/// Two receipts that lie next to each other on one page, if each has its own day and its own total.
fn halves_of(page: &[Row], about: &About) -> Option<[Vec<Row>; 2]> {
    let pieces: Vec<_> = page.iter().flat_map(|r| &r.pieces).collect();
    if pieces.len() < 2 * ENOUGH {
        return None;
    }
    let days: Vec<_> = pieces.iter().map(|p| DATED.test(&p.text)).collect();
    days.iter().filter(|&&b| b).nth(1)?;
    let sums: Vec<_> = pieces.iter().map(|p| SUM.test(&shape_of(&p.text))).collect();
    sums.iter().filter(|&&b| b).nth(1)?;
    let mut tried = HashSet::new();
    for lean in [0., 0.03, -0.03, 0.06, -0.06, 0.1, -0.1] {
        let mut off = 0.;
        while off < 0.24 {
            for at in [0.5 - off, 0.5 + off].into_iter().take(if off == 0. { 1 } else { 2 }) {
                let edge = |p: &Piece| at + lean * (p.y + p.height / 2. - 0.5);
                if pieces.iter().filter(|p| p.x < edge(p) - 0.004 && p.x + p.width > edge(p) + 0.004).nth(pieces.len() / 60).is_some() {
                    continue;
                }
                let left: Vec<_> = pieces.iter().map(|p| p.x + p.width / 2. < edge(p)).collect();
                if tried.contains(&left) {
                    continue;
                }
                let sides = [true, false].map(|side| (0..pieces.len()).filter(|&i| left[i] == side).collect::<Vec<_>>());
                tried.insert(left);
                if !sides.iter().all(|side| side.len() >= ENOUGH && side.iter().any(|&i| days[i]) && has_sum(&pieces, &sums, side)) {
                    continue;
                }
                // Putting the pieces into lines takes a while, so only those come here that can be receipts.
                let halves = sides.map(|side| rows_of(&side.iter().map(|&i| pieces[i].clone()).collect::<Vec<_>>()));
                if halves.iter().all(|rows| rows.len() >= ENOUGH && is_receipt(rows, about)) {
                    return Some(halves);
                }
            }
            off += 0.01;
        }
    }
    None
}

/// The words of a total have their amount behind them or to their right. In a table that was cut in two, it's on the other side.
fn has_sum(pieces: &[&Piece], sums: &[bool], side: &[usize]) -> bool {
    let middle = |p: &Piece| p.y + p.height / 2.;
    side.iter().any(|&i| {
        let amount = pieces[i];
        AMOUNT.test(&amount.text)
            && side.iter().any(|&j| {
                let piece = pieces[j];
                sums[j]
                    && (piece == amount
                        || (amount.x > piece.x + piece.width / 2. && (middle(amount) - middle(piece)).abs() < piece.height + 0.25 * (amount.x - piece.x)))
            })
    })
}

fn is_receipt(rows: &[Row], about: &About) -> bool {
    let lines = lines_of(rows);
    amounts_in(&lines).iter().any(|a| a.kind == Kind::Total && a.value > 0.) && day_of(&days_in(&lines, about), about, None).is_some()
}

bridge! {
    "pilesOf" => |given| say(piles_of(&given.get::<Vec<Row>>(0)?, &given.get(1)?)),
}
