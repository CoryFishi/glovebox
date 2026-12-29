//! The number of the invoice, by which the same paper is known again.

use super::{
    paper::Said,
    visit_lines::{CLEAR, Cell, LEGIBLE, Label, Line, Place, Where, above, before, clearness, has_words, pieces_at, says, says_last, says_only},
};
use crate::js::{
    Re,
    text::{len, slice},
};
use crate::sort::InOrder;
use std::sync::LazyLock;

struct Numbered {
    place: Place,
    value: String,
    rank: u8,
}

static NUMBER: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"(?<![\w.,/$*-])\d{4,5}(?: \d{4,5}){2,4}(?! ?[\w/*]|[.,]\d)|(?<![\w#])#[A-Za-z\d]{4,8}(?!\w)|(?<![\w.,/$*-])[A-Z]{0,5}[-#]?\d[\dA-Z]*(?:-[\dA-Z]+){0,3}(?![\w/]|[.,]\d|\*)"##,
        "g",
    )
});
const NO: &[&str] = &["", " no", " number", " num", " nr", " id", " number is"];
fn named(names: &[&str]) -> Re {
    let phrases: Vec<_> = names.iter().flat_map(|name| NO.iter().map(move |no| format!("{name}{no}"))).collect();
    says_last(&phrases.iter().map(String::as_str).collect::<Vec<_>>())
}
static LABELS: LazyLock<[(Re, u8); 8]> = LazyLock::new(|| {
    [
        (says(&["ro tag", "ro no tag", "tag ro"]), 4),
        (says(&["orig", "original invoice", "original sale", "original order", "original receipt"]), 0),
        (
            says_last(&[
                "customer",
                "customer no",
                "customer number",
                "cust no",
                "account",
                "account no",
                "acct",
                "phone",
                "fax",
                "tel",
                "store",
                "store no",
                "auth",
                "auth no",
                "approval",
                "tag no",
                "tag",
                "stock no",
                "po no",
                "po",
                "license no",
                "check no",
                "member",
                "card",
                "ref",
                "epa no",
                "tax id",
                "lic no",
            ]),
            0,
        ),
        (named(&["invoice", "inv", "tax invoice"]), 5),
        (named(&["repair order", "ro", "r o", "work order", "wo", "w o", "service order"]), 4),
        (
            named(&[
                "order",
                "ticket",
                "tkt",
                "receipt",
                "job",
                "bill",
                "estimate",
                "quote",
                "quotation",
                "document",
                "doc",
                "sale",
                "ref no",
                "report",
                "certificate",
                "cert",
                "test code",
                "agreement",
                "contract",
            ]),
            3,
        ),
        (named(&["transaction", "trans", "tran", "trn", "trx", "txn", "reference", "policy"]), 2),
        (says_only(&["no", "number", "nr"]), 1),
    ]
});
/// What others charged the shop has the number of their own invoice, and so has each row in a table of it.
static OF_OTHERS: LazyLock<Re> = LazyLock::new(|| says(&["vendor", "supplier", "sublet"]));
/// 'Rechecked our work from invoice #4410' is about another paper. With its number, this one would pass for a copy of that.
static OF_ANOTHER: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r#"(?<!\b(?:pa(?:id|yment|y)|deposit|received|bill(?:ed)?|sold|ship(?:ped)?|copy|duplicate|reprint|date|total|amount|balance|number)[^a-z]{1,3})\b(?:on|of|from|see|per|under|to|by|with|their|previous|prior|last|earlier|another|old)\s+(?:(?:the|our|an?|your|same)\s+)?(?:(?:(?:tax|repair|work|service)\s+)?(?:invoice|order|ticket|receipt|estimate|quote|job|bill)|inv|r\.? ?o|w\.? ?o|tkt)\.?(?:\s*(?:no|number|num|nr|id))?[^a-z]*$"#,
        "i",
    )
});
/// With so many words before it, a number stands in a sentence.
const TOLD: usize = 5;

