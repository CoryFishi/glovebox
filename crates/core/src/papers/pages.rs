//! What tells that two photos belong together. Whoever empties a glove box takes one receipt after the other, often from the
//! same shop, so that they look alike or come in a row says nothing.

use super::{
    made_out::{Known, Pieces, Rows, history_on, rows_in, visits_on},
    paper::{About, Row, Said, Visit, VisitKind},
    pieces::clearness_of,
    same_page::{Placed, as_seen, is_next_to, is_same_page},
};
use crate::{
    js::{num::number, text::len},
    records::Piece,
    same::Same,
    words::letters_of,
};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    sync::OnceLock,
};

/// One page, made out as far as somebody asks for it, because that takes a while.
#[derive(Debug, Serialize, Deserialize)]
pub struct Page {
    pub number: f64,
    pub pieces: Pieces,
    #[serde(skip)]
    read: Same<OnPage>,
}
#[derive(Default, Debug)]
struct OnPage {
    rows: OnceLock<Rows>,
    placed: OnceLock<Vec<Placed>>,
    mark: OnceLock<Option<Mark>>,
}
#[derive(Debug, Clone, Copy)]
pub struct Mark {
    pub page: f64,
    pub of: Option<f64>,
}

impl Page {
    pub fn new(number: f64, pieces: Pieces) -> Self {
        Self { number, pieces, read: Same::default() }
    }
    pub fn rows(&self) -> &Rows {
        self.read.rows.get_or_init(|| {
            if self.number == 0. { rows_in(&self.pieces) } else { rows_in(&self.pieces.iter().map(|p| p.with(|p| p.page = 0.)).collect::<Vec<_>>().into()) }
        })
    }
    pub fn visit(&self, about: &About) -> Option<Visit> {
        self.visits(about).first().cloned()
    }
    /// Two receipts can lie next to each other.
    pub fn visits(&self, about: &About) -> Same<Vec<Visit>> {
        visits_on(self.rows(), about)
    }
    /// It has many days, numbers and sums, and none of them is that of the paper.
    pub fn is_history(&self, about: &About) -> bool {
        history_on(self.rows(), about).as_ref().is_some_and(|h| h.entries.len() > 1)
    }
    pub fn words(&self) -> impl ExactSizeIterator<Item = &str> {
        self.placed().iter().map(|one| one.word.as_str())
    }
    pub fn placed(&self) -> &[Placed] {
        self.read.placed.get_or_init(|| {
            self.pieces
                .iter()
                .flat_map(|p| {
                    let length = len(&p.text) as f64;
                    words_in(&p.text).map(move |(word, middle)| Placed {
                        word,
                        x: p.x + p.width * middle / length,
                        y: p.y + p.height / 2.,
                        sure: p.sure.unwrap_or(1.),
                    })
                })
                .collect()
        })
    }
    /// How much could be read.
    pub fn legible(&self) -> f64 {
        self.pieces.iter().map(|p| len(&p.text) as f64 * p.sure.unwrap_or(1.)).sum()
    }
    pub fn clearness(&self) -> f64 {
        clearness_of(self.pieces.iter().map(|p| (p.text.as_str(), p.sure)))
    }
    /// 'Page 2 of 3'
    pub fn mark(&self) -> Option<Mark> {
        *self.read.mark.get_or_init(|| {
            self.pieces.iter().find_map(|p| {
                let found = re!(r"\b(?:page|pg)\W{0,3}(\d{1,2})\b(?:\s*(?:of|\/)\s*(\d{1,2})\b)?", "i")
                    .exec(&p.text)
                    .or_else(|| re!(r"^\W*(\d{1,2}) of (\d{1,2})\W*$", "i").exec(&p.text))?;
                let page = number(found.or(1));
                (page > 0.).then(|| Mark { page, of: found.get(2).map(number) })
            })
        })
    }
    pub fn goes_on(&self) -> bool {
        self.mark().is_some_and(|m| m.page < m.of.unwrap_or(0.))
            || self
                .pieces
                .iter()
                .any(|p| re!(r"\bcontinue[ds]? (?:on|next|over)\b|\bsee (?:next page|reverse|other side|back)\b|\bmore on next page\b", "i").test(&p.text))
    }
    /// The back of an invoice has nothing but small print.
    pub fn is_back(&self, about: &About) -> bool {
        let legal = re!(
            r"^(?:terms|conditions|warrant(?:y|ies|s|ed)|liab(?:le|ility)|lien|authori[sz]\w+|agree\w*|disclaim\w*|implied|expressly?|consequential|incidental|hereby|merchantability|purchaser|undersigned|responsible|void|arbitration|attorney\w*)$"
        );
        if self.words().len() < 40 || self.words().filter(|word| legal.test(word)).collect::<HashSet<_>>().len() < 4 {
            return false;
        }
        self.visits(about).first().is_none_or(|v| v.on.is_none() && v.number.is_none() && v.cost.is_none() && v.odometer.is_none() && v.vin_end.is_none())
    }
}

