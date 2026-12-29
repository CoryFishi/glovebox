//! What the visit cost. A total is only trusted if the other amounts on the paper lead to it too.
use super::{
    paper::{About, Said},
    visit_lines::*,
    visit_moods::is_work_beside,
};
use crate::sort::InOrder;
use crate::{
    js::{
        Re,
        num::{number, round},
        text::{len, slice, trim, trim_start},
    },
    records::Money,
    same::Same,
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::{ops::Deref, sync::LazyLock};
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Saved,
    Rate,
    #[serde(rename = "before tax")]
    BeforeTax,
    Part,
    Tax,
    Change,
    Payment,
    Fee,
    Discount,
    Balance,
    Total,
    #[default]
    Item,
    /// What an insurance or a warranty pays, and what is left for the owner.
    Insured,
    Share,
    /// What it would cost if somebody wanted it: 'Total of recommended repairs'.
    Offered,
}
use Kind::*;
pub type Amount = Same<AmountOnPaper>;
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct AmountOnPaper {
    #[serde(flatten)]
    pub place: Place,
    pub value: f64,
    /// What it is in, if a sign tells: '$'.
    pub mark: String,
    pub kind: Kind,
    /// The words before it.
    pub label: String,
    /// How much its label sounds like the one amount that counts.
    pub rank: f64,
}
impl Deref for AmountOnPaper {
    type Target = Place;
    fn deref(&self) -> &Place {
        &self.place
    }
}
static AMOUNT: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![\w.,/:#*%-])(?<open>\()?\s?(?<minus>[-–—]\s?)?(?<mark>US\$|CA?\$|[$£€S]|USD|CAD|EUR|GBP)?\s?(?<minus2>[-–—]\s?)?(?:(?:(?<whole>\d{1,3}(?:[.,][^\S\t]?\d{3})+|\d{1,6}) ?)?\.[^\S\t]?(?<cents>\d\d)|(?<whole2>\d{1,3}(?:[. ]\d{3})+|\d{1,6}),(?<cents2>\d\d)|(?<=[$£€]\s?-?)(?<whole3>\d{1,3}(?:,\d{3})+|\d{1,5}))(?!\d|\s?%|[.,:/]\d)(?<after>\s?[-–](?![\w.])|\s?CR\b|\)|\s?(?:€|EUR\b))?",
        "g",
    )
});
/// Not money: '0.31°', '4.60 mm', '1.50 hrs'.
static UNIT: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^\s?(?:[°º]|(?:mm|cm|deg|volts?|psi|gals?|gallons?|lit(?:er|re)s?|qts?|quarts?|lbs?|hrs?|hours?|miles?|cca)(?![a-z]))", "i"));
/// The price of one of something, or of an hour: '2 @ 45.00', '$35 a day'.
static EACH: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^ ?(?:\/ ?[a-z]|per |an? (?:day|hour|week|month|year|gallon|mile|tire|wheel|piece)|each(?![a-z])|ea(?![a-z]))", "i"));
/// Where the total of a part of the paper stands: 'TOTAL LINE A', 'JOB# 2 TOTAL', 'TOTAL - MISC'. Written as `Line.shape` has it.
static PART_OF_IT: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![a-z])(?:job|llne|sectlon|ltem|operatlon|op|concern)[ #:.]*(?:[a-z\d]{1,3}[ \d:]*)?totals?|totals?[ -]+(?:(?:job|llne|sectlon|ltem|operatlon|op|concern)|mlsc|parts?|labor)(?![a-z]{2})",
        "",
    )
});
static RATE: LazyLock<Re> = LazyLock::new(|| says_only(&["rate", "labor rate", "labour rate", "shop rate", "hourly rate", "rate hr", "rate hour"]));
/// 'Total (excluding tax)' without its beginning.
static CUT_OFF: LazyLock<Re> = LazyLock::new(|| Re::new(r"^[^a-z(]*tax\)[^a-z]*$", ""));
/// 'Oil change due' isn't about money.
static OF_CAR: LazyLock<Re> = LazyLock::new(|| says(&["oil change", "filter change", "fluid change", "coolant change", "belt change", "tire change"]));
static NOT_COVERED: LazyLock<Re> = LazyLock::new(|| says(&["not covered", "isn t covered", "wasn t covered", "not be covered", "not paid"]));
static FOR_DISPOSAL: LazyLock<Re> = LazyLock::new(|| says(&["for disposal"]));
static AT_LAST: LazyLock<Re> =
    LazyLock::new(|| says(&["prepare", "prepared", "prep", "ready", "strip", "stripped", "retire", "retired", "decommission", "decommissioned"]));
