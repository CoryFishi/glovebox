//! Puts texts together. Knows nothing about cars.

use crate::js::text::{self, lower_first};

/// Joins 'Tires rotated' to a sentence, but leaves 'A/C', 'HVAC' and 'Jan 2027' alone.
pub fn lower(text: &str) -> String {
    if re!("^[A-Z][a-z’]").test(text) && !re!(r"^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d").test(text) { lower_first(text) } else { text.into() }
}

/// 'a, b and c'
pub fn listed<T: AsRef<str>>(names: &[T]) -> String {
    match names {
        [] => String::new(),
        [one] => one.as_ref().into(),
        [others @ .., last] => format!("{} and {}", others.iter().map(AsRef::as_ref).collect::<Vec<_>>().join(", "), last.as_ref()),
    }
}

/// Enough of a longer text to stand in a list.
pub fn first_line(text: Option<&str>) -> String {
    let line = text::trim(text.unwrap_or_default()).split('\n').next().unwrap_or_default();
    if text::len(line) > 90 { format!("{}…", re!(r"\W*\s\S*$").replace(text::slice(line, 0, Some(89)), "")) } else { line.into() }
}

/// No longer than a field of the log may be.
pub fn cut(text: Option<&str>, most: usize) -> Option<String> {
    let text = text.filter(|text| !text.is_empty())?;
    Some(if text::len(text) > most { format!("{}…", text::trim_end(text::slice(text, 0, Some(most as isize - 1)))) } else { text.into() })
}

pub fn ended(text: &str) -> String {
    if text.ends_with(['.', '!', '?', '…']) { text.into() } else { format!("{text}.") }
}

/// A number and its unit stay on one line: '50 miles', '(11.7 in)'.
pub fn unbroken(text: &str) -> String {
    re!(
        r"(\d) (?=(?:mi|miles|km|mm|in|ft|qt|quarts|gal|gallons|liters|L|psi|kPa|°F|°C|V|volts|lb|N·m|minutes|hours|days|weeks|months|years)(?![\p{L}\d]))",
        "gu"
    )
    .replace(text, "$1\u{a0}")
    .into()
}

/// Only its letters and digits, for names that somebody else writes with a dash, and that a photo has with a gap.
pub fn letters_of(text: &str) -> String {
    re!(r"[^\p{L}\d]", "gu").replace(&text.to_lowercase(), "").into()
}

bridge! {
    "lower" => |given| say(lower(&given.get::<String>(0)?)),
    "listed" => |given| say(listed(&given.get::<Vec<String>>(0)?)),
    "firstLine" => |given| say(first_line(given.get::<Option<String>>(0)?.as_deref())),
    "cut" => |given| or_undefined(cut(given.get::<Option<String>>(0)?.as_deref(), given.get(1)?)),
    "ended" => |given| say(ended(&given.get::<String>(0)?)),
    "unbroken" => |given| say(unbroken(&given.get::<String>(0)?)),
    "lettersOf" => |given| say(letters_of(&given.get::<String>(0)?)),
}