/// The pages of a file that have something on them. Whatever comes in is compared with every paper, so what was made out once is kept.
pub fn pages_in(pieces: &Pieces) -> Vec<Same<Page>> {
    thread_local! {static KNOWN: Known<Vec<Piece>,Option<Vec<Same<Page>>>>=Known::default();}
    // A single page keeps the pieces as they are, because whatever was made out of the file goes for the page too.
    if let Some(first) = pieces.first()
        && pieces.iter().all(|one| one.page == first.page)
    {
        thread_local! {static SINGLE: Known<Vec<Piece>, Option<Same<OnPage>>> = Known::default();}
        let read = SINGLE.with(|known| known.get(pieces, Same::default));
        return vec![Page { number: first.page, pieces: pieces.clone(), read }.into()];
    }
    KNOWN.with(|known| known.get(pieces, || groups(pieces).into_iter().map(|(n, its)| Page::new(n, its.into()).into()).collect()))
}
pub(super) fn groups(pieces: &[Piece]) -> Vec<(f64, Vec<Piece>)> {
    let mut groups = IndexMap::<_, Vec<Piece>>::new();
    for p in pieces {
        groups.entry(p.page.to_bits()).or_default().push(p.clone())
    }
    groups.into_iter().map(|(n, its)| (f64::from_bits(n), its)).collect()
}

/// Each with the place of its middle in the text.
fn words_in(text: &str) -> impl Iterator<Item = (String, f64)> + '_ {
    let mut end = 0;
    let mut index = 0;
    re!(r"[\p{L}\d]+(?:[.,:/-][\p{L}\d]+)*", "gu").all(text).filter_map(move |found| {
        let word = found.all();
        let size = len(word);
        if size <= 2 {
            return None;
        }
        index += len(&text[end..found.start()]);
        end = found.start();
        Some((word.to_lowercase(), index as f64 + size as f64 / 2.))
    })
}

/// None if one of them wasn't clear.
fn compared<T: PartialEq>(a: Option<&Said<T>>, b: Option<&Said<T>>) -> Option<bool> {
    Some(a.filter(|s| s.sure)?.value == b.filter(|s| s.sure)?.value)
}
/// The same letters are the same shop, however clear they are.
fn of_one_shop(a: &Visit, b: &Visit) -> Option<bool> {
    if let (Some(a), Some(b)) = (&a.shop, &b.shop)
        && letters_of(&a.value) == letters_of(&b.value)
    {
        return Some(true);
    }
    compared(a.shop.as_ref(), b.shop.as_ref())
}
/// A letter in it may have been taken for another one.
fn number_in(v: &Visit) -> Option<Said<String>> {
    v.number.as_ref().map(|s| Said::new(as_seen(&s.value), vec![], s.sure))
}
/// Below this, a photo was hard to read, and can be taken for anything.
const CLEAR: f64 = 0.85;