static LEFT_OVER: LazyLock<Re> = LazyLock::new(|| {
    says(&["tire", "tires", "oil", "battery", "batteries", "fluid", "fluids", "coolant", "antifreeze", "filter", "filters", "waste", "used parts", "old parts"])
});
static SUM: LazyLock<Re> = LazyLock::new(|| says(&["total", "totals", "ttl", "subtotal", "sub total", "sum", "amount", "cost"]));
static UNWANTED: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "recommended",
        "recommendation",
        "recommendations",
        "suggested",
        "suggestions",
        "declined",
        "deferred",
        "refused",
        "postponed",
        "optional",
        "not approved",
        "not authorized",
        "not done",
        "if approved",
    ])
});
static WHOLE: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![\w.,/:#*%-])(\d{1,3}(?:,\d{3})+|\d{1,5})\s*$", ""));
/// Some papers have a row of names and the amounts below it. The table of the work has a column named 'Total' too, but no tax.
static HEADER: LazyLock<Re> = LazyLock::new(|| says(&["tax", "subtotal", "sub total", "gallons", "fuel total"]));
static OFFERED: LazyLock<Re> = LazyLock::new(|| says(&["estimate", "estimated", "est", "quote", "quoted", "proposal"]));
static PAID: LazyLock<Re> = LazyLock::new(|| says(&["paid", "payment received"]));
/// A payment that isn't the whole price.
static PARTLY: LazyLock<Re> = LazyLock::new(|| says(&["deposit", "down payment", "gift card", "prepaid", "financed", "credit"]));
static CANADIAN: LazyLock<Re> = LazyLock::new(|| says(&["gst", "hst", "pst", "qst", "tps", "tvq"]));

fn each(p: &Place) -> bool {
    re!(r"@\s?$").test(slice(&p.line.text, 0, Some(p.from as isize))) || EACH.test(slice(&p.line.text, p.to as isize, None))
}
/// The first one that fits a label tells what the amount is. A word that is on other lines too has to stand alone: 'Change', but not 'Oil change'.
static KINDS: LazyLock<Vec<(Kind, Vec<Re>, f64)>> = LazyLock::new(|| {
    vec![
        (
            Saved,
            vec![says(&[
                "you saved",
                "you save",
                "total savings",
                "savings total",
                "your savings",
                "saved today",
                "savings today",
                "points balance",
                "rewards balance",
                "gift card balance",
                "card balance",
                "account balance",
                "previous balance",
                "points",
            ])],
            0.,
        ),
        (
            Rate,
            vec![
                says(&[
                    "price gal",
                    "price gallon",
                    "per gallon",
                    "per gal",
                    "ppg",
                    "ppu",
                    "labor rate",
                    "hourly rate",
                    "per hour",
                    "per axle",
                    "shop rate",
                    "unit price",
                    "price unit",
                ]),
                says_only(&["rate", "price"]),
            ],
            0.,
        ),
        (
            BeforeTax,
            vec![
                says(&[
                    "sub total",
                    "subtotal",
                    "subtotals",
                    "sub ttl",
                    "before tax",
                    "taxable amount",
                    "total taxable",
                    "taxable",
                    "pretax total",
                    "net total",
                    "merchandise",
                    "non taxable",
                    "excl vat",
                    "ex vat",
                    "excl tax",
                    "excluding tax",
                    "without tax",
                ]),
                says_only(&["sub", "sub tot", "subtot", "subtl", "net", "net amount", "total net"]),
            ],
            0.,
        ),
        (
            Insured,
            vec![says(&[
                "by insurance",
                "by insurer",
                "insurance pay",
                "insurance pays",
                "insurance paid",
                "insurance payment",
                "insurance portion",
                "insurance share",
                "insurance total",
                "insurance company",
                "paid by insurance",
                "paid by ins",
                "billed to insurance",
                "bill to insurance",
                "less insurance",
                "due from insurance",
                "covered by insurance",
                "insurer pays",
                "insurer paid",
                "paid by insurer",
                "claim payment",
                "warranty pays",
                "warranty paid",
                "warranty company",
                "paid by warranty",
                "covered by warranty",
                "billed to warranty",
                "less warranty",
                "contract pays",
                "contract paid",
                "paid by contract",
                "covered by contract",
                "goodwill",
            ])],
            0.,
        ),
        (Share, vec![says(&["deductible"])], 0.),
        (
            Share,
            vec![says(&[
                "customer pay",
                "customer pays",
                "customer owes",
                "customer portion",
                "customer share",
                "customer responsibility",
                "customer amount",
                "due from customer",
                "your portion",
                "your share",
                "owner pays",
                "owner portion",
                "owner owes",
            ])],
            3.,
        ),
        (Total, vec![says(&["total incl", "total inc", "total including", "total with tax", "total after tax", "total w tax"])], 3.),
        (Tax, vec![says(&["tax", "taxes", "gst", "hst", "pst", "qst", "tps", "tvq", "vat", "mwst"]), says_only(&["state", "local", "city", "county"])], 0.),
        (
            Part,
            vec![says(&[
                "total parts",
                "parts total",
                "parts subtotal",
                "total labor",
                "labor total",
                "labor subtotal",
                "total labour",
                "labour total",
                "total sublet",
                "total gog",
                "total g.o.g",
                "total misc",
                "misc total",
                "total supplies",
                "total fees",
                "fees total",
                "total services",
                "total materials",
                "total discount",
                "total discounts",
                "total hours",
                "total items",
                "total qty",
                "total gallons",
                "total pieces",
                "item total",
                "total coupons",
                "parts amount",
                "labor amount",
                "sublet amount",
                "warranty total",
                "total warranty",
                "internal total",
                "total internal",
                "warranty pay",
                "service total",
                "total for this job",
                "total for job",
            ])],
            0.,
        ),
        (Change, vec![says(&["change due", "cash back", "your change"]), says_only(&["change", "cash change", "change given"])], 0.),
        (Total, vec![says(&["total paid", "amount paid", "paid in full", "amount charged", "total charged"])], 1.5),
        (
            Payment,
            vec![
                says(&[
                    "tendered",
                    "visa",
                    "mastercard",
                    "master card",
                    "amex",
                    "american express",
                    "debit",
                    "credit card",
                    "card payment",
                    "deposit",
                    "down payment",
                    "payment",
                    "payments",
                    "gift card",
                    "contactless",
                    "apple pay",
                    "google pay",
                    "zelle",
                    "venmo",
                    "paypal",
                    "cash app",
                    "paid",
                    "prepaid",
                    "check no",
                    "financed",
                    "cfna",
                    "synchrony",
                    "fleet card",
                    "store card",
                ]),
                says_only(&["cash", "check", "cheque", "credit", "card", "discover", "mc", "approved", "ach", "synchrony", "affirm"]),
            ],
            1.,
        ),
        (
            Total,
            vec![says(&[
                "please pay",
                "pay this amount",
                "this amount",
                "grand total",
                "invoice total",
                "total invoice",
                "total due",
                "total amount",
                "total to pay",
                "amount to pay",
                "customer total",
                "total customer",
                "you pay",
                "total sale",
                "sale total",
                "total price",
                "order total",
                "total order",
                "net amount due",
                "estimate total",
                "total estimate",
                "estimated total",
                "total estimated",
                "quote total",
                "total quote",
                "total cost",
                "final total",
                "final cost",
                "repair total",
                "total repair",
                "total repairs",
                "ticket total",
                "receipt total",
                "purchase total",
                "total purchase",
                "total owed",
                "fuel total",
                "fuel sale",
                "total fuel",
            ])],
            3.,
        ),
        (
            Balance,
            vec![
                says(&[
                    "balance due",
                    "bal due",
                    "amount due",
                    "amt due",
                    "amount owed",
                    "you owe",
                    "due now",
                    "remaining balance",
                    "left to pay",
                    "still to pay",
                    "still due",
                    "to be paid",
                    "outstanding",
                    "due today",
                ]),
                says_only(&["balance", "due", "net due"]),
            ],
            2.,
        ),
        (Total, vec![says(&["total charges", "total charge"])], 2.),
        (
            Fee,
            vec![
                says(&[
                    "shop supplies",
                    "supplies",
                    "shop materials",
                    "shop material",
                    "fee",
                    "fees",
                    "disposal",
                    "hazardous",
                    "hazmat",
                    "haz waste",
                    "waste oil",
                    "waste disposal",
                    "waste removal",
                    "waste handling",
                    "waste management",
                    "epa",
                    "environmental",
                    "recycling",
                    "surcharge",
                    "freight",
                    "shipping",
                    "handling",
                    "core charge",
                    "core deposit",
                    "core return",
                    "misc charges",
                ]),
                says_only(&["core", "misc", "tip", "waste"]),
            ],
            0.,
        ),
        (
            Discount,
            vec![
                says(&["coupon", "coupons", "discount", "discounts", "promo", "promotion", "rebate", "savings", "markdown", "price match"]),
                Re::new(r"^[^a-z]*less(?![a-z])|(?:\d|%|percent) ?off(?![a-z])", ""),
            ],
            0.,
        ),
        (Total, vec![says(&["total", "totals", "ttl", "totale"])], 2.5),
        (Total, vec![says_only(&["amount", "amt", "invoice amount", "invoice amt", "bill amount", "sale amount", "purchase amount", "purchase", "sale"])], 1.5),
    ]
});
/// 'Prepare van for disposal' is about the whole car, and no fee for old tires.
pub fn is_for_disposal(shape: &str) -> bool {
    FOR_DISPOSAL.test(shape) && AT_LAST.test(shape) && !LEFT_OVER.test(shape)
}
/// 'Front pads replaced, shop supplies incl.' has the price of the pads.
fn along(text: &str, kind: Kind) -> bool {
    is_work_beside(text, |s| {
        let shape = shape_of(s);
        KINDS.iter().any(|(k, r, _)| *k == kind && r.iter().any(|r| r.test(&shape)))
    })
}
/// 'Windshield replaced, billed to insurance': the sum is what somebody else pays, but the work was done.
pub fn tells_work(a: &Amount) -> bool {
    matches!(a.kind, Insured | Share) && along(&a.label, a.kind)
}
/// Text: the same words as they are, if work in them counts.
fn kind_of(words: &str, text: &str) -> (Kind, f64) {
    // The edge of a scan takes the first letter away.
    let shape = re!(r"^[^a-z]*otal(?![a-z])").replace(words, "total");
    if PART_OF_IT.test(&shape) {
        return (Part, 0.);
    }
    if CUT_OFF.test(&shape) {
        return (Total, 1.);
    }
    if SUM.test(&shape) && UNWANTED.test(&shape) {
        return (Offered, 2.);
    }
    for &(kind, ref rules, rank) in KINDS.iter() {
        if !rules.iter().any(|r| r.test(&shape))
            || kind == Change && OF_CAR.test(&shape)
            || kind == Insured && NOT_COVERED.test(&shape)
            || kind == Fee && is_for_disposal(&shape)
        {
            continue;
        }
        if matches!(kind, Fee | Discount | Payment | Tax) && along(text, kind) {
            return (Item, 0.);
        }
        return (kind, rank);
    }
    (Item, 0.)
}
fn amount(whole: Option<&str>, cents: Option<&str>) -> f64 {
    let whole: String = whole.unwrap_or_default().chars().filter(char::is_ascii_digit).collect();
    number(&format!("{}.{}", if whole.is_empty() { "0" } else { &whole }, cents.unwrap_or("0")))
}
/// All amounts of money, from top to bottom, and what each of them is.
pub fn amounts_in(lines: &[Line]) -> Vec<Amount> {
    let mut amounts = written_in(lines);
    without_hours(&mut amounts);
    if amounts.iter().all(price) {
        let whole = whole_in(lines, &amounts);
        if !whole.is_empty() {
            return whole;
        }
    }
    with_fees(&mut amounts);
    with_cover(&mut amounts);
    amounts
}
/// What stands between the total and the owner's part of it, and leaves just that, was paid by somebody else, even if nobody can read who.
fn with_cover(amounts: &mut [Amount]) {
    let Some(first) = amounts.iter().position(|a| a.kind == Total && a.rank >= 2.5) else { return };
    let total = amounts[first].value;
    if total <= 0. {
        return;
    }
    let below = &mut amounts[first + 1..];
    let shares: Vec<_> = below.iter().filter(|s| s.kind == Share && (s.value > 0. || s.rank > 0.)).map(|a| a.value).collect();
    for a in below {
        if a.kind == Item && a.value != 0. && shares.iter().any(|s| same(a.value.abs() + s, total)) {
            *a = a.with(|a| a.kind = Insured)
        }
    }
}
/// Little that is added between the price and the total is a fee, whatever it is called: 'SALE 25.95', 'TAX 1.69', 'OIL 0.75', 'TOTAL 28.39'.
fn with_fees(amounts: &mut [Amount]) {
    let all = counting(amounts);
    let mut fees = vec![];
    for a in all.iter().filter(|a| a.kind == Total && a.rank >= 2.5) {
        if let Some(parts) = addends(a.value, a, &all)
            && let Some(last) = parts.last()
            && matches!(last.kind, BeforeTax | Total)
        {
            let limit = last.value / 10.;
            fees.extend(parts.into_iter().filter(|p| p.kind == Item && p.value < limit))
        }
    }
    for a in amounts {
        if fees.contains(a) {
            *a = a.with(|a| a.kind = Fee)
        }
    }
}
/// Where every price has its '$', the 'TOTAL 20.50' in the notes of a mechanic are hours.
fn without_hours(amounts: &mut [Amount]) {
    let marked: Vec<_> = amounts.iter().filter(|a| !a.mark.is_empty()).collect();
    if marked.len() < 5 || (marked.len() as f64) < amounts.len() as f64 * 0.8 || !marked.iter().any(|a| matches!(a.kind, Total | Balance | Share)) {
        return;
    }
    for a in amounts {
        if a.mark.is_empty()
            && has_words(slice(&a.line.text, a.line.cells.iter().rev().find(|c| c.from <= a.from).map_or(0, |c| c.from) as isize, Some(a.from as isize)))
        {
            *a = a.with(|a| {
                a.kind = Rate;
                a.rank = 0.
            })
        }
    }
}
/// By hand, many leave out the cents: 'pads 190', 'labor 120', and below them 310 or '$310'. They only count if the last one is the sum of the others.
fn whole_in(lines: &[Line], written: &[Amount]) -> Vec<Amount> {
    let mut all = vec![];
    for line in lines {
        let count = all.len();
        all.extend(written.iter().filter(|a| a.line == *line).cloned());
        if count != all.len() {
            continue;
        }
        let Some(m) = WHOLE.exec(&line.digits) else { continue };
        let from = len(&line.digits[..m.start()]);
        let place = place(line, from, from + m.or(1).len());
        let label = before(&place);
        let (kind, rank) = kind_of(label.as_ref().map_or("", |l| &l.shape), "");
        all.push(
            AmountOnPaper { place, value: amount(m.get(1), None), mark: String::new(), label: label.map(|l| l.text.clone()).unwrap_or_default(), kind, rank }
                .into(),
        )
    }
    for (at, total) in all.iter().enumerate().rev() {
        let mut left = total.value;
        for first in (0..at).rev() {
            if left <= 0. {
                break;
            }
            left -= all[first].value;
            if left.abs() < 0.005 && at - first > 1 {
                let mut out = all[first..at].to_vec();
                out.push(if total.kind == Item {
                    total.with(|t| {
                        t.kind = Total;
                        t.rank = 1.5
                    })
                } else {
                    total.clone()
                });
                return out;
            }
        }
    }
    vec![]
}
fn written_in(lines: &[Line]) -> Vec<Amount> {
    let mut out = vec![];
    for line in lines {
        if !line.digits.bytes().any(|b| b.is_ascii_digit()) {
            continue;
        }
        for m in AMOUNT.all(&line.digits) {
            let mark = m.name("mark").unwrap_or_default();
            let after = m.name("after").unwrap_or_default();
            let start = len(&line.digits[..m.start()]);
            let to = start + len(m.all());
            if mark.is_empty() && UNIT.test(slice(&line.text, to as isize, None)) {
                continue;
            }
            let value =
                if let Some(c) = m.name("cents2") { amount(m.name("whole2"), Some(c)) } else { amount(m.name("whole").or(m.name("whole3")), m.name("cents")) };
            let p = place(line, to - len(trim_start(m.all())), to);
            let beside = before(&p);
            let over = if kind_of(beside.as_ref().map_or("", |l| &l.shape), "").0 == Item { name_over(lines, &p) } else { None };
            let label = over.or(beside).or_else(|| above(lines, &p).filter(|l| HEADER.test(&l.place.line.shape)));
            let minus = m.name("minus").is_some() || m.name("minus2").is_some() || re!("[-–]|CR").test(after);
            let words = label.as_ref().map_or("", |l| l.text.as_str());
            let (mut kind, mut rank) = kind_of(label.as_ref().map_or("", |l| &l.shape), if minus { "" } else { words });
            // '(10.00)' in a column is less, but 'Wiper blades ($48)' only tells the price.
            let remark = kind == Item && re!(r"[A-Za-z]{2}[^\t]*$").test(slice(&line.text, 0, Some(start as isize)));
            let less = minus || m.name("open").is_some() && after == ")" && !remark;
            // On a form, the price of an hour stands next to the name of the customer.
            if kind == Item && (each(&p) || above(lines, &p).is_some_and(|l| RATE.test(&l.shape))) {
                kind = Rate;
                rank = 0.
            }
            let mark = match mark {
                "S" => "$",
                "" => re!("€|EUR").exec(after).map_or("", |m| m.all()),
                s => s,
            };
            out.push(AmountOnPaper { place: p, value: if less { -value } else { value }, mark: mark.into(), label: words.into(), kind, rank }.into())
        }
    }
    out
}
/// Some forms have a narrow column with each name above its amount: 'TOTAL:', and below it '312.40'.
fn name_over(lines: &[Line], p: &Place) -> Option<Label> {
    let line = &p.line;
    let over = lines.get(line.at.checked_sub(1)?)?;
    let own = line.cells.last()?;
    let name = over.cells.last()?;
    if over.page != line.page || own.from > p.from || has_words(&own.text) || !re!(r"[a-z] ?:\s*$", "i").test(&name.text) {
        return None;
    }
    let right = line.middle - over.middle < 2.5 * line.height.max(over.height) && name.left < own.right && own.left - name.right < 0.1;
    let shape = shape_of(&name.text);
    (right && !matches!(kind_of(&shape, "").0, Item | Rate))
        .then(|| LabelOnPaper { text: name.text.clone(), shape, where_: Where::Above, place: place(over, name.from, name.to) }.into())
}
/// What an amount adds to the sum below it. A discount is less, with or without a minus.
fn added(a: &Amount) -> f64 {
    if a.kind == Discount { -a.value.abs() } else { a.value }
}
fn same(a: f64, b: f64) -> bool {
    (a - b).abs() < 0.005
}
/// The amounts that count, one for each thing. In '1.50  140.00  210.00' only the last does.
fn counting(amounts: &[Amount]) -> Vec<Amount> {
    amounts.iter().enumerate().filter(|(i, a)| amounts.get(i + 1).is_none_or(|b| a.line != b.line || a.label != b.label)).map(|(_, a)| a.clone()).collect()
}
fn not_added(k: Kind) -> bool {
    matches!(k, Saved | Rate | Payment | Change | Balance | Insured | Share | Offered)
}
/// The amounts right above this one that add up to the sum, or nothing.
fn addends(sum: f64, total: &Amount, amounts: &[Amount]) -> Option<Vec<Amount>> {
    let mut found = vec![];
    let mut all = 0.;
    let at = amounts.iter().position(|a| a == total)?;
    for a in amounts[..at].iter().rev() {
        if found.len() >= 60 {
            break;
        }
        if not_added(a.kind) || total.kind == Payment && a.kind == Total {
            continue;
        }
        // The same total once more proves that it was read right, but not that it is the total.
        if found.is_empty() && a.kind == Total && same(a.value, sum) {
            continue;
        }
        found.push(a.clone());
        all += added(a);
        if !same(all, sum) {
            continue;
        }
        // If everything on the paper is 0.00, it was free.
        if found.iter().filter(|p| p.value != 0.).count() > 1
            || found.iter().any(|p| p.kind == BeforeTax)
            || found.len() > 2 && found.iter().any(|p| p.kind == Tax)
        {
            return Some(found);
        }
    }
    None
}
fn price(a: &Amount) -> bool {
    matches!(a.kind, Total | Balance | Payment)
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EndOfBill {
    pub line: Line,
    pub is_complete: bool,
}
/// The last sum of a bill, and whether the prices above it are all that it is made of.
pub fn end_of_bill(amounts: &[Amount]) -> Option<EndOfBill> {
    let all = counting(amounts);
    let sums: Vec<_> = all.iter().filter(|a| price(a) || matches!(a.kind, BeforeTax | Share)).collect();
    let last = sums.last()?;
    let above: Vec<_> = all.iter().filter(|a| a.kind == Item && a.line.at < last.line.at).collect();
    if above.is_empty() {
        // 'Your total was $189.47' can stand above its prices, but also above those of an offer.
        let below = all.iter().filter(|a| a.line.at > last.line.at && !not_added(a.kind)).map(added).sum();
        return (!same(below, last.value)).then(|| EndOfBill { line: last.line.clone(), is_complete: false });
    }
    let complete =
        sums.iter().any(|s| addends(s.value, s, &all).is_some_and(|p| p.iter().any(|a| a.kind == Item)) || above.len() == 1 && same(above[0].value, s.value));
    Some(EndOfBill { line: last.line.clone(), is_complete: complete })
}
/// Cameras see a 5 or an 8 in a '$'. If only the number without it is the sum of what stands above or stands there once more, that is what was meant.
fn read_as(a: &Amount, amounts: &[Amount]) -> (f64, Option<Vec<Amount>>) {
    let parts = addends(a.value, a, amounts);
    let text = trim(slice(&a.line.digits, a.from as isize, Some(a.to as isize)));
    if parts.is_some() || !re!(r"^[58],?\d").test(text) {
        return (a.value, parts);
    }
    let value = number(&re!(r"[^\d.]", "g").replace(&text[1..], ""));
    let others = addends(value, a, amounts);
    if others.is_some() || amounts.iter().any(|a| price(a) && same(a.value, value)) { (value, others) } else { (a.value, parts) }
}
#[skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bill {
    pub lines: Vec<Line>,
    pub amounts: Vec<Amount>,
    /// What the pump's own numbers come to.
    pub fuel: Option<f64>,
    /// Nothing was done yet, so what the insurance is going to pay belongs to it.
    pub is_offer: bool,
}
/// What a pump shows is off by a cent or two, because it rounds the gallons and the price.
fn is_pumped(fuel: Option<f64>, v: f64) -> bool {
    fuel.is_some_and(|f| (f - v).abs() < 0.021)
}
/// An amount that can be what the visit cost.
struct Found {
    value: f64,
    amount: Amount,
    sure: bool,
    or: Vec<f64>,
}
/// 'PLEASE PAY THIS AMOUNT' in small print can be hard to read, but nothing else is the sum of all charges and the tax.
fn unnamed(a: &Amount, amounts: &[Amount]) -> bool {
    a.kind == Item
        && a.value > 0.
        && addends(a.value, a, amounts).is_some_and(|p| p.iter().any(|a| a.kind == Tax) && p.iter().any(|a| matches!(a.kind, BeforeTax | Total)))
}
/// Whoever writes it down for himself has no word for it: 'Oil change  $38.00'. A certificate may only name its fee.
fn only_price(a: &Amount, amounts: &[Amount], lines: &[Line]) -> bool {
    if amounts.len() != 1 || lines.len() > 15 || a.value <= 0. {
        return false;
    }
    if a.kind == Item {
        !a.mark.is_empty()
    } else {
        a.kind == Fee && a.label.split(' ').count() < 5 && trim(slice(&a.line.text, a.to as isize, None)).is_empty()
    }
}
struct Candidate<'a> {
    amount: &'a Amount,
    value: f64,
    parts: Option<Vec<Amount>>,
    agreeing: usize,
    rank: f64,
    points: f64,
    other: bool,
}
/// The total of the paper: the amount whose name sounds most like it, and to which the others lead.
fn total_of(amounts: &[Amount], bill: &Bill) -> Option<Found> {
    let offer = bill.is_offer;
    let fuel = bill.fuel;
    let covered = covered_by(amounts) > 0.;
    let change = amounts.iter().rev().find(|a| a.kind == Change).map(|a| a.value);
    let payments: Vec<_> = amounts.iter().filter(|a| a.kind == Payment).collect();
    let paid = payments.iter().any(|p| p.value > 0.) || bill.lines.iter().any(|l| PAID.test(&l.shape));
    let mut candidates = vec![];
    for a in amounts {
        if a.value < 0.
            || !(price(a)
                || offer && a.kind == Offered
                || a.kind == Share && a.rank > 0. && (!covered || left(a, amounts))
                || unnamed(a, amounts)
                || only_price(a, amounts, &bill.lines))
        {
            continue;
        }
        let (value, parts) = read_as(a, amounts);
        let agreeing = amounts.iter().filter(|&b| b != a && price(b) && same(b.value, value)).count()
            + usize::from(change.is_some_and(|c| payments.iter().any(|p| same(p.value - c, value))))
            + if is_pumped(fuel, value) { 2 } else { 0 };
        let has = |k| parts.as_ref().is_some_and(|p| p.iter().any(|a| a.kind == k));
        // What is left after a payment isn't what the visit cost.
        let rest = a.kind == Balance && (paid || value == 0.);
        let given = a.kind == Payment && change.is_some_and(|c| c > 0.);
        // The offer for more work stands below the bill for what was done.
        let shape = shape_of(&a.label);
        let other = !offer && OFFERED.test(&shape);
        // 'FEE PAID  $17.00' is all that some receipts say.
        let all = a.kind == Payment
            && PAID.test(&shape)
            && !PARTLY.test(&shape)
            && amounts.iter().all(|b| b.value <= value && !matches!(b.kind, Total | Balance | BeforeTax));
        let rank = if other {
            0.
        } else if all || matches!(a.kind, Item | Fee) || has(BeforeTax) {
            a.rank.max(1.5)
        } else {
            a.rank
        };
        let points = rank
            + if parts.is_some() { 3. } else { 0. }
            + if has(Tax) { 1. } else { 0. }
            + agreeing.min(2) as f64
            + if !offer && left(a, amounts) { 3. } else { 0. }
            - if rest && !covered || given || other { 4. } else { 0. }
            + a.line.at as f64 / 1e4;
        candidates.push(Candidate { amount: a, value, parts, agreeing, rank, points, other })
    }
    candidates.order_by(|a, b| b.points.total_cmp(&a.points));
    let first = candidates.first()?;
    // The offer for more work can have a total as well, but only one of them was paid.
    let as_paid = |v| payments.iter().any(|p| same(p.value, v)) || same(payments.iter().map(|p| p.value).sum(), v);
    let best = if offer || first.amount.kind != Total || as_paid(first.value) {
        first
    } else {
        candidates.iter().find(|c| c.amount.kind == Total && c.value > 0. && as_paid(c.value)).unwrap_or(first)
    };
    let a = best.amount;
    let value = best.value;
    let parts = best.parts.as_deref();
    // An amount that another one is made of is only a part of the total.
    let own = !offer && left(a, amounts);
    // What the owner had to pay can stand below the total. If it's less and nobody can read who paid the rest, one of the two is wrong.
    let mut or = vec![];
    if !own {
        for c in &candidates {
            let b = c.amount;
            let rival =
                b.kind == Total && (c.rank >= 2. || c.parts.is_some()) || b.kind == Share && a.kind == Total && b.line.at > a.line.at && !offer && !covered;
            if !same(c.value, value) && rival && !c.other && !parts.is_some_and(|p| p.contains(b)) && !or.contains(&c.value) {
                or.push(c.value)
            }
        }
    }
    let again = a.kind == Total && (best.agreeing > 0 || amounts.iter().any(|b| b.line != a.line && same(b.value, value)));
    let proven = parts.is_some() || best.agreeing > 1 || again || own;
    let free = value == 0. && amounts.iter().all(|b| b.value == 0. || matches!(b.kind, Saved | Rate));
    let photo = a.line.is_photo;
    // Nothing on a bill costs more than all of it, unless something was taken off. An offer can stand right below, and on a photo the rows are easily mixed up.
    let odd = parts.is_none()
        && !own
        && if value == 0. {
            !free
        } else {
            best.agreeing == 0
                && amounts.iter().any(|b| {
                    matches!(b.kind, Item | BeforeTax | Tax | Fee | Payment)
                        && b.line.at < a.line.at.saturating_add(if photo { 3 } else { 1 })
                        && b.value > value + 0.005
                })
                && !amounts.iter().any(|b| b.kind == Discount)
        };
    // A number on a photo that nothing proves only counts if it is the only one.
    let only = amounts.iter().all(|b| b == a || matches!(b.kind, Saved | Rate));
    let clear = if proven || free { clearness(a) > LEGIBLE } else { clearness(a) > CLEAR && (only || !photo) };
    let elsewhere = |well: fn(&Amount) -> bool| amounts.iter().any(|b| b != a && same(b.value, value) && well(b));
    // '600' was 6.00 before the camera lost the point. It loses all of them on some photos, so only an amount with cents proves one without.
    let whole = photo && value != 0. && !has_cents(a) && !parts.is_some_and(|p| p.iter().any(has_cents)) && !elsewhere(has_cents);
    let torn = is_split(a) && parts.is_none() && !elsewhere(|b| !is_split(b));
    // One of the three numbers was misread, and nobody knows which.
    let against = photo && fuel.is_some() && !amounts.iter().any(|b| is_pumped(fuel, b.value));
    let sure = best.rank >= 1.5 && or.is_empty() && !odd && !against && (is_pumped(fuel, value) || !(whole || torn)) && clear;
    if against
        && let Some(f) = fuel
        && !or.contains(&f)
    {
        or.push(f)
    }
    Some(Found { value, amount: a.clone(), sure, or })
}

