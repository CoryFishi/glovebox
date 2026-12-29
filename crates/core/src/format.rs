//! Numbers, days and money as people read them.

use crate::{
    days::month_name,
    js::{
        Date,
        num::{grouped, number, round, to_fixed},
    },
    records::Money,
};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Units {
    #[default]
    Us,
    Metric,
}

/// The country a language setting such as 'en-US' or 'de' is for.
fn region_of(locale: &str) -> Option<String> {
    let mut parts = locale.split(['-', '_']).peekable();
    let language = parts.next()?.to_lowercase();
    let script = parts.next_if(|part| part.len() == 4).map(str::to_lowercase);
    let named = parts.take_while(|part| part.len() > 1).find(|part| {
        (part.len() == 2 && part.bytes().all(|sign| sign.is_ascii_alphabetic())) || (part.len() == 3 && part.bytes().all(|sign| sign.is_ascii_digit()))
    });
    // Where most people live who speak it. Only for the countries that count below.
    let usual = || LANGUAGES.iter().find(|(_, languages)| languages.split(' ').any(|one| one == language)).map(|(region, _)| (*region).to_owned());
    // The letters say it for some that are written in several.
    let lettered = || match (language.as_str(), script.as_deref()?) {
        ("pa", "arab") => Some("PK".to_owned()),
        ("pi" | "sd", "deva") => Some("IN".to_owned()),
        ("pi", "mymr") => Some("MM".to_owned()),
        ("pi", "sinh") => Some("LK".to_owned()),
        ("pi", "thai") => Some("TH".to_owned()),
        ("und", "latn" | "cher") => Some("US".to_owned()),
        ("und", "deva") => Some("IN".to_owned()),
        _ => None,
    };
    match named {
        Some("840") => Some("US".to_owned()),
        Some(region) => Some(region.to_uppercase()),
        None if language == "und" && script.is_some() => lettered(),
        None => lettered().or_else(usual),
    }
}
const LANGUAGES: &[(&str, &str)] = &[
    ("ZA", "af nr ss st tn ts ve xh zu"),
    ("ES", "an ca es eu gl"),
    ("IN", "as gu hi kn ks ml mr or pa sa ta te"),
    ("BG", "bg"),
    ("FR", "br co fr oc"),
    ("CA", "cr iu oj"),
    ("CZ", "cs"),
    ("GB", "cy gd kw pi"),
    ("DK", "da"),
    ("DE", "de"),
    ("GR", "el"),
    ("US", "chr en haw ik nv und"),
    ("EE", "et ie"),
    ("FI", "fi"),
    ("NL", "fy li nl"),
    ("IE", "ga"),
    ("HR", "hr"),
    ("IT", "it sc"),
    ("JP", "ja"),
    ("LU", "lb"),
    ("LT", "lt"),
    ("LV", "lv"),
    ("NZ", "mi"),
    ("MT", "mt"),
    ("NO", "nb nn no se"),
    ("PL", "pl"),
    ("BR", "pt"),
    ("CH", "rm"),
    ("SK", "sk"),
    ("SI", "sl"),
    ("SE", "sv"),
    ("BE", "wa"),
];

/// The units people are used to where a language setting such as 'en-US' comes from.
pub fn units_for(locale: &str) -> Units {
    if region_of(locale).as_deref() == Some("US") { Units::Us } else { Units::Metric }
}

#[derive(Clone, Copy)]
struct Shown {
    label: &'static str,
    digits: u8,
    factor: f64,
    offset: f64,
}
const fn plain(label: &'static str, digits: u8) -> Shown {
    Shown { label, digits, factor: 1.0, offset: 0.0 }
}