/// Whether both show the same page.
pub fn is_retake(one: &Page, other: &Page, about: &About) -> bool {
    if matches!((one.mark(),other.mark()),(Some(a),Some(b)) if a.page!=b.page) || !is_same_page(one.placed(), other.placed()) {
        return false;
    }
    let (mine, theirs) = (one.visits(about), other.visits(about));
    // A photo of two receipts next to each other isn't one of either of them.
    let (more, page) = if mine.len() > theirs.len() { (&mine, other) } else { (&theirs, one) };
    if mine.len() != theirs.len() && !more.iter().all(|v| is_on(v, page)) {
        return false;
    }
    let clear = one.clearness().min(other.clearness()) > CLEAR;
    let empty = Visit::default();
    (0..mine.len().min(theirs.len()).max(1)).all(|i| may_be_one(mine.get(i).unwrap_or(&empty), theirs.get(i).unwrap_or(&empty), clear))
}

/// Whether most of what tells this receipt from others stands on that page too.
fn is_on(v: &Visit, page: &Page) -> bool {
    let facts = [v.on.as_ref().map(|s| &s.from), v.number.as_ref().map(|s| &s.from), v.odometer.as_ref().map(|s| &s.from), v.cost.as_ref().map(|s| &s.from)]
        .into_iter()
        .flatten()
        .map(|pieces| digits_of(pieces))
        .filter(|d| !d.is_empty())
        .collect::<Vec<_>>();
    let digits = digits_of(&page.pieces);
    facts.iter().filter(|d| digits.contains(d.as_str())).count() * 2 > facts.len()
}
fn digits_of(pieces: &[Piece]) -> String {
    pieces.iter().flat_map(|p| p.text.chars().filter(char::is_ascii_digit)).collect()
}

/// Whether nothing speaks against it that both are the same receipt.
fn may_be_one(a: &Visit, b: &Visit, clear: bool) -> bool {
    // An estimate and its invoice can have every line in common.
    if (a.is == VisitKind::Estimate) != (b.is == VisitKind::Estimate) && clear {
        return false;
    }
    // A car wash prints nothing but the day, and costs the same every time.
    fn fact<T: PartialEq>(a: &Option<Said<T>>, b: &Option<Said<T>>) -> (Option<bool>, Option<bool>) {
        (compared(a.as_ref(), b.as_ref()), a.as_ref().zip(b.as_ref()).map(|(x, y)| x.value == y.value))
    }
    let on = fact(&a.on, &b.on);
    let number = fact(&number_in(a), &number_in(b));
    let odo = fact(&a.odometer, &b.odometer);
    let cost = fact(&a.cost, &b.cost);
    if on.0 == Some(false) && number.1 != Some(true) && odo.1 != Some(true) {
        return false;
    }
    // A shop can write two invoices for one day, and only the number and the sum tell them apart. For two cars, the sum is often the same.
    if number.0 == Some(false)
        && (cost.0 != Some(true) || (clear && a.number.as_ref().zip(b.number.as_ref()).is_some_and(|(x, y)| is_next_to(&x.value, &y.value))))
    {
        return false;
    }
    // Both of them are hardly wrong at once, however blurred it is.
    if number.1 == Some(false) && cost.1 == Some(false) {
        return false;
    }
    let facts = [on, number, odo, fact(&a.vin_end, &b.vin_end), cost];
    // One of them can be read wrong. The next visit differs in more than that.
    if facts.iter().filter(|f| f.0 == Some(false)).count() > 1 {
        return false;
    }
    // On a blurred photo nothing is sure, but hardly all of it is wrong.
    facts.iter().filter(|f| f.1.is_some()).count() < 3 || facts.iter().any(|f| f.1 == Some(true))
}

