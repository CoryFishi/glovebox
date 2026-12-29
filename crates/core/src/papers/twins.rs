//! Knows a visit again that the log already has, because the same receipt twice would count its costs twice.
use super::{
    file_type::is_spreadsheet,
    made_out::{Known, history_on, rows_in, visits_on},
    pages::groups,
    paper::{About, Said, Visit, VisitKind},
    pieces::clearness_of,
    rows::rows_of,
    same_page::{as_seen, is_next_to},
    stack::read_in,
    visit_lines::lines_of,
    visit_number::number_of,
};
use crate::sort::InOrder;
use crate::{
    days::{add_days, day_of, days_between, may_be_same},
    js::{num::round, text::len},
    records::{DoneBy, Entry, Money, Paper, Piece, Work, came_in, only},
    same::Same,
    words::letters_of,
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;

#[derive(Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Read {
    pub on: String,
    pub jobs: Vec<String>,
    pub odometer: Option<f64>,
    pub cost: Option<Money>,
    pub shop: Option<String>,
    pub title: Option<String>,
    pub done_by: Option<DoneBy>,
    /// Somebody typed it in, like a line of a spreadsheet.
    pub is_typed: bool,
}
impl From<&Work> for Read {
    fn from(w: &Work) -> Self {
        Self {
            on: w.on.clone(),
            jobs: w.jobs.clone(),
            odometer: w.odometer,
            cost: w.cost.clone(),
            shop: w.shop.clone(),
            title: w.title.clone(),
            done_by: w.done_by,
            is_typed: false,
        }
    }
}
type Papers = [Same<Paper>];

/// If its owner has taken the paper apart from another one, the number only tells what the paper isn't about.
#[skip_serializing_none]
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InvoiceNumber {
    pub value: String,
    pub sure: bool,
    pub is_apart: Option<bool>,
}
impl From<&Said<String>> for InvoiceNumber {
    fn from(s: &Said<String>) -> Self {
        Self { value: s.value.clone(), sure: s.sure, is_apart: None }
    }
}
/// Below this, a photo was hard to read.
const CLEAR: f64 = 0.85;
/// Days between the work and its bill, or between a slip of the memory and the paper.
const NEARBY: f64 = 3.;
/// Days in which an invoice may be found again by its number. Shops start over with their numbers.
const NUMBERED: f64 = 60.;

pub fn twin_of(read: &Read, number: Option<&InvoiceNumber>, entries: &[Entry], papers: &Papers) -> Option<Same<Work>> {
    let works = only::<Work>(entries);
    // Days are compared as text, because a spreadsheet can ask this for each of its thousand lines.
    let (first, last) = (add_days(&read.on, -NUMBERED), add_days(&read.on, NUMBERED));
    let near = works.iter().filter(|w| (w.on >= first && w.on <= last) || may_be_same(&w.on, &read.on));
    let mut alike = near.clone().map(|w| (w, likeness(w, read, papers))).filter(|(_, like)| *like > 0).collect::<Vec<_>>();
    alike.order_by_key(|(_, like)| std::cmp::Reverse(*like));
    let alike = alike.into_iter().map(|(w, _)| w);
    let Some(number) = number.filter(|n| len(&n.value) > 3) else { return alike.into_iter().next().cloned() };
    let n = numbered(Some(number), &works, papers);
    let is_numbered =
        |w: &Work| n.names(w.text.as_deref().unwrap_or_default()) || (n.is_named(w) && (is_same_cost(w, read, papers) == Some(true) || n.is_about(w)));
    // A shop can write two invoices for one day, and not every page has the sum.
    let may_be_other = |w: &Work| number.sure && is_same_cost(w, read, papers) != Some(true);
    let are_other = |numbers: &[String]| !numbers.iter().any(|one| n.is_it(one)) && numbers.iter().any(|one| is_next_to(one, &number.value));
    let is_on_other = |w: &Work| {
        if !may_be_other(w) || n.is_named(w) {
            return false;
        }
        let clear = papers_of(w, papers).filter(|p| is_clear(p)).collect::<Vec<_>>();
        let filed = clear.iter().flat_map(|p| numbers_on(p)).collect::<Vec<_>>();
        if !filed.is_empty() {
            return are_other(&filed);
        }
        // Another receipt still waits on the same page, and each number there can be the one of that.
        let there = clear.iter().any(|p| read_in(p).pieces.iter().any(|piece| n.names(&piece.text)));
        if there {
            !shares_work(w, read)
        } else {
            are_other(&clear.iter().flat_map(|p| numbers_by_page(p).iter().flat_map(|(_, nums)| nums.iter().cloned()).collect::<Vec<_>>()).collect::<Vec<_>>())
        }
    };
    // What an entry says itself counts more than its papers.
    let possible =
        alike.filter(|w| !may_be_other(w) || !are_other(&[number_in(w.text.as_deref()).map(|one| one.value).unwrap_or_default()])).collect::<Vec<_>>();
    if number.is_apart != Some(true)
        && let Some(own) = possible.iter().copied().find(|w| n.is_named(w)).or_else(|| near.into_iter().find(|w| is_numbered(w)))
    {
        return Some(own.clone());
    }
    possible.into_iter().find(|w| !is_on_other(w)).cloned()
}

