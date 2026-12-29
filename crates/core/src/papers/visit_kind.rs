//! What kind of paper it is. That decides what its lines mean: on an estimate nothing was done,
//! and what a store sold isn't in the car yet.
use super::{
    job_words::{Deed, mentions_in, names_part},
    paper::VisitKind,
    visit_headings::Zone,
    visit_items::Item,
    visit_lines::{Line, says, says_only, shape_of},
    visit_money::{Amount, Kind},
    visit_moods::{Mood, moods_of},
    visit_told::{Meaning, Told},
};
use crate::js::{
    Re,
    text::{slice, trim},
};
use Kind::{Balance, BeforeTax, Payment, Share, Tax, Total};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::sync::LazyLock;

/// What kind of paper it is. That decides what its lines mean: on an estimate nothing was done, and what a store sold isn't in the car yet.

static OFFER: LazyLock<Re> = LazyLock::new(|| says(&["estimate", "quote", "quotation", "proposal"]));
/// These talk about an offer that came before the work, or about offers in general.
static NO_TITLE: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "original", "org", "orig", "current", "initial", "previous", "revised", "approved", "free", "declined", "waived", "waives", "waive", "no", "not",
        "get", "request",
    ])
});
static SAYS_OFFER: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "this is an estimate",
        "this is only an estimate",
        "this is a quote",
        "this is a preliminary",
        "estimate only",
        "quote only",
        "not an invoice",
        "not a bill",
        "not a receipt",
        "estimate is valid",
        "estimate valid",
        "estimate expires",
        "estimate is good",
        "estimate good",
        "quote is valid",
        "quote valid",
        "quote expires",
        "quote is good",
        "quote good",
        "prices are good",
        "prices good",
        "good until",
        "valid until",
        "if you approve",
        "to approve",
        "approve this",
        "approved by",
        "work has not started",
        "proposed work",
        "proposed repairs",
    ])
});
/// What the customer signs in the morning, before anything was done.
static APPROVAL: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "approved services",
        "authorized services",
        "services approved",
        "services authorized",
        "approved repairs",
        "authorized repairs",
        "approved work",
        "authorized work",
    ])
});
static SIGNED: LazyLock<Re> = LazyLock::new(|| says(&["signed total", "total signed"]));
/// Nobody closes an order before the work is done.
static CLOSED: LazyLock<Re> = LazyLock::new(|| says(&["ro status closed", "order status closed", "status closed", "ro closed", "order closed"]));
static ORDER: LazyLock<Re> = LazyLock::new(|| says_only(&["work order", "repair order", "service order", "job card"]));
static SURELY_OFFER: LazyLock<Re> =
    LazyLock::new(|| says(&["this is an estimate", "estimate only", "not an invoice", "this is a quote", "this is a preliminary", "quote only"]));