/// `unit` as in `readings`: '°C', 'km/h', 'fuel kPa'
fn shown(unit: &str, units: Units) -> Shown {
    let with = |label, digits, factor, offset| Shown { label, digits, factor, offset };
    match (unit, units) {
        ("°C", Units::Us) => with("°F", 0, 1.8, 32.0),
        ("km/h", Units::Us) => with("mph", 0, 0.621371, 0.0),
        ("km", Units::Us) => with("mi", 0, 0.621371, 0.0),
        ("fuel kPa", Units::Us) => with("psi", 0, 0.145038, 0.0),
        ("L/h", Units::Us) => with("gal/h", 2, 0.264172, 0.0),
        ("°C", _) => plain("°C", 0),
        ("%", _) => plain("%", 0),
        ("rpm", _) => plain("rpm", 0),
        ("km/h", _) => plain("km/h", 0),
        ("km", _) => plain("km", 0),
        ("kPa" | "fuel kPa", _) => plain("kPa", 0),
        ("g/s", _) => plain("g/s", 1),
        ("V", _) => plain("V", 1),
        ("°", _) => plain("°", 0),
        ("s", _) => with("min", 0, 1.0 / 60.0, 0.0),
        ("min", _) => with("h", 0, 1.0 / 60.0, 0.0),
        ("λ", _) => plain("λ", 2),
        ("L/h", _) => plain("L/h", 1),
        _ => plain("", 0),
    }
}

fn convert(value: f64, shown: Shown) -> f64 {
    value * shown.factor + shown.offset
}

/// '1,234.5'
fn with_digits(value: f64, digits: u8) -> String {
    // Adding 0 turns a rounded "-0" into "0".
    grouped(number(&to_fixed(value, digits)) + 0.0, digits)
}

fn with_unit(text: &str, label: &str) -> String {
    match label {
        "" => text.into(),
        "%" | "°" => format!("{text}{label}"),
        _ => format!("{text} {label}"),
    }
}

/// Fuel trims are corrections, so their sign is half the message.
fn is_trim(id: &str) -> bool {
    id.contains("_trim_")
}
fn digits_for(id: &str, wanted: Shown) -> u8 {
    if is_trim(id) { 1 } else { wanted.digits }
}
fn minus(text: &str) -> String {
    text.replacen('-', "−", 1)
}

pub fn format_reading(id: &str, value: f64, unit: &str, units: Units) -> String {
    let shown = shown(unit, units);
    let converted = convert(value, shown);
    let text = with_digits(converted, digits_for(id, shown));
    let text = if is_trim(id) && converted > 0.0 && text != "0.0" { format!("+{text}") } else { text };
    minus(&with_unit(&text, shown.label))
}

/// A sensor's lowest and highest, with the unit only once: "0.1 to 0.8 V".
pub fn format_range(id: &str, low: f64, high: f64, unit: &str, units: Units) -> String {
    let (from, to) = (format_reading(id, low, unit, units), format_reading(id, high, unit, units));
    let label = shown(unit, units).label;
    if from == to {
        return to;
    }
    let from = if label.is_empty() { &from } else { from.strip_suffix(&format!(" {label}")).unwrap_or(&from) };
    format!("{from} to {to}")
}

/// The difference between the rounded values, so it adds up for whoever sees both.
pub fn format_change(id: &str, before: f64, now: f64, unit: &str, units: Units) -> String {
    let shown = shown(unit, units);
    let digits = digits_for(id, shown);
    let rounded = |value: f64| number(&to_fixed(convert(value, shown), digits));
    let difference = rounded(now) - rounded(before);
    if difference == 0.0 {
        return "same".into();
    }
    let text = with_digits(difference, digits);
    // A share going from 24% to 25% is one point more, not one percent more.
    let label = if shown.label != "%" {
        shown.label
    } else if text == "1" || text == "-1" {
        "point"
    } else {
        "points"
    };
    minus(&with_unit(&if difference > 0.0 { format!("+{text}") } else { text }, label))
}

/// 'Dec 27, 2026', where the owner is
pub fn format_day(at: &str) -> String {
    Date::parse(at).map_or_else(
        || "Invalid Date".into(),
        |at| {
            let (year, month, day) = at.local_day();
            let year = if year > 0 { year } else { 1 - year };
            format!("{} {day}, {year}", month_name(month))
        },
    )
}
/// 'Dec 27, 2026, 5:00 PM'.
pub fn format_moment(at: &str) -> String {
    Date::parse(at).map_or_else(
        || "Invalid Date".into(),
        |moment| {
            let (hour, minute) = moment.local_time();
            format!("{}, {}:{minute:02} {}", format_day(at), (hour + 11) % 12 + 1, if hour < 12 { "AM" } else { "PM" })
        },
    )
}

const KM_PER_MILE: f64 = 1.609344;
const LITERS_PER_GALLON: f64 = 3.785411784;