/// The visit of a receipt whose day can't be read. Its number tells it, or the mileage together with the sum.
pub fn twin_without_day(read: &Read, number: Option<&InvoiceNumber>, entries: &[Entry], papers: &Papers) -> Option<Same<Work>> {
    let works = only::<Work>(entries);
    let n = numbered(number.filter(|n| n.sure && n.is_apart != Some(true)), &works, papers);
    let mut those = works.iter().filter(|w| {
        let cost = is_same_cost(w, read, papers);
        let there = w.odometer.zip(read.odometer).is_some_and(|(a, b)| (a - b).abs() <= 2.);
        if cost == Some(true) {
            return there || n.is_named(w);
        }
        // Another shop can have the same number, and what looks like one can be that of the customer.
        let like = cost.is_none() && is_same_shop(w.shop.as_deref(), read.shop.as_deref()) != Some(false) && (there || shares_work(w, read));
        like && (n.is_it(&number_in(w.text.as_deref()).map(|one| one.value).unwrap_or_default()) || (n.is_named(w) && n.is_about(w)))
    });
    let first = those.next()?;
    those.next().is_none().then(|| first.clone())
}

/// Whether the log tells of this very work already, but has no other receipt of it.
pub fn log_tells_of(v: &Visit, entries: &[Entry], papers: &Papers) -> bool {
    let (VisitKind::Work, Some(on), Some(cost)) = (v.is, v.on.as_ref().filter(|s| s.sure), v.cost.as_ref().filter(|s| s.sure)) else { return false };
    let works = only::<Work>(entries);
    let number = v.number.as_ref().filter(|s| s.sure).map(InvoiceNumber::from);
    let n = numbered(number.as_ref(), &works, papers);
    let read = Read { cost: Some(cost.value.clone()), ..Default::default() };
    works.iter().any(|w| {
        let same = w.on == on.value
            && is_same_cost(w, &read, papers) == Some(true)
            && (is_same_shop(w.shop.as_deref(), v.shop.as_ref().map(|s| s.value.as_str())) == Some(true)
                || w.jobs.iter().any(|job| v.jobs.iter().any(|s| s.value == *job)));
        // Two cars can be at the same shop on the same day and cost the same.
        same && (n.is_named(w) || papers_of(w, papers).all(is_list))
    })
}

/// The work of the shop's invoice with this number, because an estimate often has the same one.
pub fn work_numbered(number: Option<&InvoiceNumber>, shop: Option<&str>, entries: &[Entry], papers: &Papers) -> Option<Same<Work>> {
    let works = only::<Work>(entries);
    let n = numbered(number.filter(|n| n.sure), &works, papers);
    works.iter().find(|w| is_same_shop(w.shop.as_deref(), shop) == Some(true) && n.is_named(w)).cloned()
}
fn papers_of<'a>(work: &'a Work, papers: &'a Papers) -> impl Iterator<Item = &'a Same<Paper>> {
    papers.iter().filter(|p| work.papers.as_ref().is_some_and(|ids| ids.contains(&p.id)))
}
/// What tells the entries that an invoice is about by its number. Short numbers are all over a receipt.
struct Numbered<'a> {
    seen: Option<String>,
    works: &'a [Same<Work>],
    papers: &'a Papers,
}
fn numbered<'a>(number: Option<&InvoiceNumber>, works: &'a [Same<Work>], papers: &'a Papers) -> Numbered<'a> {
    Numbered { seen: number.filter(|n| len(&n.value) > 3).map(|n| as_seen(&n.value)), works, papers }
}
impl Numbered<'_> {
    fn is_it(&self, one: &str) -> bool {
        self.seen.as_ref().is_some_and(|s| as_seen(one) == *s)
    }
    fn names(&self, text: &str) -> bool {
        self.seen.is_some() && re!(r"[\s:#]+").split(text).into_iter().any(|word| self.is_it(word))
    }
    fn is_named(&self, w: &Work) -> bool {
        self.seen.is_some()
            && (self.names(w.text.as_deref().unwrap_or_default())
                || papers_of(w, self.papers).any(|p| read_in(p).pieces.iter().any(|one| is_filed(p, one.page) && self.names(&one.text))))
    }
    // Two receipts in one file have both numbers, and only one of them is about this entry. An invoice can also name the one before it, and a printed history has all of them.
    fn is_about(&self, w: &Work) -> bool {
        papers_of(w, self.papers).any(|p| {
            if self.works.iter().filter(|w| w.papers.as_ref().is_some_and(|ids| ids.contains(&p.id))).count() != 1 {
                return false;
            }
            let numbers = numbers_on(p);
            !numbers.is_empty() && numbers.iter().all(|one| self.is_it(one)) && !is_history(p)
        })
    }
}
fn is_clear(paper: &Same<Paper>) -> bool {
    clearness_of(read_in(paper).pieces.iter().map(|p| (p.text.as_str(), p.sure))) > CLEAR
}
/// Without the pages where another receipt still waits.
fn is_filed(paper: &Paper, page: f64) -> bool {
    !paper.open.iter().flatten().any(|place| place.floor() == page)
}