/// In a letter nobody calls it an offer: 'We'd be at $640. Let me know if you want to come in.'
static TALKS_OFFER: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "we d be at",
        "we would be at",
        "would be about",
        "would be around",
        "would run",
        "would cost",
        "would come to",
        "price would be",
        "ballpark",
        "we can do it for",
        "i can do it for",
        "can do that for",
        "let me know if you want",
        "let us know if you want",
        "let me know if you d like",
        "let us know if you d like",
        "on the schedule",
        "want me to go ahead",
        "want us to go ahead",
        "should we go ahead",
        "should i go ahead",
        "do you want us to",
        "do you want me to",
    ])
});
static PRICED_OFFER: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![a-z])would (?:be|cost|run|total|come to) (?:about |around |roughly )?\$ ?\d", ""));
static BILL: LazyLock<Re> = LazyLock::new(|| says(&["invoice", "receipt", "final bill", "bill", "repair order", "work order", "sales slip", "ticket"]));
static INVOICE: LazyLock<Re> = LazyLock::new(|| says(&["invoice", "receipt", "final bill"]));
static PAID: LazyLock<Re> = LazyLock::new(|| says(&["paid", "paid in full", "payment received"]));
/// Who works on a car, and what is written down when it comes in.
static WORKSHOP: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "labor",
        "labour",
        "technician",
        "tech",
        "mechanic",
        "advisor",
        "adviser",
        "service writer",
        "repair order",
        "work order",
        "mileage in",
        "odometer in",
        "miles in",
        "installer",
        "bay",
    ])
});
/// Whoever was paid for one of these has worked, also in a store.
static FITTED: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "installation",
        "install",
        "installed",
        "labor",
        "labour",
        "performed",
        "replaced",
        "rotated",
        "rotation",
        "alignment",
        "diagnostic",
        "diagnosis",
        "inspection",
        "mount and balance",
        "mounting and balancing",
    ])
});
/// It is sold in a box or a bottle, whatever its name says.
static GOODS: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "kit",
        "cleaner",
        "tool",
        "tools",
        "oz",
        "pack",
        "pk",
        "bottle",
        "can",
        "spray",
        "gauge",
        "charger",
        "cable",
        "cables",
        "paint",
        "polish",
        "wax",
        "towel",
        "towels",
        "sponge",
        "tape",
        "each",
        "ea",
        "wash fluid",
        "washer fluid",
        "wash brush",
        "wash mitt",
        "wash soap",
    ])
});
static LABOR: LazyLock<Re> = LazyLock::new(|| says(&["labor", "labour"]));
static CHARGED: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "undercoating",
        "undercoat",
        "rustproofing",
        "rust proofing",
        "tint",
        "tinting",
        "programming",
        "calibration",
        "recalibration",
        "wash",
        "towing",
        "tow",
        "detail",
        "detailing",
        "labor",
        "repair",
        "replace",
        "service",
    ])
});
static COUPON: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "coupon",
        "coupons",
        "valid until",
        "valid thru",
        "valid through",
        "expires",
        "special",
        "specials",
        "offer",
        "offers",
        "one per customer",
        "not valid with",
        "we miss you",
        "may be due",
        "is due for",
        "our records show",
        "limited time",
        "call today",
        "schedule your",
        "book online",
        "save",
    ])
});
/// What a supermarket sells.
static FOOD: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "milk",
        "chicken",
        "beef",
        "bread",
        "eggs",
        "cheese",
        "banana",
        "bananas",
        "apples",
        "lettuce",
        "tomato",
        "tomatoes",
        "potato",
        "potatoes",
        "onions",
        "cereal",
        "juice",
        "soda",
        "yogurt",
        "butter",
        "pasta",
        "coffee",
        "sugar",
        "flour",
        "detergent",
        "paper towel",
        "paper towels",
        "bath tissue",
        "toilet paper",
        "shampoo",
        "toothpaste",
        "diapers",
        "dog food",
        "cat food",
        "chips",
        "cookies",
        "turkey",
        "bacon",
        "sausage",
        "salad",
        "pizza",
        "ice cream",
    ])
});
/// Their names say enough on the short lines of a store.
static BRANDS: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "mobil1",
        "mobil 1",
        "castrol",
        "valvoline",
        "pennzoil",
        "quaker state",
        "havoline",
        "rotella",
        "supertech",
        "super tech",
        "rain x",
        "rainx",
        "prestone",
        "zerex",
        "stp",
        "fram",
        "wix",
        "purolator",
        "ngk",
        "autolite",
        "acdelco",
        "motorcraft",
        "mopar",
        "trico",
        "anco",
        "armor all",
        "armorall",
        "turtle wax",
        "meguiars",
        "meguiar s",
        "everstart",
        "seafoam",
        "sea foam",
        "gumout",
        "techron",
    ])
});
static VISCOSITY: LazyLock<Re> = LazyLock::new(|| Re::new(r"\d{1,2}W ?-? ?\d{2}\b", "i"));
/// Where a car only stood, or was lent.
static ELSEWHERE: LazyLock<Re> = LazyLock::new(|| {
    says(&["parking", "length of stay", "rental agreement", "rent a car", "car rental", "renter", "toll plaza", "toll road", "turnpike", "citation"])
});
/// Only an office of the state or a station has these.
static OFFICIAL: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "state of",
        "station",
        "emissions",
        "smog",
        "certificate",
        "sticker",
        "department",
        "dmv",
        "division",
        "inspector",
        "gvw",
        "obd",
        "inspection fee",
        "test fee",
        "overall result",
        "inspection result",
        "test result",
        "result pass",
        "result passed",
        "result fail",
        "result failed",
        "vehicle passed",
        "vehicle failed",
    ])
});
static MEASURED: LazyLock<Re> = LazyLock::new(|| says(&["cca", "volts", "voltage", "measured", "cranking"]));
static RETURN: LazyLock<Re> =
    LazyLock::new(|| says_only(&["return", "returns", "refund", "return receipt", "refund receipt", "merchandise return", "credit memo"]));
