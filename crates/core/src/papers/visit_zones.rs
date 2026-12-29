use super::{
    job_words::{Deed, is_only_work, mentions_in, names_part},
    visit_headings::{Zone, is_failure, is_wish_list, opens_advice, zone_of},
    visit_items::{Item, is_refusal, is_start, legibility_of},
    visit_lines::{Line, says, says_only, shape_of},
    visit_money::{Amount, EndOfBill, Kind, end_of_bill},
    visit_moods::{Mood, Refusal, moods_of, refusal_in},
    visit_shop::is_surely_address,
    visit_told::{is_deed_first, mentions_deed},
};
use crate::js::{
    Re,
    text::{slice, trim},
};
use crate::sort::InOrder;
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

/// Titles of columns. The names of the work stand under another one, further to the left.
static COLUMN: LazyLock<Re> = LazyLock::new(|| {
    says_only(&[
        "amount",
        "amt",
        "price",
        "prices",
        "qty",
        "quantity",
        "total",
        "hours",
        "hrs",
        "each",
        "list",
        "net",
        "rate",
        "charge",
        "cost",
        "ext",
        "extended",
        "extension",
        "unit price",
        "unit",
        "tax",
        "qty hrs",
        "hrs qty",
        "number",
        "no",
        "code",
        "tech",
        "technician",
        "type",
        "op code",
        "opcode",
        "status",
        "result",
        "bin",
        "line",
        "oper",
        "paint",
        "description",
        "item",
        "priority",
        "interval",
    ])
});
/// What a dealer means with colors: 'Good', 'Watch it', 'Needs work now'. It stands above everything and says nothing about it.
static LEGEND: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "good",
        "ok",
        "checked and ok",
        "pass",
        "watch",
        "soon",
        "immediate",
        "now",
        "may require",
        "requires",
        "attention",
        "fail",
        "green",
        "yellow",
        "red",
    ])
});
static PRICES: LazyLock<Re> =
    LazyLock::new(|| says_only(&["amount", "amt", "price", "prices", "total", "charge", "cost", "ext", "extended", "extension", "net"]));
/// 'DESCRIPTION  QTY  PRICE' to the right of a check list is the head of the bill beside it.
fn opens_bill(item: &Item, checks: &Heading) -> bool {
    let cells = &item.line.cells;
    if item.left <= checks.left + 0.2 || cells.len() < 2 {
        return false;
    }
    let mut prices = false;
    for cell in cells {
        let shape = shape_of(&cell.text);
        if !COLUMN.test(&shape) {
            return false;
        }
        prices |= PRICES.test(&shape)
    }
    prices
}

/// 'Estimate 90417-A' on a bill is about what stands below it, also with its sum or 'Amount' beside it.
static NUMBERED: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^\W*(?:estimate|quote|quotation)\W+(?=\S*\d)[A-Z\d-]{3,}\W*(?:amount\W*|price\W*)?$"##, "i"));
/// So is 'DECLINED JOBS', and on a crooked photo the price of something else can stand there. If the total is made of it, somebody has paid for a 'Recommended service'.
fn has_own_price(item: &Item, estimate: bool) -> bool {
    item.price.is_some()
        && (estimate || !NUMBERED.test(&item.text))
        && ((item.is_charged == Some(true) && !item.line.is_photo)
            || !matches!(zone_of(&item.text, estimate), Some(Zone::Advice | Zone::Said))
            || names_part(&item.text)
            || !mentions_in(&item.text).is_empty())
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Heading {
    pub item: Item,
    pub zone: Zone,
    /// The columns it is about.
    pub left: f64,
    pub right: f64,
    /// Whether it stands before its text, and not above.
    pub is_beside: bool,
}

static WHO: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:customer|cust|owner|guest|client|driver)\b"##, "i"));