/// The number of the invoice in what an entry or a line of a list says besides: 'Invoice #: 118-20441'
pub fn number_in(text: Option<&str>) -> Option<InvoiceNumber> {
    let value = re!(r"\b(?:invoice|receipt|ticket|order|r\/?o|w\/?o)(?: (?:no|nr|number))?\W{1,4}(\S*\d\S*)", "i").exec(text?)?.get(1)?;
    Some(InvoiceNumber { value: value.into(), sure: true, is_apart: None })
}
/// The number of the one invoice that these papers are about.
pub fn number_on(papers: &Papers) -> Option<InvoiceNumber> {
    let mut numbers = papers.iter().filter(|p| is_clear(p)).flat_map(numbers_on);
    let value = numbers.next()?;
    if value.is_empty() || numbers.any(|one| as_seen(&one) != as_seen(&value)) || papers.iter().any(is_list) {
        return None;
    }
    Some(InvoiceNumber { value, sure: true, is_apart: Some(papers.iter().any(|p| p.apart == Some(true))) })
}
/// The numbers of the receipts on a paper, without those that still wait.
fn numbers_on(paper: &Same<Paper>) -> Vec<String> {
    numbers_by_page(paper).iter().flat_map(|(page, numbers)| if is_filed(paper, *page) { numbers.clone() } else { filed_beside(paper, *page) }).collect()
}
/// The same for a page where another one waits, as long as each of them can be told from the others.
fn filed_beside(paper: &Same<Paper>, page: f64) -> Vec<String> {
    let pieces = read_in(paper).pieces.iter().filter(|p| p.page == page).cloned().collect::<Vec<Piece>>().into();
    let visits = visits_on(&rows_in(&pieces), &about_then(paper));
    let waiting = paper.open.iter().flatten().filter(|p| p.floor() == page).map(|p| round((p - page) * 10.) as usize).collect::<Vec<_>>();
    if waiting.iter().any(|n| *n >= visits.len()) {
        return vec![];
    }
    visits.iter().enumerate().filter(|(i, _)| !waiting.contains(i)).filter_map(|(_, v)| v.number.as_ref().map(|n| n.value.clone())).collect()
}
type Numbers = Same<Vec<(f64, Vec<String>)>>;
fn numbers_by_page(paper: &Same<Paper>) -> Numbers {
    thread_local! {static KNOWN:Known<Paper,Option<Numbers>>=Known::default();}
    KNOWN.with(|known| {
        known.get(paper, || {
            groups(&read_in(paper).pieces)
                .into_iter()
                .map(|(page, pieces)| {
                    let numbers =
                        number_of(&lines_of(&rows_of(&pieces))).into_iter().flat_map(|n| std::iter::once(n.value).chain(n.or.unwrap_or_default())).collect();
                    (page, numbers)
                })
                .collect::<Vec<_>>()
                .into()
        })
    })
}
/// Whether it tells of many visits, whatever its numbers are in.
fn is_history(paper: &Same<Paper>) -> bool {
    history_on(&rows_in(&read_in(paper).pieces), &about_then(paper)).is_some()
}
fn about_then(paper: &Paper) -> About {
    About { today: came_in(&paper.id).map_or_else(|| "NaN-NaN-NaN".into(), day_of), currency: "USD".into(), ..Default::default() }
}
/// The same for spreadsheets, whose words aren't kept.
pub fn is_list(paper: &Same<Paper>) -> bool {
    is_spreadsheet(&paper.type_) || is_history(paper)
}