/// Gas stations sell a wash with the gas.
static WASH: LazyLock<Re> = LazyLock::new(|| says(&["wash", "car wash"]));
static POLICY: LazyLock<Re> = LazyLock::new(|| says(&["policy"]));
static NO_TOPIC: LazyLock<Re> = LazyLock::new(|| says(&["not a", "free", "with every", "customer"]));
static FAILED: LazyLock<Re> = LazyLock::new(|| says(&["fail", "failed", "rejected", "reject"]));
static NOTICE: LazyLock<Re> = LazyLock::new(|| says(&["renewal notice", "please pay", "amount due", "payment due", "pay by", "reminder", "final notice"]));
static SETTLED: LazyLock<Re> = LazyLock::new(|| says(&["paid", "receipt"]));
static PROOF: LazyLock<Re> = LazyLock::new(|| says(&["proof of", "evidence of"]));
static UNPAID: LazyLock<Re> =
    LazyLock::new(|| says(&["if paid", "when paid", "until paid", "unless paid", "must be paid", "to be paid", "not paid", "paid late"]));
static NOT_YET: LazyLock<Re> = LazyLock::new(|| {
    says(&["not a registration", "not a valid registration", "not valid as registration", "not proof of registration", "not proof of insurance"])
});
static ANGLE: LazyLock<Re> = LazyLock::new(|| says(&["camber", "caster"]));
static BEFORE: LazyLock<Re> = LazyLock::new(|| says(&["before", "initial", "previous"]));
static AFTER: LazyLock<Re> = LazyLock::new(|| says(&["actual", "after", "final", "current"]));
static ENTRY: LazyLock<Re> = LazyLock::new(|| says(&["entry", "entered", "time in"]));
static EXIT: LazyLock<Re> = LazyLock::new(|| says(&["exit", "exited", "time out"]));

/// What only a store or a warehouse prints.
static STORE: LazyLock<Vec<Re>> = LazyLock::new(|| {
    vec![
        says(&["cashier", "your cashier", "associate", "clerk"]),
        says(&["register", "reg", "trn", "transaction", "trans", "tran"]),
        says(&["sku", "upc"]),
        says(&["items sold", "number of items", "item count", "items purchased"]),
        says(&["change due", "tendered", "debit tend", "cash tend"]),
        says(&["member", "rewards", "perks", "points"]),
        says(&["returns", "return policy", "return parts", "refund"]),
        says(&["ship to", "shipping", "shipped", "arrives", "tracking", "delivery", "deliver to", "freight", "warehouse"]),
        says(&["order total", "your order", "order placed", "order number", "order date"]),
        says(&["sold by", "sold to", "salesperson", "slsm", "counter"]),
        says(&["part number", "part no", "part"]),
        says(&["core charge", "core return", "core deposit", "core"]),
        says(&["in stock", "pick up", "pickup", "store"]),
        says(&["auto parts", "parts store", "parts depot", "parts counter", "counter sale", "counter ticket", "parts invoice", "parts sale"]),
        Re::new(r"(?<![a-z])(?:st|op|te|tr|tc|tlll)# ?\d", ""),
    ]
});