/// What the total is made of. If it isn't sure, only what costs more than all of it tells something.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Charged {
    /// Whatever else stands beside these prices, somebody had to pay them.
    #[serde(with = "prices")]
    pub prices: Vec<Amount>,
    /// The total is made of nothing else, so nobody has paid any other price on the paper.
    pub is_all: bool,
    /// Nothing if there are two bills on the paper and no payment tells which of them counts.
    pub is_paid: bool,
    /// With what an insurance or the maker has paid.
    pub total: f64,
    /// The sums on the way to the total, such as the subtotal.
    pub sums: Vec<f64>,
}
mod prices {
    use super::*;
    #[derive(Deserialize)]
    struct Prices {
        #[serde(rename = "$set")]
        set: Vec<Amount>,
    }
    pub fn serialize<S: serde::Serializer>(values: &[Amount], s: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeMap;
        let mut m = s.serialize_map(Some(1))?;
        m.serialize_entry("$set", values)?;
        m.end()
    }
    pub fn deserialize<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Vec<Amount>, D::Error> {
        Ok(Prices::deserialize(d)?.set)
    }
}
pub fn charged_in(bill: &Bill) -> Option<Charged> {
    let all = counting(&bill.amounts);
    let total = total_of(&all, bill)?;
    let mut prices = vec![];
    // What somebody else pays isn't in the total.
    let mut is_all = !all.iter().any(|a| a.value != 0. && matches!(a.kind, Insured | Share));
    // The total is made of a subtotal and the tax, and the subtotal of the prices.
    let mut sums = vec![total.amount.clone()];
    let mut at = 0;
    while at < sums.len() {
        let sum = &sums[at];
        let value = if at == 0 { total.value } else { sum.value };
        at += 1;
        let parts = addends(value, sum, &all).unwrap_or_else(|| {
            all.iter()
                .take_while(|a| *a != sum)
                .filter(|a| !not_added(a.kind))
                .last()
                .filter(|a| matches!(a.kind, Item | Fee) && same(a.value, value))
                .cloned()
                .into_iter()
                .collect()
        });
        is_all &= !parts.is_empty();
        for p in parts {
            if p.kind == Item && p.value > 0. && !prices.contains(&p) {
                prices.push(p.clone())
            }
            if p.value != 0. && matches!(p.kind, BeforeTax | Total | Part) {
                sums.push(p)
            }
        }
    }
    let is_paid = total.sure || all.iter().any(|a| a.kind == Payment && a.value > 0. && same(a.value, total.value));
    if !total.sure && !is_all {
        prices.clear()
    }
    Some(Charged {
        prices,
        is_all,
        is_paid: is_paid && (total.sure || is_all),
        total: total.value + covered_by(&all),
        sums: std::iter::once(total.value).chain(sums.iter().map(|a| a.value)).collect(),
    })
}
fn has_cents(a: &Amount) -> bool {
    re!(r"[.,] ?\d\d(?!\d)").test(slice(&a.line.digits, a.from as isize, Some(a.to as isize)))
}
/// 'Subtotal 95.00, billed to insurance -95.00, customer pays 0.00', and 'TOTAL CHARGES 48.10, LESS INSURANCE 48.10, PLEASE PAY THIS AMOUNT 0.00'
fn left(share: &Amount, amounts: &[Amount]) -> bool {
    if !(matches!(share.kind, Share | Balance) || share.kind == Total && share.rank >= 3.) {
        return false;
    }
    let covered = covered_by(amounts);
    if covered <= 0. {
        return false;
    }
    let tax = amounts.iter().find(|a| a.kind == Tax).map_or(0., |a| a.value);
    let charged = amounts.iter().filter(|a| matches!(a.kind, Item | Fee | Discount)).map(added).sum();
    std::iter::once(charged)
        .chain(amounts.iter().filter(|a| a.kind == BeforeTax || a.kind == Total && !same(a.value, share.value)).map(|a| a.value))
        .any(|v| same(v - covered, share.value) || same(v + tax - covered, share.value))
}
/// What others pay, each amount only once.
fn covered_by(amounts: &[Amount]) -> f64 {
    let mut seen = vec![];
    for a in amounts.iter().filter(|a| a.kind == Insured) {
        let v = a.value.abs();
        if !seen.contains(&v) {
            seen.push(v)
        }
    }
    seen.iter().sum()
}
/// The part of the total that its owner had to pay.
fn own_part(total: Found, amounts: &[Amount], offer: bool) -> Found {
    let covered = covered_by(amounts);
    let rest = round((total.value - covered) * 100.) / 100.;
    if offer || covered == 0. || rest < 0. || total.amount.kind == Share || left(&total.amount, amounts) {
        return total;
    }
    if let Some(a) = amounts.iter().find(|&a| *a != total.amount && matches!(a.kind, Share | Balance | Payment | Total) && same(a.value.abs(), rest)) {
        Found { value: rest, amount: a.clone(), sure: total.sure && clearness(a) > LEGIBLE, or: vec![] }
    } else {
        Found { value: rest, amount: total.amount, sure: false, or: vec![total.value] }
    }
}
/// Coffee and snacks from the same receipt didn't go into the tank.
fn pumped(total: Option<Found>, amounts: &[Amount], fuel: Option<f64>) -> Option<Found> {
    if let Some(a) = amounts.iter().find(|a| is_pumped(fuel, a.value))
        && total.as_ref().is_none_or(|t| t.value >= a.value + 0.005)
    {
        Some(Found { value: a.value, amount: a.clone(), sure: clearness(a) > LEGIBLE, or: vec![] })
    } else {
        total
    }
}
/// If nobody wrote down or could read the sum with the tax.
fn with_tax(amounts: &[Amount]) -> Option<Found> {
    let a = amounts.iter().rev().find(|a| a.kind == BeforeTax && a.value > 0.)?;
    let tax = amounts.iter().rev().find(|a| a.kind == Tax).map_or(0., |a| a.value);
    Some(Found { value: round((a.value + tax) * 100.) / 100., amount: a.clone(), sure: false, or: vec![] })
}
pub fn cost_of(bill: &Bill, about: &About) -> Option<Said<Money>> {
    let amounts = counting(&bill.amounts);
    let total = pumped(total_of(&amounts, bill), &amounts, bill.fuel).or_else(|| with_tax(&amounts))?;
    let Found { value, amount, sure, or } = own_part(total, &amounts, bill.is_offer);
    let currency = currency_of(&bill.lines, &amount, about);
    let money = |v| Money::new(v, &currency);
    Some(Said { value: money(value), from: pieces_at(&amount), sure, or: (!or.is_empty()).then(|| or.into_iter().map(money).collect()) })
}
fn currency_of(lines: &[Line], a: &Amount, about: &About) -> String {
    match a.mark.as_str() {
        "£" => "GBP",
        "€" => "EUR",
        "US$" => "USD",
        "C$" | "CA$" => "CAD",
        s if re!("^[A-Z]{3}$").test(s) => s,
        // Only Canada has these taxes and writes '$' too.
        _ if about.currency == "USD" && lines.iter().any(|l| CANADIAN.test(&l.shape)) => "CAD",
        _ => &about.currency,
    }
    .into()
}
bridge! {
"isForDisposal"=>|g|say(is_for_disposal(&g.get::<String>(0)?)),
"tellsWork"=>|g|say(tells_work(&g.get(0)?)),
"amountsIn"=>|g|say(amounts_in(&g.get::<Vec<Line>>(0)?)),
"endOfBill"=>|g|or_undefined(end_of_bill(&g.get::<Vec<Amount>>(0)?)),
"chargedIn"=>|g|or_undefined(charged_in(&g.get(0)?)),
"costOf"=>|g|or_undefined(cost_of(&g.get(0)?,&g.get(1)?)),
}