/// Whether both are pages of the same invoice, or of the same history.
pub fn belong_together(one: &Page, other: &Page, about: &About) -> bool {
    let (mark, next) = (one.mark(), other.mark());
    if let (Some(m), Some(n)) = (mark, next)
        && (m.page == n.page || m.of.or(n.of) != n.of.or(m.of) || m.page.max(n.page) > m.of.or(n.of).unwrap_or(f64::INFINITY))
    {
        return false;
    }
    let shared = shared_by(one, other);
    let both = mark.is_some() && next.is_some();
    let strip = !both && (strip_of(one.rows(), other.rows()) > 0 || strip_of(other.rows(), one.rows()) > 0);
    let back = one.is_back(about) != other.is_back(about);
    let marked = both || one.goes_on() || other.goes_on() || mark.or(next).is_some_and(|m| m.page > 1.);
    // Making out both pages takes long, and most photos have nothing in common. The number of a small shop is too short to be among these.
    if shared.is_empty() && !strip && !back && !marked {
        return false;
    }
    let (mine, theirs) = (one.visits(about), other.visits(about));
    let empty = Visit::default();
    let (a, b) = (mine.first().unwrap_or(&empty), theirs.first().unwrap_or(&empty));
    let same_car = compared(a.vin_end.as_ref(), b.vin_end.as_ref());
    // A photo of two receipts next to each other is no page of one of them.
    if same_car == Some(false) || mine.len() > 1 || theirs.len() > 1 {
        return false;
    }
    let same_shop = of_one_shop(a, b);
    let histories = [one, other].iter().filter(|p| p.is_history(about)).count();
    if histories > 0 {
        return strip || (histories > 1 && marked && same_car == Some(true) && same_shop == Some(true));
    }
    let same_number = compared(number_in(a).as_ref(), number_in(b).as_ref());
    // Two invoices of one day begin with the same rows, and these look like a strip.
    if same_number == Some(false) || compared(a.on.as_ref(), b.on.as_ref()) == Some(false) {
        return false;
    }
    if strip {
        return true;
    }
    let numbered = same_number == Some(true);
    if same_shop == Some(false) && !numbered {
        return false;
    }
    // Every small shop has had a number like that.
    if shared.is_empty() && numbered && !same_shop.unwrap_or(both) {
        return false;
    }
    // Every invoice of a car has its VIN, and two of them can have the same days and miles.
    let mut link =
        shared.into_iter().filter(|word| !re!(r"^(?:[a-z\d]{17}|\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4})$").test(word));
    // The whole town has the same ZIP code.
    if both {
        return numbered || link.any(|word| len(word) > 5);
    }
    if compared(a.odometer.as_ref(), b.odometer.as_ref()) == Some(false) || compared(a.cost.as_ref(), b.cost.as_ref()) == Some(false) {
        return false;
    }
    back || numbered || (marked && link.count() > 2)
}

/// Another shop can have given out a shorter one too.
const LONG: usize = 5;
/// Whether both have the number of one invoice and one of them can't be all of it. Then they belong together, whatever came in between.
pub fn is_rest(one: &Page, other: &Page, about: &About) -> bool {
    let theirs = other.visits(about);
    let Some(b) = theirs.first() else { return false };
    let Some(number) = number_in(b) else { return false };
    // Most papers don't have that number on them at all, and making them out takes long.
    if !number.sure || len(&number.value) < LONG || !one.words().any(|word| as_seen(word).ends_with(&number.value)) {
        return false;
    }
    let mine = one.visits(about);
    let Some(a) = mine.first() else { return false };
    // The estimate and the invoice of one visit are two papers.
    let part = [one, other].iter().any(|p| p.mark().is_some() || p.goes_on()) || a.on.is_none() || b.on.is_none();
    part && (a.is == VisitKind::Estimate) == (b.is == VisitKind::Estimate)
        && compared(number_in(a).as_ref(), Some(&number)) == Some(true)
        && of_one_shop(a, b) != Some(false)
}

/// Long numbers that are on both, such as that of the invoice or of the shop's phone.
fn shared_by<'a>(one: &'a Page, other: &Page) -> Vec<&'a str> {
    fn long(page: &Page) -> IndexMap<String, &str> {
        page.words().filter(|word| word.bytes().filter(u8::is_ascii_digit).count() > 4).map(|word| (as_seen(word), word)).collect()
    }
    let theirs = long(other);
    long(one).into_iter().filter_map(|(seen, word)| theirs.contains_key(&seen).then_some(word)).collect()
}

/// What a row that is on both photos is worth, and what one costs that isn't.
const SHARED: f64 = 1.;
const ODD: f64 = 0.6;
const FEWEST: f64 = 3.;
fn words(text: &str) -> Vec<String> {
    words_in(text).map(|(word, _)| word).collect()
}