pub fn is_for_car(text: &str) -> bool {
    names_part(text) || VISCOSITY.test(text) || BRANDS.test(&shape_of(text))
}
pub fn has_food(items: &[Item]) -> bool {
    items.iter().any(|i| i.price.is_some() && FOOD.test(&shape_of(&i.text)))
}

/// What a business does that writes its trade into its name.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Trade {
    Wash,
    Tow,
    Shop,
}
static TRADES: LazyLock<Vec<(Trade, Re)>> = LazyLock::new(|| {
    vec![
        (
            Trade::Shop,
            says(&[
                "dent repair",
                "hail repair",
                "upholstery",
                "window tinting",
                "radiator service",
                "truck repair",
                "diesel repair",
                "diesel service",
                "auto repair",
                "auto care",
                "auto service",
                "automotive",
                "car care",
                "service center",
                "tire",
                "tires",
                "garage",
                "lube",
                "oil change",
                "collision",
                "body shop",
                "auto body",
                "auto glass",
                "transmission",
                "transmissions",
                "muffler",
                "mufflers",
                "brakes",
                "alignment",
                "mechanic",
                "autoworks",
                "auto clinic",
                "auto center",
                "locksmith",
                "locksmiths",
                "windshield repair",
            ]),
        ),
        (Trade::Wash, says(&["car wash", "auto wash", "auto spa", "detailing", "hand wash", "express wash"])),
        (Trade::Tow, says(&["towing", "recovery", "roadside", "wrecker"])),
    ]
});

pub fn trade_of(lines: &[Line]) -> Option<Trade> {
    let top = lines.iter().take(7).map(|l| shape_of(&l.text)).collect::<Vec<_>>();
    TRADES.iter().find(|(_, rule)| top.iter().any(|s| rule.test(s))).map(|(trade, _)| *trade)
}

fn word_count(text: &str) -> usize {
    re!(r"\s+", "").split(trim(text)).len()
}

/// 'Estimate: 0.00' in the head of a bill only asks for an amount.
fn is_field(line: &Line, index: usize) -> bool {
    let text = &line.cells[index].text;
    re!(r":\W*0?\.00\W*$|\$\W*$", "").test(text)
        || (re!(r":\W*$", "").test(text) && line.cells.get(index + 1).is_some_and(|c| re!(r"^\W*0?\.00\W*$", "").test(&c.text)))
}

/// The short texts at the top of a paper, above its first sum.
fn titles_of(lines: &[Line], amounts: &[Amount]) -> Vec<String> {
    let Some(first) = lines.first() else { return vec![] };
    let sum = amounts.iter().find(|a| matches!(a.kind, BeforeTax | Total | Payment | Balance | Tax)).map_or(usize::MAX, |a| a.line.at);
    lines
        .iter()
        .filter(|l| l.page == first.page && l.at < first.at + 16 && l.at < sum)
        .flat_map(|l| l.cells.iter().enumerate().filter(move |(i, _)| !is_field(l, *i)).map(|(_, c)| shape_of(&c.text)))
        .filter(|s| word_count(s) < 7)
        .collect()
}

fn is_title(titles: &[String], rule: &Re) -> bool {
    titles.iter().any(|t| rule.test(t) && !NO_TITLE.test(t))
}
fn is_paid_on(lines: &[Line], amounts: &[Amount]) -> bool {
    amounts.iter().any(|a| a.kind == Payment && a.value != 0.) || lines.iter().any(|l| PAID.test(&shape_of(&l.text)))
}

