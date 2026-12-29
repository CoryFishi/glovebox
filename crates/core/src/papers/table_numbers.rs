use crate::{
    js::{
        num::{number, round},
        text::{len, trim},
    },
    records::Money,
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Distance {
    Mi,
    Km,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Deserialize, Serialize)]
pub enum Volume {
    #[serde(rename = "gal")]
    Gal,
    #[serde(rename = "uk gal")]
    UkGal,
    L,
    #[serde(rename = "kWh")]
    Kwh,
}

#[skip_serializing_none]
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Amount {
    pub value: f64,
    /// What stands before and after it: '$', 'mi'.
    pub words: String,
    /// Somebody only knew it roughly: '84k', '~84,000'.
    pub is_rough: Option<bool>,
}
fn digits_in(cell: &str) -> Option<crate::js::Caps<'_>> {
    re!(r"(?<![\d.,])\d{1,3}(?:[,.'’ ]\d{3})+(?:[.,]\d+)?(?!\d)|\d+(?:[.,]\d+)?|[.,]\d+").exec(cell)
}

/// The number in a cell with nothing but its unit next to it. Null if there is none, or more than one.
/// Comma tells that this file writes '46,301' for a bit more than 46.
pub fn amount_of(cell: &str, comma: bool) -> Option<Amount> {
    let text = re!(r"[\s\u202f]+", "g").replace(cell, " ");
    let text = trim(&text);
    let bare = re!(r"[~≈?]|\b(?:about|around|approx\w*|ca|circa|est|estimated?|ish|roughly)\b\.?|(?<=\d|\s)(?:ish|\+\/-|±)", "gi").replace(text, "");
    let bare = re!(r"\(\s*\)", "g").replace(&bare, "");
    let bare = trim(&bare);
    let found = digits_in(bare)?;
    let (before, after) = (&bare[..found.start()], &bare[found.end()..]);
    if before.bytes().chain(after.bytes()).any(|x| x.is_ascii_digit()) || re!(r"^x+\b", "i").test(after) {
        return None;
    }
    let is_minus = re!(r"[-−–]\s*\p{Sc}?\s*$|\(\s*\p{Sc}?\s*$", "u").test(before) || re!(r"^\s*[-−–]\s*$").test(after);
    let is_thousands = re!(r"^ ?k\b(?!\s*(?:m\b|w))", "i").test(after);
    let words = format!(
        "{} {}",
        re!(r"[-−–(]\s*(?=\p{Sc}?\s*$)", "u").replace(before, ""),
        if is_thousands { re!("k", "i").replace(after, "") } else { re!(r"^\s*\)").replace(after, "") }
    );
    let value = value_of(found.all(), comma) * if is_thousands { 1000. } else { 1. } * if is_minus { -1. } else { 1. };
    Some(Amount { value: round(value * 1e6) / 1e6, words: trim(&words).into(), is_rough: (is_thousands || bare != text).then_some(true) })
}
/// '1,234.5', '1.234,5', '46,30' and '84,207'.
fn value_of(digits: &str, comma: bool) -> f64 {
    let plain = digits.replace([' ', '\'', '’'], "");
    let Some(last) = plain.rfind(['.', ',']) else { return number(&plain) };
    let mark = plain.as_bytes()[last] as char;
    let is_only = plain.find(mark) == Some(last);
    let has_both = plain.contains('.') && plain.contains(',');
    let is_decimal = is_only && (has_both || plain.len() - last != 4 || (mark == ',') == comma);
    if is_decimal { number(&format!("{}.{}", plain[..last].replace(['.', ','], ""), &plain[last + 1..])) } else { number(&plain.replace(['.', ','], "")) }
}
/// Whether a cell has a number in it and nothing else but its unit.
pub fn is_amount(cell: &str) -> bool {
    re!(r"\d").test(cell)&&amount_of(cell,false).is_some_and(|a|!re!("[a-z]{2}","i").test(&re!(r"\b(?:mi|miles?|kms?|kilomet(?:er|re)s?|gal(?:lon)?s?|g|l|lit(?:er|re)s?|ltrs?|us|uk|imp|mpg|kwh|usd|eur|gbp|cad|aud|dollars?|bucks|euros?|psi|qts?|quarts?|k|per|each|ea|cr)\b|%|\p{Sc}", "giu").replace(&a.words,"")))
}
/// Whether these cells write '46,30' and '1.234,5'. A number such as '84,207' doesn't tell.
pub fn has_commas(cells: impl IntoIterator<Item = impl AsRef<str>>) -> bool {
    let (mut comma, mut point) = (0, 0);
    for cell in cells {
        let cell = cell.as_ref();
        let Some(digits) = digits_in(cell).map(|m| m.all()) else { continue };
        if len(digits) < 3 || re!(r"\d[./-]\d+[./-]\d").test(cell) {
            continue;
        }
        if re!(r",\d{1,2}$|\.\d{3},\d+$|,\d{4,}$").test(digits) {
            comma += 1
        } else if re!(r"\.\d{1,2}$|,\d{3}\.\d+$|\.\d{4,}$").test(digits) {
            point += 1
        }
    }
    comma > point
}
/// The unit in a heading or behind a number.
pub fn distance_in(words: &str) -> Option<Distance> {
    if re!(r"\bkm\b|\bkms\b|\bkilomet(?:er|re)s?\b", "i").test(words) {
        return Some(Distance::Km);
    }
    if re!(r"\bmi\b|\bmiles?\b|\bmls\b", "i").test(words) {
        return Some(Distance::Mi);
    }
    None
}
pub fn volume_in(words: &str) -> Option<Volume> {
    if re!(r"\b(?:uk|imp(?:erial)?\.?) ?gal(?:lon)?s?\b|\bgal(?:lon)?s? ?\(?(?:uk|imp)", "i").test(words) {
        return Some(Volume::UkGal);
    }
    if re!(r"\bgal(?:lon)?s?\b|\bg\b", "i").test(words) {
        return Some(Volume::Gal);
    }
    if re!(r"\bkwh\b", "i").test(words) {
        return Some(Volume::Kwh);
    }
    if re!(r"\blit(?:er|re)s?\b|\bltrs?\b|\bl\b", "i").test(words) {
        return Some(Volume::L);
    }
    None
}
/// What the money in these words is. A lone '$' is what the owner pays with, if that is some kind of dollar.
pub fn currency_in(words: &str, usual: &str) -> Option<String> {
    if let Some(code) = re!(r"\b(USD|EUR|GBP|CAD|AUD|NZD|MXN|JPY|INR|CHF|SEK|NOK|DKK|PLN|CZK|BRL|ZAR)\b").exec(words) {
        return Some(code.or(1).into());
    }
    if re!(r"€|\beuros?\b", "i").test(words) {
        return Some("EUR".into());
    }
    if re!(r"£").test(words) {
        return Some("GBP".into());
    }
    if re!(r"₹|\brs\b", "i").test(words) {
        return Some("INR".into());
    }
    if re!(r"¥").test(words) {
        return Some("JPY".into());
    }
    if re!(r"\bzł", "i").test(words) {
        return Some("PLN".into());
    }
    if re!(r"\bkč", "i").test(words) {
        return Some("CZK".into());
    }
    if re!(r"R\$").test(words) {
        return Some("BRL".into());
    }
    if re!(r"\b(?:CA|C)\$", "i").test(words) {
        return Some("CAD".into());
    }
    if re!(r"\bAU?\$").test(words) {
        return Some("AUD".into());
    }
    if re!(r"\bUS\$", "i").test(words) {
        return Some("USD".into());
    }
    words.contains('$').then(|| if matches!(usual, "USD" | "CAD" | "AUD" | "NZD" | "MXN") { usual } else { "USD" }.into())
}
pub fn money_of(cell: &str, currency: &str, comma: bool) -> Option<Money> {
    let amount = amount_of(cell, comma)?;
    // '$45 for parts' says more than its number.
    if re!("[a-z]{4}", "i").test(&re!(r"\b(?:euros?|dollars?|bucks|total|paid|cash)\b", "gi").replace(&amount.words, "")) {
        return None;
    }
    Some(Money {
        extra: Default::default(),
        amount: round(amount.value * 100.) / 100.,
        currency: currency_in(&amount.words, currency).unwrap_or_else(|| currency.into()),
    })
}
bridge! {
    "amountOf" => |given| say(amount_of(&given.get::<String>(0)?, given.get::<Option<bool>>(1)?.unwrap_or(false))),
    "isAmount" => |given| say(is_amount(&given.get::<String>(0)?)),
    "hasCommas" => |given| say(has_commas(&given.get::<Vec<String>>(0)?)),
    "distanceIn" => |given| or_undefined(distance_in(&given.get::<String>(0)?)),
    "volumeIn" => |given| or_undefined(volume_in(&given.get::<String>(0)?)),
    "currencyIn" => |given| or_undefined(currency_in(&given.get::<String>(0)?, &given.get::<String>(1)?)),
    "moneyOf" => |given| say(money_of(&given.get::<String>(0)?, &given.get::<String>(1)?, given.get::<Option<bool>>(2)?.unwrap_or(false))),
}