pub const fn distance_unit(units: Units) -> &'static str {
    match units {
        Units::Us => "mi",
        Units::Metric => "km",
    }
}
pub const fn volume_unit(units: Units) -> &'static str {
    match units {
        Units::Us => "gal",
        Units::Metric => "L",
    }
}
const fn kms(units: Units) -> f64 {
    match units {
        Units::Us => KM_PER_MILE,
        Units::Metric => 1.0,
    }
}
const fn liters(units: Units) -> f64 {
    match units {
        Units::Us => LITERS_PER_GALLON,
        Units::Metric => 1.0,
    }
}

/// What somebody typed: '118,900', '10.612', '48,20' or '$48.20'. `None` if it isn't a number. With three digits behind it, a
/// comma parts thousands, and a point does only in a `whole` number such as the mileage, because pumps show gallons with
/// three decimals.
pub fn parse_number(typed: &str, whole: bool) -> Option<f64> {
    let found = re!(r"^[^\d-]*(\d[\d.,\s'’]*)[^\d]*$").exec(typed)?;
    let digits = re!(r"[\s'’]|[.,]$", "g").replace(found.or(1), "").into_owned();
    if digits.is_empty() {
        return None;
    }
    let last = digits.rfind(['.', ',']);
    let both = digits.contains('.') && digits.contains(',');
    let decimal = last.filter(|&last| {
        let mark = digits[last..].chars().next().unwrap_or_default();
        digits.find(mark) == Some(last) && (both || digits.len() - last - 1 != 3 || (mark == '.' && !whole))
    });
    // '62k' and '116,8' say thousands, but they would read as 62 and 116.8.
    if whole && (decimal.is_some_and(|last| last <= 3) || re!(r"\d[a-z]", "i").test(&re!(r"\s*(mi|km|months?)[a-z.]*\s*$", "i").replace(typed, ""))) {
        return None;
    }
    let (front, back) = decimal.map_or((digits.as_str(), "0"), |last| (&digits[..last], &digits[last + 1..]));
    Some(number(&format!("{}.{back}", front.replace(['.', ','], ""))))
}

pub const NOT_A_MILEAGE: &str = "Type the mileage as a number, such as 118,900.";

/// What the owner typed, in kilometers. A tenth is exact enough to get the same miles back.
pub fn to_km(distance: f64, units: Units) -> f64 {
    round(distance * kms(units) * 10.0) / 10.0
}
/// In whole miles or kilometers, as they stand on the dashboard.
pub fn from_km(km: f64, units: Units) -> f64 {
    round(km / kms(units))
}
pub fn to_liters(volume: f64, units: Units) -> f64 {
    round(volume * liters(units) * 1000.0) / 1000.0
}
pub fn from_liters(volume: f64, units: Units) -> f64 {
    volume / liters(units)
}

/// '112,480 mi'
pub fn format_distance(km: f64, units: Units) -> String {
    with_unit(&with_digits(from_km(km, units), 0), distance_unit(units))
}
/// For what is only an estimate: '112,000 mi', '1,300 mi' or '40 mi'.
pub fn format_about(km: f64, units: Units) -> String {
    let distance = from_km(km, units);
    if distance.is_nan() {
        return with_unit("NaN", distance_unit(units));
    }
    let step = if distance >= 10_000.0 {
        1000.0
    } else if distance >= 500.0 {
        100.0
    } else {
        10.0
    };
    with_unit(&with_digits((round(distance / step) * step).max(step), 0), distance_unit(units))
}
/// For the mileage of today, worked out from the last ones: '116,800 mi'
pub fn format_guess(km: f64, units: Units) -> String {
    with_unit(&with_digits(round(from_km(km, units) / 100.0) * 100.0, 0), distance_unit(units))
}
/// '10.6 gal'
pub fn format_volume(liters: f64, units: Units) -> String {
    with_unit(&with_digits(from_liters(liters, units), 1), volume_unit(units))
}
/// '27.4 mpg', where more is better, or '8.6 L/100 km', where less is.
pub fn format_economy(liters_per_km: f64, units: Units) -> String {
    match units {
        Units::Metric => format!("{} L/100 km", with_digits(liters_per_km * 100.0, 1)),
        Units::Us => format!("{} mpg", with_digits(LITERS_PER_GALLON / (liters_per_km * KM_PER_MILE), 1)),
    }
}