pub fn number_of(lines: &[Line]) -> Option<Said<String>> {
    let mut found = vec![];
    for line in lines {
        if !line.text.contains('#') && !line.text.bytes().any(|b| b.is_ascii_digit()) {
            continue;
        }
        for m in NUMBER.all(&line.text) {
            let from = len(&line.text[..m.start()]);
            let to = from + len(m.all());
            let place = super::visit_lines::place(line, from, to);
            let value = as_number(m.all());
            // 'Tucson, AZ 85713', also in two columns.
            let long = (is_code(&place) || value.bytes().filter(u8::is_ascii_digit).nth(2).is_some())
                && len(&value) <= 24
                && !re!(r#"^0{3,}\d{1,2}$|^\d{1,2}W\d"#).test(&value)
                && !is_phone(slice(&line.text, from.saturating_sub(6) as isize, Some(to as isize)))
                && !re!(r#", ?[A-Z]{2},?\s+\d{5}$"#).test(&line.text[..m.end()]);
            if !long {
                continue;
            }
            let rank = rank_of(lines, &place);
            if rank > 0 {
                found.push(Numbered { place, value, rank })
            }
        }
    }
    found.order_by(|a, b| b.rank.cmp(&a.rank).then_with(|| a.place.line.at.cmp(&b.place.line.at)));
    let (best, rest) = found.split_first()?;
    let mut rivals = vec![];
    for one in rest {
        if one.rank == best.rank && one.value != best.value && !rivals.contains(&one.value) {
            rivals.push(one.value.clone())
        }
    }
    let again = rest.iter().any(|one| one.value == best.value);
    // '-448210' on a photo was 'I-448210' before.
    let cut = best.place.line.is_photo && slice(&best.place.line.text, best.place.from as isize, None).starts_with('-');
    let sure = best.rank > 1 && rivals.is_empty() && !cut && clearness(&best.place) > if again { LEGIBLE } else { CLEAR };
    Some(Said { value: best.value.clone(), from: pieces_at(&best.place), sure, or: (!rivals.is_empty()).then_some(rivals) })
}
fn is_phone(text: &str) -> bool {
    re!(r#"\d{3}\)? ?[-.]? ?\d{3}-\d{4}$"#).test(text)
}

fn rank_of(lines: &[Line], place: &Place) -> u8 {
    let own = place.line.cells.iter().find(|c| c.from <= place.from && place.to <= c.to);
    // '7700 US Highway 555' next to the word INVOICE is where the shop is, and so is 'Coyote Wells, AZ 85998' below it.
    let alone = own.is_none_or(|c| !has_words(slice(&place.line.text, place.to as isize, Some(c.to as isize))));
    let first = own.is_none_or(|c| !has_words(slice(&place.line.text, c.from as isize, Some(place.from as isize))));
    for label in before(place).into_iter().chain(std::iter::once_with(|| if first { above(lines, place) } else { None }).flatten()) {
        if is_filled(&label, own) {
            continue;
        }
        if !alone && (label.where_ == Where::Above || own.is_some_and(|c| label.place.from < c.from)) {
            continue;
        }
        let Some(&(_, rank)) = LABELS.iter().find(|(rule, _)| rule.test(&label.shape)) else { continue };
        if rank == 1 {
            return if is_printed(place, own) { 2 } else { 1 };
        }
        if rank == 0 || OF_ANOTHER.test(&label.text) {
            return 0;
        }
        if OF_OTHERS.test(if label.where_ == Where::Above { &label.place.line.shape } else { &label.shape }) || is_told(&label) {
            return rank.min(2);
        }
        return rank;
    }
    if is_printed(place, own) {
        return 2;
    }
    // Dealers print the number above the big word INVOICE, without a name.
    let Some(cell) = own.filter(|c| c.from == place.from && c.to == place.to) else { return 0 };
    if is_above_invoice(lines, place, cell) {
        5
    } else if is_code(place) {
        2
    } else {
        0
    }
}

fn is_told(label: &Label) -> bool {
    label.where_ == Where::Before
        && (re!(r#"^\W*ref(?:erence|er)?\b"#, "i").test(&label.text) || re!(r#"[A-Za-z]{2,}"#, "g").all(&label.text).nth(TOLD).is_some())
}

/// 'CUSTOMER #: 40871' in the column before has its number already, and so has 'JOB # 4', with or without a count behind it.
fn is_filled(label: &Label, own: Option<&Cell>) -> bool {
    let place = &label.place;
    label.where_ == Where::Before
        && own.is_some_and(|c| {
            place.to < c.from
                && re!(r#"[#:]\s*[A-Z-]{0,3}\d[\w-]*(?:\t\d{1,2})?\W*$"#).test(slice(&place.line.text, place.from as isize, Some(c.from as isize)))
        })
}

/// Forms have their number at the top: 'No. 70331'
fn is_printed(place: &Place, own: Option<&Cell>) -> bool {
    place.line.at < 8
        && place.to == len(&place.line.text)
        && re!(r#"^\W*n(?:[or]|umber|um)?\W*$"#, "i").test(slice(&place.line.text, own.map_or(0, |c| c.from) as isize, Some(place.from as isize)))
}

/// Some registers only print '#QX7e' next to the time.
fn is_code(place: &Place) -> bool {
    re!(r#"^#[A-Za-z\d]{4,8}$"#).test(slice(&place.line.text, place.from as isize, Some(place.to as isize))) && re!(r#"\d:\d\d"#).test(&place.line.text)
}

static INVOICE: LazyLock<Re> = LazyLock::new(|| says_only(&["invoice"]));
fn is_above_invoice(lines: &[Line], place: &Place, own: &Cell) -> bool {
    let line = &place.line;
    lines.iter().skip(line.at + 1).take(3).any(|other| {
        other.page == line.page
            && other.middle - line.middle < 3. * line.height
            && other.cells.iter().any(|cell| {
                cell.right > own.left - 0.05 && cell.left < own.right + 0.05 && INVOICE.test(slice(&other.shape, cell.from as isize, Some(cell.to as isize)))
            })
    })
}

/// Behind its letters, a number has none that look like digits.
fn as_number(text: &str) -> String {
    let number = re!(r#"^[#-]"#).replace(text, "");
    re!(r#"(?<=\d)[OIlSB]+(?=\d|$)"#, "g")
        .replace_by(&number, |caps| {
            caps.all()
                .chars()
                .map(|sign| match sign {
                    'O' => '0',
                    'S' => '5',
                    'B' => '8',
                    _ => '1',
                })
                .collect::<String>()
        })
        .into_owned()
}

bridge! {"numberOf"=>|given|or_undefined(number_of(&given.get::<Vec<Line>>(0)?)),}