/// How many rows at the top of lower are at the bottom of upper as well, because somebody took a long page in parts.
pub fn strip_of(upper: &[Row], lower: &[Row]) -> usize {
    let below: Vec<_> = lower.iter().map(|row| words(&row.text)).collect();
    // How well the rows of upper up to here fit to the first ones of lower, wherever that begins.
    let mut best: Vec<_> = (0..=below.len()).map(|i| -ODD * i as f64).collect();
    let mut next = vec![0.; best.len()];
    for row in upper {
        let above = words(&row.text);
        for (i, others) in below.iter().enumerate() {
            let shared = !above.is_empty() && share_of(&above, others) > 0.6;
            next[i + 1] = (best[i] + if shared { SHARED } else { -2. * ODD }).max(best[i + 1] - ODD).max(next[i] - ODD);
        }
        std::mem::swap(&mut best, &mut next);
        next[0] = 0.;
    }
    let most = best.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    let count = best.iter().position(|&one| one == most).unwrap_or(0);
    // If it is all of it, that is the same page once more.
    if most >= FEWEST && (count as f64) < 0.8 * below.len() as f64 { count } else { 0 }
}
/// Whether both texts say the same, apart from what was misread.
pub fn is_alike(one: &str, other: &str) -> bool {
    share_of(&words(one), &words(other)) > 0.6
}
/// How much of both is the same, from 0 to 1. A word that is there twice also has to be there twice on the other one.
fn share_of(a: &[String], b: &[String]) -> f64 {
    let mut left = HashMap::new();
    for word in a {
        *left.entry(word).or_insert(0) += 1
    }
    let shared = b
        .iter()
        .filter(|word| {
            let Some(count) = left.get_mut(*word) else { return false };
            *count -= 1;
            *count >= 0
        })
        .count();
    2. * shared as f64 / (a.len() + b.len()).max(1) as f64
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;
    use crate::records::PieceOnPaper;
    pub fn invoice(n: u8) -> Pieces {
        [format!("Page {n} of 2").as_str(), "Invoice # 987654", "North Hill Auto Repair", "123 Main Street", "2025-01-02", "Total $123.45"]
            .into_iter()
            .enumerate()
            .map(|(i, text)| PieceOnPaper { text: text.into(), x: 0.1, y: i as f64 / 10., width: 0.5, height: 0.05, page: 0., sure: None }.into())
            .collect::<Vec<_>>()
            .into()
    }
    #[test]
    fn page_numbers_tell_a_second_page_from_a_retake() {
        let how = About { today: "2026-01-01".into(), currency: "USD".into(), ..About::default() };
        let pages = pages_in(&invoice(1));
        let one = &pages[0];
        let other = Page::new(1., invoice(2));
        assert!(one.goes_on());
        assert!(belong_together(one, &other, &how));
        assert!(is_rest(one, &other, &how));
        assert!(!is_retake(one, &other, &how));
        assert!(is_retake(one, &Page::new(0., invoice(1)), &how));
        assert!(!belong_together(one, one, &how));
    }
}
bridge! {
    "pagesIn"=>|given|say(pages_in(&given.get(0)?)),
    "rowsOn"=>|given|say(given.get::<Page>(0)?.rows()),
    "placedOn"=>|given|say(given.get::<Page>(0)?.placed()),
    "isRetake"=>|given|say(is_retake(&given.get(0)?,&given.get(1)?,&given.get(2)?)),
    "belongTogether"=>|given|say(belong_together(&given.get(0)?,&given.get(1)?,&given.get(2)?)),
    "isRest"=>|given|say(is_rest(&given.get(0)?,&given.get(1)?,&given.get(2)?)),
    "stripOf"=>|given|say(strip_of(&given.get::<Vec<_>>(0)?,&given.get::<Vec<_>>(1)?)),
    "isAlike"=>|given|say(is_alike(&given.get::<String>(0)?,&given.get::<String>(1)?)),
}