/// 0 if it was another visit.
fn likeness(w: &Work, read: &Read, papers: &Papers) -> usize {
    let shared = w.jobs.iter().filter(|job| read.jobs.contains(job)).count();
    let cost = is_same_cost(w, read, papers);
    let shop = is_same_shop(w.shop.as_deref(), read.shop.as_deref());
    let km = w.odometer.zip(read.odometer).map(|(a, b)| (a - b).abs());
    let near = km.is_some_and(|k| k <= 2.);
    let points = shared + 3 * usize::from(cost == Some(true)) + 2 * usize::from(near) + usize::from(shop == Some(true));
    let against =
        cost == Some(false) || km.is_some_and(|k| k > 160.) || shop == Some(false) || (w.done_by == Some(DoneBy::Owner) && read.done_by == Some(DoneBy::Shop));
    if w.on == read.on {
        // A dealer often writes two invoices for one day, and each has its own sum.
        let same = shares_work(w, read) || cost == Some(true) || (cost != Some(false) && (shop == Some(true) || near));
        return if same { points + 10 } else { 0 };
    }
    if may_be_same(&w.on, &read.on) {
        return if shared > 0 && !against { points + 5 } else { 0 };
    }
    // Nobody has the same done twice without having driven in between, so one of the days is wrong.
    if days_between(&w.on, &read.on).abs() > NEARBY && !near {
        return 0;
    }
    if cost == Some(true) || (shared > 0 && !against) { points } else { 0 }
}
fn shares_work(w: &Work, read: &Read) -> bool {
    w.jobs.iter().any(|job| read.jobs.contains(job))
        || read.title.as_deref().is_some_and(|title| !title.is_empty() && letters_of(w.title.as_deref().unwrap_or_default()) == letters_of(title))
}
/// Nobody types in more than 'Lopez' for 'Lopez Auto Repair'.
pub fn is_same_shop(a: Option<&str>, b: Option<&str>) -> Option<bool> {
    let (a, b) = (letters_of(a.unwrap_or_default()), letters_of(b.unwrap_or_default()));
    let (short, long) = if len(&a) <= len(&b) { (a, b) } else { (b, a) };
    (!short.is_empty()).then(|| long == short || (len(&short) > 3 && long.starts_with(&short)))
}
/// None if nobody can say. Nothing can be told from work that was free.
fn is_same_cost(w: &Work, read: &Read, papers: &Papers) -> Option<bool> {
    let (a, b) = (w.cost.as_ref()?, read.cost.as_ref()?);
    if a.amount == 0. && b.amount == 0. {
        return None;
    }
    if a.currency != b.currency {
        return Some(false);
    }
    let off = (a.amount - b.amount).abs();
    if off < 0.005 {
        return Some(true);
    }
    // A receipt has the cents, but whoever types in $575.09 often leaves it at 575 or 600.
    let amounts = [a.amount, b.amount];
    let mut round = amounts.into_iter().filter(|n| n.fract() == 0.);
    if round.clone().next().is_none() || !(read.is_typed || papers_of(w, papers).all(is_list)) {
        return Some(false);
    }
    if off < 1. {
        return Some(true);
    }
    const ROUND: [f64; 4] = [100., 50., 10., 5.];
    if round.any(|n| off <= ROUND.into_iter().find(|step| n % step == 0.).unwrap_or(0.) / 2.) { None } else { Some(false) }
}
#[derive(Deserialize)]
struct Log {
    entries: Vec<Entry>,
    papers: Vec<Same<Paper>>,
}
#[derive(Deserialize)]
struct Shop {
    shop: Option<String>,
}
bridge! {
    "twinOf"=>|g|{let log:Log=g.get(2)?;say(twin_of(&g.get(0)?,g.get::<Option<_>>(1)?.as_ref(),&log.entries,&log.papers))},
    "twinWithoutDay"=>|g|{let log:Log=g.get(2)?;say(twin_without_day(&g.get(0)?,g.get::<Option<_>>(1)?.as_ref(),&log.entries,&log.papers))},
    "logTellsOf"=>|g|{let log:Log=g.get(1)?;say(log_tells_of(&g.get(0)?,&log.entries,&log.papers))},
    "workNumbered"=>|g|{let log:Log=g.get(2)?;or_undefined(work_numbered(g.get::<Option<_>>(0)?.as_ref(),g.get::<Option<String>>(1)?.as_deref(),&log.entries,&log.papers))},
    "numberIn"=>|g|or_undefined(number_in(g.get::<Option<String>>(0)?.as_deref())),
    "numberOn"=>|g|or_undefined(number_on(&g.get::<Vec<_>>(0)?)),
    "isList"=>|g|say(is_list(&g.get(0)?)),
    "isSameShop"=>|g|say(is_same_shop(g.get::<Shop>(0)?.shop.as_deref(),g.get::<Shop>(1)?.shop.as_deref())),
}