/// '$48.20', and '$48' if there are no cents.
pub fn format_money(money: &Money) -> String {
    let Money { amount, currency, .. } = money;
    let is_whole = amount.fract() == 0.0;
    if currency.len() != 3 || !currency.bytes().all(|sign| sign.is_ascii_alphabetic()) {
        return format!("{} {currency}", with_digits(*amount, if is_whole { 0 } else { 2 }));
    }
    let code = currency.to_uppercase();
    let usual = if NO_CENTS.contains(&code.as_str()) {
        0
    } else if THREE_CENTS.contains(&code.as_str()) {
        3
    } else if matches!(code.as_str(), "CLF" | "UYW") {
        4
    } else {
        2
    };
    // As it is written, a half goes up: 1.005 becomes 1.01 although the number itself is a little less.
    let size = grouped_as_written(amount.abs(), if is_whole { 0 } else { usual });
    let (sign, apart) = SIGNS.iter().find(|(known, ..)| *known == code).map_or((code.as_str(), true), |(_, sign, apart)| (sign, *apart));
    format!("{}{sign}{}{size}", if amount.is_sign_negative() { "-" } else { "" }, if apart { "\u{a0}" } else { "" })
}
fn grouped_as_written(value: f64, digits: u8) -> String {
    let written = crate::js::Num(value).to_string();
    let (whole, decimals) = written.split_once('.').unwrap_or((&written, ""));
    let rounds_up = decimals.as_bytes().get(usize::from(digits)).is_some_and(|digit| *digit >= b'5');
    if written.contains('e') || !rounds_up {
        return if decimals.len() > usize::from(digits) && !written.contains('e') {
            grouped(number(&format!("{whole}.{}", &decimals[..usize::from(digits)])), digits)
        } else {
            grouped(value, digits)
        };
    }
    let step = 10f64.powi(i32::from(digits));
    grouped((number(&format!("{whole}{}", &decimals[..usize::from(digits)])) + 1.0) / step, digits)
}
const NO_CENTS: &[&str] = &[
    "AFN", "ALL", "BIF", "CLP", "COP", "DJF", "GNF", "HUF", "IDR", "IQD", "IRR", "ISK", "JPY", "KMF", "KPW", "KRW", "LAK", "LBP", "MGA", "MMK", "PKR", "PYG",
    "RWF", "SLL", "SOS", "SYP", "UGX", "UYI", "VND", "VUV", "XAF", "XOF", "XPF", "YER",
];
const THREE_CENTS: &[&str] = &["BHD", "JOD", "KWD", "LYD", "OMR", "TND"];
/// What stands for a currency, and whether there is a gap between it and the number
const SIGNS: &[(&str, &str, bool)] = &[
    ("AUD", "A$", false),
    ("BRL", "R$", false),
    ("CAD", "CA$", false),
    ("CNY", "CN¥", false),
    ("EUR", "€", false),
    ("GBP", "£", false),
    ("HKD", "HK$", false),
    ("ILS", "₪", false),
    ("INR", "₹", false),
    ("JPY", "¥", false),
    ("KRW", "₩", false),
    ("MXN", "MX$", false),
    ("NZD", "NZ$", false),
    ("PHP", "₱", false),
    ("TWD", "NT$", false),
    ("USD", "$", false),
    ("VND", "₫", false),
    ("XAF", "FCFA", true),
    ("XCD", "EC$", false),
    ("XCG", "Cg.", true),
    ("XOF", "F\u{202f}CFA", true),
    ("XPF", "CFPF", true),
];

const CURRENCIES: &[(&str, &str)] = &[
    ("US", "USD"),
    ("CA", "CAD"),
    ("GB", "GBP"),
    ("AU", "AUD"),
    ("NZ", "NZD"),
    ("MX", "MXN"),
    ("JP", "JPY"),
    ("IN", "INR"),
    ("CH", "CHF"),
    ("SE", "SEK"),
    ("NO", "NOK"),
    ("DK", "DKK"),
    ("PL", "PLN"),
    ("CZ", "CZK"),
    ("BR", "BRL"),
    ("ZA", "ZAR"),
];
const EURO: &str = "AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK";

/// What people pay with where a language setting such as 'en-US' comes from.
pub fn currency_for(locale: &str) -> &'static str {
    let region = region_of(locale).unwrap_or_else(|| "US".into());
    if EURO.split(' ').any(|one| one == region) { "EUR" } else { CURRENCIES.iter().find(|(known, _)| *known == region).map_or("USD", |(_, currency)| currency) }
}