/// 'Customer declined' is about the line above it, unless something follows that nobody has paid for.
fn is_remark(item: &Item, before: Option<&Item>, after: Option<&Item>, amounts: &[Amount]) -> bool {
    if !(WHO.test(&item.text) || re!(r#"\s+"#).split(trim(&item.text)).len() == 1) || refusal_in(&item.text) != Some(Refusal::No) {
        return false;
    }
    let line = &item.line;
    let Some(end) = before.and_then(|p| p.parts.last()).map(|p| &p.place.line) else { return false };
    if end.page != line.page || end.at + 1 != line.at {
        return false;
    }
    after.is_none_or(|next| {
        next.is_rule == Some(true)
            || next.line.page != line.page
            || amounts.iter().any(|a| a.kind != Kind::Item && a.line.at > line.at && a.line.at < next.line.at)
            || (next.is_charged == Some(true) && WHO.test(&item.text))
    })
}

pub fn headings_of(items: &[Item], amounts: &[Amount], estimate: bool) -> Vec<Heading> {
    let end = end_of_bill(amounts).map_or(usize::MAX, |bill| bill.line.at);
    let mut headings = vec![];
    for (i, item) in items.iter().enumerate() {
        let before = i.checked_sub(1).and_then(|j| items.get(j));
        let after = items.get(i + 1);
        if item.is_rule == Some(true) || has_own_price(item, estimate) || (item.line.at < end && is_point(item, before, after)) {
            continue;
        }
        let Some(zone) = zone_of(&item.text, estimate).or_else(|| opens_advice(&item.text).then_some(Zone::Advice)) else { continue };
        let beside: Vec<_> = items.iter().filter(|other| other.line == item.line && *other != item && other.is_rule != Some(true)).collect();
        let colors = beside.iter().filter(|other| LEGEND.test(&shape_of(&other.text)) && !names_part(&other.text)).count();
        if colors > 0 && LEGEND.test(&shape_of(&item.text)) && !names_part(&item.text) {
            continue;
        }
        // 'We suggest replacing it soon' is about what stands above it.
        if is_remark(item, before, after, amounts)
            || (names_part(&item.text) && !is_failure(&item.text) && (zone == Zone::Advice || !is_plain_heading(&item.text)))
            || (zone == Zone::Advice && re!(r#"\b(?:it|them)\b"#, "i").test(&item.text))
        {
            continue;
        }
        // 'CAUSE  MAINTENANCE DUE' is no heading for what stands below it.
        let pair = beside.len() == 1 && {
            let mut two = [item, beside[0]];
            two.order_by(|a, b| a.left.total_cmp(&b.left));
            two.map(|one| zone_of(&one.text, estimate)) == [Some(Zone::Said), Some(Zone::Advice)]
        };
        if pair && zone == Zone::Advice {
            continue;
        }
        let next = beside.iter().filter(|next| next.left > item.left).min_by(|a, b| a.left.total_cmp(&b.left));
        if let Some(next) = next {
            let title = !pair && (colors > 1 || COLUMN.test(&shape_of(&next.text)) || zone_of(&next.text, estimate).is_some());
            if !title && next.price.is_none() && !is_start(item) {
                headings.push(Heading { item: item.clone(), zone, left: next.left - 0.02, right: 1., is_beside: true });
                continue;
            }
        }
        let right =
            beside.iter().filter(|other| other.left > item.left && !COLUMN.test(&shape_of(&other.text))).map(|other| other.left - 0.005).fold(1., f64::min);
        headings.push(Heading { item: item.clone(), zone, left: item.left - 0.03, right, is_beside: false });
    }
    headings
}

fn bullet_of(item: Option<&Item>) -> Option<&str> {
    re!(r#"^\s*([-•*·»>])\s"#).exec(&item?.text)?.get(1)
}

/// 'Multi-point inspection' is something that was done and no heading, unless what was looked at stands below it.
fn is_point(item: &Item, before: Option<&Item>, after: Option<&Item>) -> bool {
    if !mentions_in(&item.text).iter().any(|m| m.job == "look-over") {
        return false;
    }
    let bullet = bullet_of(Some(item));
    if bullet.is_some() && (bullet_of(before) == bullet || bullet_of(after) == bullet) {
        return true;
    }
    let Some(after) = after else { return true };
    if after.is_rule == Some(true) || after.price.is_some() || item.parts.last().is_none_or(|p| after.line.at > p.place.line.at + 1) {
        return true;
    }
    mentions_in(&after.text).iter().any(|m| !matches!(m.how, Deed::Named | Deed::Check))
}

/// 'Tires and brakes' is the heading of a check list, although both are parts of a car.
fn is_plain_heading(text: &str) -> bool {
    !re!(r#"[.\d]"#).test(text) && re!(r#"\s+"#).split(text).len() < 7
}
/// How far down the name and the address of a shop can stand.
const HEAD: usize = 8;
/// What stands above the address of a shop or right below it is about the shop: 'Brakes - Tires - State inspection'.
fn letterhead_of(items: &[Item]) -> Vec<Item> {
    let Some(first) = items.first() else { return vec![] };
    let top: Vec<_> =
        items.iter().filter(|item| item.line.page == first.line.page && item.line.at < first.line.at + HEAD && item.is_rule != Some(true)).collect();
    let last = top.iter().position(|item| is_surely_address(&item.text));
    let slogan = |item: &Item| {
        item.price.is_none()
            && !re!(r#"\d"#).test(&item.text)
            && !moods_of(&item.text).contains(&Mood::Done)
            && re!(r#"\s*[•·|*\t]\s*|\s[-–—]\s"#).split(&item.text).iter().filter(|part| re!(r#"[a-z]{3}"#, "i").test(part)).nth(2).is_some()
    };
    let mut end = last.map_or(0, |i| i + 1);
    while end > 0 && end < top.len() && (is_surely_address(&top[end].text) || slogan(top[end])) {
        end += 1
    }
    // 'Changed the oil' can stand above the number to call, but 'Rebuilt transmissions' is what a shop sells.
    let work = |item: &Item| is_deed_first(&item.text) && names_part(&item.text) && !re!(r#"^\W*rebuilt\b"#, "i").test(&item.text);
    top.into_iter().enumerate().filter(|(i, item)| (*i < end || slogan(item)) && item.price.is_none() && !work(item)).map(|(_, item)| item.clone()).collect()
}

/// Forms have a list of everything that a shop does, and what somebody has marked on it by hand can't be read.
const FEW: usize = 3;

#[derive(Deserialize)]
struct Paper {
    items: Vec<Item>,
    amounts: Vec<Amount>,
    headings: Vec<Heading>,
    #[serde(rename = "isEstimate")]
    is_estimate: bool,
    #[serde(rename = "isBill")]
    is_bill: bool,
    /// The lines with a price that are about nothing on the paper.
    aside: Aside,
}
#[derive(Deserialize)]
struct Aside {
    #[serde(rename = "$set")]
    items: Vec<Item>,
}

fn set(zones: &mut Vec<(Item, Zone)>, item: &Item, zone: Zone) {
    if let Some((_, old)) = zones.iter_mut().find(|(i, _)| i == item) { *old = zone } else { zones.push((item.clone(), zone)) }
}

/// Which heading each item is under. Sums and the next part of the invoice end what a heading is about.
pub fn zones_of(items: &[Item], amounts: &[Amount], headings: &[Heading], estimate: bool, is_bill: bool, aside: &[Item]) -> Vec<(Item, Zone)> {
    let sums: Vec<&Line> =
        amounts.iter().filter(|a| matches!(a.kind, Kind::BeforeTax | Kind::Total | Kind::Balance | Kind::Part | Kind::Offered)).map(|a| &a.line).collect();
    let mut zones = vec![];
    let mut accepted = vec![];
    let mut open: Vec<Heading> = vec![];
    let mut at = 0;
    let letterhead = letterhead_of(items);
    let bill = end_of_bill(amounts);
    let last_paid = items.iter().rfind(|i| i.is_charged == Some(true)).map_or(usize::MAX, |i| i.line.at);
    // Nobody has paid for it. Below the sum of the bill it was only offered, and anywhere else nobody knows.
    let unpaid = |item: &Item| if sums.iter().any(|line| line.at > last_paid && line.at < item.line.at) { Zone::Advice } else { Zone::Unclear };
    for item in items {
        if letterhead.contains(item) {
            set(&mut zones, item, Zone::Terms);
            continue;
        }
        if open.first().is_some_and(|h| h.item.line.page != item.line.page) {
            open.clear()
        }
        // Everything between the last line and this one that ends a part of the paper.
        if sums
            .iter()
            .any(|line| line.at >= at && line.at < item.line.at && !items.iter().any(|i| &i.line == *line && i.price.is_none() && i.is_rule != Some(true)))
        {
            open.retain(|h| matches!(h.zone, Zone::Checks | Zone::Terms))
        }
        at = at.max(item.line.at);
        if is_start(item) {
            open.retain(|h| h.zone == Zone::Terms)
        }
        open.retain(|h| h.zone != Zone::Checks || !opens_bill(item, h));
        // Nobody charges for what a customer said.
        if item.price.unwrap_or_default() != 0. || item.is_paid == Some(true) {
            open.retain(|h| h.zone != Zone::Said)
        }
        if let Some(heading) = headings.iter().rfind(|h| &h.item == item) {
            open.retain(|h| h.right <= heading.left + 0.02 || h.left >= heading.right);
            open.insert(0, heading.clone());
            continue;
        }
        if aside.contains(item) {
            set(&mut zones, item, Zone::Terms);
            continue;
        }
        if item.is_rule == Some(true) {
            if re!(r#"\*{5}"#).test(&item.line.text) {
                open.clear()
            }
            continue;
        }
        if item.price.is_none() && !names_part(&item.text) {
            open.retain(|h| h.zone != Zone::Unclear);
            if is_unread(item) {
                open.retain(|h| h.zone == Zone::Terms);
                open.insert(0, Heading { item: item.clone(), zone: Zone::Unclear, left: item.left - 0.03, right: 1., is_beside: false });
            }
        }
        let above = || open.iter().filter(|h| item.left >= h.left && item.left < h.right);
        let over = above().find(|h| !(h.zone == Zone::Advice && is_accepted(item, &h.item.text)));
        if over.is_none() && above().any(|h| is_wish_list(&h.item.text)) {
            accepted.push(item)
        }
        let label = label_zone(item, estimate);
        let over_zone = over.map(|h| h.zone);
        let zone = if item.is_detail == Some(true) {
            Some(Zone::Parts)
        } else if item.is_charged == Some(false) && label.or(over_zone) != Some(Zone::Advice) {
            Some(unpaid(item))
        } else {
            label.or_else(|| behind_bill(item, over, bill.as_ref())).or(over_zone)
        };
        // Nobody pays for what they have declined, so one of the two isn't true.
        if let Some(zone) = zone {
            set(&mut zones, item, if zone == Zone::Advice && item.is_charged == Some(true) { Zone::Unclear } else { zone })
        }
    }
    // A list of what is recommended can have a sum too, but then nothing else is on the bill.
    let paid = amounts.iter().any(|a| a.kind == Kind::Payment && a.value > 0.);
    if !paid && items.iter().all(|item| item.is_charged != Some(true) || accepted.contains(&item)) {
        for item in accepted {
            set(&mut zones, item, Zone::Unclear)
        }
    }

    // 'Oil change' and 'Tire rotation', and below them one price for both
    if let Some(bill) = bill
        && !estimate
        && !items.iter().any(|i| i.price.unwrap_or_default() > 0.)
        && amounts.iter().any(|a| matches!(a.kind, Kind::Total | Kind::Payment) && a.value > 0.)
    {
        let done = |text: &str| mentions_deed(text) && mentions_in(text).iter().all(|m| m.how != Deed::Check);
        // 'NO' in the next column is about the work
        let alone = |line: &Line| line.cells.iter().filter(|c| re!(r#"[a-z]"#, "i").test(&c.text)).nth(1).is_none();
        let works: Vec<_> = items
            .iter()
            .filter(|item| {
                !zones.iter().any(|(i, _)| i == *item)
                    && item.is_rule != Some(true)
                    && item.is_job != Some(true)
                    && item.line.at < bill.line.at
                    && alone(&item.line)
                    && done(&item.text)
            })
            .collect();
        let typed = works.len() <= FEW && works.iter().all(|item| !item.line.is_photo);
        for item in works {
            if is_bill && typed && is_only_work(&item.line.text) {
                set(&mut zones, item, Zone::Work)
            } else if !mentions_in(&item.text).is_empty() {
                set(&mut zones, item, Zone::Unclear)
            }
        }
    }
    zones
}

/// What the total is made of was done, also below 'Recommended'. Only 'Declined' above it can't be true at the same time.
fn is_accepted(item: &Item, heading: &str) -> bool {
    item.is_charged == Some(true) && (refusal_in(heading) != Some(Refusal::No) || re!(r#"\b(?:estimate|quote)\b"#, "i").test(heading))
}

/// What has a price below the last sum was only offered, if the bill is complete without it.
fn behind_bill(item: &Item, over: Option<&Heading>, bill: Option<&EndOfBill>) -> Option<Zone> {
    let bill = bill?;
    if item.price.unwrap_or_default() <= 0. || item.line.at <= bill.line.at {
        return None;
    }
    // Nothing on a check list has a price, and 'Work done' above the total says nothing about what stands below it.
    let is_over = over.is_none_or(|h| h.zone == Zone::Checks || (matches!(h.zone, Zone::Work | Zone::Parts) && h.item.line.at < bill.line.at));
    is_over.then_some(if bill.is_complete { Zone::Advice } else { Zone::Unclear })
}
/// A line on a photo that can have said 'Done today' as well as 'Next time'.
fn is_unread(item: &Item) -> bool {
    !re!(r#"^\W*[-•*·]\s"#).test(&item.text) && re!(r#"[^A-Za-z]"#, "g").replace(&item.text, "").len() > 5 && legibility_of(item, None, None) < 0.4
}

/// 'Labor: timing belt and water pump', or the kind of the line in its first column. In the last one can stand what became of it: 'Cabin filter  64.00  DECLINED'.
fn label_zone(item: &Item, estimate: bool) -> Option<Zone> {
    if item.amount.as_ref().is_some_and(|a| is_refusal(slice(&a.line.text, a.to as isize, None))) {
        return Some(Zone::Advice);
    }
    let from = item.main.from as isize;
    let label = re!(r#"^([^:»]{3,30})[:»]"#)
        .exec(slice(&item.text, from, None))
        .and_then(|m| m.get(1))
        .or_else(|| if from > 0 { slice(&item.text, 0, Some(from)).split('\t').next() } else { None })?;
    if label.is_empty() || names_part(label) {
        return None;
    }
    zone_of(label, estimate).filter(|&zone| zone != Zone::Advice || !is_accepted(item, label))
}
bridge! {
    "headingsOf" => |given| say(headings_of(&given.get::<Vec<Item>>(0)?, &given.get::<Vec<Amount>>(1)?, given.get(2)?)),
    "zonesOf" => |given| {
        let p: Paper = given.get(0)?;
        say_map(zones_of(&p.items, &p.amounts, &p.headings, p.is_estimate, p.is_bill, &p.aside.items))
    },
}