/// Whether somebody had to pay what it adds up. A list of what is recommended can have a total too.
pub fn is_bill(lines: &[Line], amounts: &[Amount]) -> bool {
    is_title(&titles_of(lines, amounts), &INVOICE) || is_paid_on(lines, amounts)
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Offer {
    Yes,
    Maybe,
    No,
}

/// Whether nothing was done yet. Maybe if the paper calls itself an offer and a bill.
pub fn is_offer(lines: &[Line], amounts: &[Amount]) -> Offer {
    let titles = titles_of(lines, amounts);
    let shapes = lines.iter().map(|l| shape_of(&l.text)).collect::<Vec<_>>();
    let has = |rule: &Re| shapes.iter().any(|s| rule.test(s));
    if has(&CLOSED) {
        return Offer::No;
    }
    let is_paid = is_paid_on(lines, amounts);
    // 'Customer approved work' on a bill tells how it came to it.
    let is_called = is_title(&titles, &OFFER)
        || (!is_title(&titles, &INVOICE) && titles.iter().any(|t| APPROVAL.test(t)))
        || amounts.iter().any(|a| SIGNED.test(&shape_of(&a.label)));
    let is_talk = (has(&TALKS_OFFER) || has(&PRICED_OFFER)) && !lines.iter().any(|l| moods_of(&l.text).contains(&Mood::Done) && names_part(&l.text));
    let points = 3 * is_called as i32
        + 2 * is_talk as i32
        + has(&SAYS_OFFER) as i32
        + 2 * has(&SURELY_OFFER) as i32
        + amounts.iter().any(|a| a.kind == Total && OFFER.test(&shape_of(&a.label))) as i32
        - 2 * is_title(&titles, &BILL) as i32
        - 3 * is_paid as i32;
    if points > 1 {
        Offer::Yes
    } else if points > 0 && is_called {
        Offer::Maybe
    } else {
        Offer::No
    }
}

/// Whether it goes with the car into the shop, before there is a bill.
pub fn is_order(lines: &[Line], amounts: &[Amount]) -> bool {
    let titles = titles_of(lines, amounts);
    titles.iter().any(|t| ORDER.test(t))
        && !titles.iter().any(|t| INVOICE.test(t))
        && !amounts.iter().any(|a| a.value > 0. && matches!(a.kind, Total | Balance | Payment))
}

/// What a paper is about as a whole, because it is a card, a certificate or the printout of a machine.
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Topic {
    pub job: String,
    pub line: Line,
    /// The test wasn't passed, or it is only a reminder.
    pub is_open: bool,
}

static TITLES: LazyLock<Vec<(&str, Re)>> = LazyLock::new(|| {
    vec![
        (
            "insurance",
            says(&[
                "evidence of insurance",
                "proof of insurance",
                "insurance card",
                "insurance identification card",
                "insurance id card",
                "insurance identification",
                "certificate of insurance",
                "auto id card",
                "insurance declarations",
                "policy declarations",
                "declarations page",
                "evidence of liability",
            ]),
        ),
        (
            "registration",
            says(&[
                "vehicle registration",
                "registration card",
                "registration renewal",
                "registration certificate",
                "registration receipt",
                "certificate of registration",
                "registration validation",
                "registration and title",
                "renewal of registration",
            ]),
        ),
        (
            "inspection",
            says(&[
                "missions inspection",
                "emissions inspection",
                "emission inspection",
                "emissions test",
                "emission test",
                "emissions report",
                "smog check",
                "smog test",
                "smog inspection",
                "smog certificate",
                "safety inspection",
                "state inspection",
                "annual inspection",
                "inspection certificate",
                "certificate of inspection",
                "certificate of compliance",
                "vehicle inspection report",
            ]),
        ),
        (
            "look-over",
            says(&[
                "multi point",
                "report card",
                "health check",
                "health report",
                "vehicle health",
                "courtesy inspection",
                "courtesy check",
                "vehicle inspection",
                "inspection sheet",
                "inspection report",
                "vehicle check",
                "vehicle report",
                "inspection checklist",
            ]),
        ),
        ("battery-check", says(&["battery test", "battery tester", "battery report", "battery check", "battery analysis"])),
    ]
});
static ANGLES: LazyLock<Vec<Re>> = LazyLock::new(|| vec![says(&["camber"]), says(&["caster"]), says(&["toe", "total toe"])]);

pub fn topic_of(lines: &[Line], items: &[Item], amounts: &[Amount]) -> Option<Topic> {
    let first = lines.first()?;
    let top = lines.iter().filter(|l| l.page == first.page && (l.at as f64) < 12f64.max(lines.len() as f64 * 0.45)).collect::<Vec<_>>();
    let all = lines.iter().map(|l| l.shape.as_str()).collect::<Vec<_>>().join("\n");
    let is_priced = items.iter().filter(|i| i.price.is_some()).map(|i| &i.line).collect::<Vec<_>>();
    // Many garages have 'State inspection' in their letterhead.
    let is_bill = items.iter().any(|i| i.price.is_some_and(|p| p > 0.) && mentions_in(&i.text).iter().any(|m| m.job != "inspection"));
    for &(job, ref rule) in TITLES.iter() {
        let is_named = |shape: &str| rule.test(shape) && word_count(shape) < 13 && !NO_TOPIC.test(shape);
        let Some(&line) = top.iter().find(|&&l| !is_priced.contains(&l) && l.cells.iter().any(|c| is_named(&shape_of(&c.text)))) else { continue };
        if job == "insurance" && !POLICY.test(&all) {
            continue;
        }
        if job == "inspection" && (!OFFICIAL.test(&all) || is_bill) {
            continue;
        }
        if job == "battery-check" && !MEASURED.test(&all) {
            continue;
        }
        if job == "look-over" && amounts.iter().any(|a| a.kind == Total && a.value > 0.) {
            continue;
        }
        let is_failed = job == "inspection" && top.iter().any(|l| FAILED.test(&l.shape));
        let is_settled = lines.iter().any(|l| SETTLED.test(&l.shape) && !UNPAID.test(&l.shape)) || (job == "insurance" && PROOF.test(&all));
        let is_notice = matches!(job, "registration" | "insurance") && (NOT_YET.test(&all) || (NOTICE.test(&all) && !is_settled));
        return Some(Topic { job: job.into(), line: line.clone(), is_open: is_failed || is_notice });
    }
    let aligned = lines.iter().find(|l| ANGLE.test(&l.shape))?;
    (ANGLES.iter().filter(|r| r.test(&all)).count() > 1 && BEFORE.test(&all) && AFTER.test(&all)).then(|| Topic {
        job: "alignment".into(),
        line: aligned.clone(),
        is_open: false,
    })
}

#[skip_serializing_none]
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Paper {
    pub lines: Vec<Line>,
    pub items: Vec<Item>,
    pub amounts: Vec<Amount>,
    pub told: Vec<Told>,
    pub has_odometer: bool,
    pub has_fuel: bool,
    pub is_order: bool,
    pub topic: Option<Topic>,
    pub trade: Option<Trade>,
}

fn store_signs(lines: &[Line]) -> usize {
    STORE.iter().filter(|rule| lines.iter().any(|l| rule.test(&l.shape))).count()
}
fn is_store(lines: &[Line], has_odometer: bool, stores: usize) -> bool {
    stores > 2 && !has_odometer && !lines.iter().any(|l| WORKSHOP.test(&l.shape))
}
/// Whether a store has printed it, and nobody who works on cars.
pub fn is_store_on(lines: &[Line], has_odometer: bool) -> bool {
    is_store(lines, has_odometer, store_signs(lines))
}

pub fn kind_of(p: &Paper) -> VisitKind {
    use VisitKind::{Fuel, Other, Parts, Work};
    if let Some(topic) = &p.topic {
        return if topic.is_open && topic.job != "inspection" { Other } else { Work };
    }
    let lines = &p.lines;
    let stores = store_signs(lines);
    let store = is_store(lines, p.has_odometer, stores);
    let sums = p.amounts.iter().filter(|a| matches!(a.kind, Total | Balance | Payment | BeforeTax | Share)).collect::<Vec<_>>();
    // Whoever got money back has brought something back.
    let is_return = lines.iter().any(|l| l.at < 8 && l.cells.iter().any(|c| RETURN.test(&slice(&l.shape, c.from as isize, Some(c.to as isize)))));
    if sums.iter().any(|a| (a.kind == Total || is_return) && a.value < 0.) && !sums.iter().any(|a| a.value > 0.) {
        return Other;
    }
    let is_advert = sums.is_empty() && lines.iter().filter(|l| COUPON.test(&l.shape)).take(2).count() > 1;
    let is_done = !is_advert && p.told.iter().any(|one| one.is == Meaning::Did && is_work(one, store) && !(p.has_fuel && WASH.test(&shape_of(&one.text))));
    if p.has_fuel && !is_done {
        return Fuel;
    }
    if is_done {
        return Work;
    }
    if sums.is_empty() {
        return if p.is_order && p.has_odometer { Work } else { Other };
    }
    if lines.iter().any(|l| ELSEWHERE.test(&l.shape)) || (lines.iter().any(|l| ENTRY.test(&l.shape)) && lines.iter().any(|l| EXIT.test(&l.shape))) {
        return Other;
    }
    // 'Front brakes  240.00' from a garage. And no store reads the odometer.
    if (p.trade.is_some() && stores < 2) || (p.has_odometer && stores == 0) {
        return Work;
    }
    let rows = p.items.iter().filter(|i| i.price.is_some_and(|price| price >= 0.) && i.is_rule != Some(true)).collect::<Vec<_>>();
    let own = rows.iter().filter(|i| is_for_car(&i.text)).count();
    if own > 1 || own * 4 > rows.len() {
        return Parts;
    }
    if p.trade.is_some() && !store { Work } else { Other }
}

/// Somebody did it, and not only sold what it takes.
fn is_work(one: &Told, is_store: bool) -> bool {
    if one.zone == Some(Zone::Note) {
        return true;
    }
    let text = &one.text;
    let shape = shape_of(text);
    if one.moods.contains(&Mood::Done) && !one.moods.contains(&Mood::Terms) && (names_part(text) || FITTED.test(&shape)) {
        return true;
    }
    if LABOR.test(&shape) && (names_part(text) || one.item.price.is_some_and(|p| p > 0.)) && !is_store {
        return true;
    }
    if one.item.price.is_none() || GOODS.test(&shape) {
        return false;
    }
    FITTED.test(&shape) || (!is_store && (CHARGED.test(&shape) || mentions_in(text).iter().any(|m| !matches!(m.how, Deed::Named | Deed::Mount))))
}

bridge! {
"isForCar"=>|g|say(is_for_car(&g.get::<String>(0)?)),
"hasFood"=>|g|say(has_food(&g.get::<Vec<Item>>(0)?)),
"tradeOf"=>|g|or_undefined(trade_of(&g.get::<Vec<Line>>(0)?)),
"isBill"=>|g|say(is_bill(&g.get::<Vec<Line>>(0)?,&g.get::<Vec<Amount>>(1)?)),
"isOffer"=>|g|say(is_offer(&g.get::<Vec<Line>>(0)?,&g.get::<Vec<Amount>>(1)?)),
"isOrder"=>|g|say(is_order(&g.get::<Vec<Line>>(0)?,&g.get::<Vec<Amount>>(1)?)),
"topicOf"=>|g|or_undefined(topic_of(&g.get::<Vec<Line>>(0)?,&g.get::<Vec<Item>>(1)?,&g.get::<Vec<Amount>>(2)?)),
"isStoreOn"=>|g|say(is_store_on(&g.get::<Vec<Line>>(0)?,g.get(1)?)),
"kindOf"=>|g|say(kind_of(&g.get(0)?)),
}