fn locale(given: &mut crate::bridge::Given) -> Result<String, String> {
    let locale: String = given.get(0)?;
    if locale.split('-').all(|part| (1..=8).contains(&part.len()) && part.bytes().all(|b| b.is_ascii_alphanumeric())) {
        Ok(locale)
    } else {
        Err("Incorrect locale information provided".into())
    }
}

bridge! {
    "NOT_A_MILEAGE" => |given| say(NOT_A_MILEAGE),
    "unitsFor" => |given| say(units_for(&locale(given)?)),
    "currencyFor" => |given| say(currency_for(&locale(given)?)),
    "formatReading" => |given| say(format_reading(&given.get::<String>(0)?, given.get(1)?, &given.get::<String>(2)?, given.get(3)?)),
    "formatRange" => |given| say(format_range(&given.get::<String>(0)?, given.get(1)?, given.get(2)?, &given.get::<String>(3)?, given.get(4)?)),
    "formatChange" => |given| say(format_change(&given.get::<String>(0)?, given.get(1)?, given.get(2)?, &given.get::<String>(3)?, given.get(4)?)),
    "formatDay" => |given| say(format_day(&given.get::<String>(0)?)),
    "formatMoment" => |given| say(format_moment(&given.get::<String>(0)?)),
    "distanceUnit" => |given| say(distance_unit(given.get(0)?)),
    "volumeUnit" => |given| say(volume_unit(given.get(0)?)),
    "parseNumber" => |given| parse_number(&given.get::<String>(0)?, given.get::<Option<bool>>(1)?.unwrap_or(false)).map_or_else(|| say(None::<f64>), say_number),
    "toKm" => |given| say_number(to_km(given.get(0)?, given.get(1)?)),
    "fromKm" => |given| say_number(from_km(given.get(0)?, given.get(1)?)),
    "toLiters" => |given| say_number(to_liters(given.get(0)?, given.get(1)?)),
    "fromLiters" => |given| say_number(from_liters(given.get(0)?, given.get(1)?)),
    "formatDistance" => |given| say(format_distance(given.get(0)?, given.get(1)?)),
    "formatAbout" => |given| say(format_about(given.get(0)?, given.get(1)?)),
    "formatGuess" => |given| say(format_guess(given.get(0)?, given.get(1)?)),
    "formatVolume" => |given| say(format_volume(given.get(0)?, given.get(1)?)),
    "formatEconomy" => |given| say(format_economy(given.get(0)?, given.get(1)?)),
    "formatMoney" => |given| say(format_money(&given.get(0)?)),
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn money_keeps_the_currency_precision() {
        assert_eq!(format_money(&Money::new(1.005, "CLF")), "CLF\u{a0}1.0050");
        assert_eq!(format_money(&Money::new(17.555, "UYW")), "UYW\u{a0}17.5550");
        assert_eq!(format_money(&Money::new(17.555, "UYI")), "UYI\u{a0}18");
    }

    #[test]
    fn groups_the_written_number_even_when_it_is_large() {
        assert_eq!(format_money(&Money::new(1e21, "USD")), "$1,000,000,000,000,000,000,000");
        assert_eq!(format_reading("v", 1000000000000000100., "V", Units::Us), "1,000,000,000,000,000,100.0 V");
        assert_eq!(format_money(&Money::new(1000000000000000.1, "USD")), "$1,000,000,000,000,000.10");
    }

    #[test]
    fn no_gas_used() {
        assert_eq!(format_economy(0., Units::Us), "∞ mpg");
        assert_eq!(format_economy(f64::NEG_INFINITY, Units::Metric), "-∞ L/100 km");
    }

    #[test]
    fn a_locale_uses_dashes() {
        for name in ["currencyFor", "unitsFor"] {
            let mut args = crate::bridge::Given::new(vec!["en_US".into()]);
            assert_eq!(call(name, &mut args), Some(Err("Incorrect locale information provided".into())));
        }
    }

    #[test]
    fn units_follow_the_region_and_script() {
        for locale in ["haw", "chr", "en-840", "und-Latn"] {
            assert_eq!(units_for(locale), Units::Us);
        }
        assert_eq!(units_for("und-Arab"), Units::Metric);
        assert_eq!(currency_for("und-Deva"), "INR");
    }
}
