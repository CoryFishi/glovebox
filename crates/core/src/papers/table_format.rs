//! How Excel shows a number.
use crate::js::{
    Date, Num,
    num::{self, number, round, to_fixed},
    text,
};
use indexmap::IndexMap;
use std::sync::LazyLock;
/// The formats a file only gives the number of.
pub static FORMATS: LazyLock<IndexMap<u32, &str>> = LazyLock::new(|| {
    IndexMap::from([
        (1, "0"),
        (2, "0.00"),
        (3, "#,##0"),
        (4, "#,##0.00"),
        (5, "\"$\"#,##0;(\"$\"#,##0)"),
        (6, "\"$\"#,##0;(\"$\"#,##0)"),
        (7, "\"$\"#,##0.00;(\"$\"#,##0.00)"),
        (8, "\"$\"#,##0.00;(\"$\"#,##0.00)"),
        (9, "0%"),
        (10, "0.00%"),
        (11, "0.00E+00"),
        (12, "# ?/?"),
        (13, "# ??/??"),
        (14, "m/d/yyyy"),
        (15, "d-mmm-yy"),
        (16, "d-mmm"),
        (17, "mmm-yy"),
        (18, "h:mm AM/PM"),
        (19, "h:mm:ss AM/PM"),
        (20, "h:mm"),
        (21, "h:mm:ss"),
        (22, "m/d/yyyy h:mm"),
        (37, "#,##0;(#,##0)"),
        (38, "#,##0;(#,##0)"),
        (39, "#,##0.00;(#,##0.00)"),
        (40, "#,##0.00;(#,##0.00)"),
        (41, "_(* #,##0_);_(* \\(#,##0\\);_(* \"-\"??_)"),
        (42, "_($* #,##0_);_($* \\(#,##0\\);_($* \"-\"??_)"),
        (43, "_(* #,##0.00_);_(* \\(#,##0.00\\);_(* \"-\"??_)"),
        (44, "_($* #,##0.00_);_($* \\(#,##0.00\\);_($* \"-\"??_)"),
        (45, "mm:ss"),
        (46, "[h]:mm:ss"),
        (47, "mm:ss"),
        (48, "##0.0E+0"),
        (49, "@"),
    ])
});
/// Text in quotes or behind a backslash, a gap as wide as a letter, what fills the cell, a color or a currency.
macro_rules! aside {
    () => {
        r#""([^"]*)"|\\(.)|_.|\*.|\[\$([^\]-]*)[^\]]*\]|\[[^\]]*\]"#
    };
}
/// A number as this format shows it. A day comes as '2026-12-27', whatever the format makes of it.
pub fn shown_as(format: &str, value: f64, from_1904: bool) -> String {
    if !value.is_finite() {
        return String::new();
    }
    let divided = re!(concat!(aside!(), "|;"), "g").replace_by(format, |m| if m.all() == ";" { "\n" } else { m.all() });
    let sections: Vec<_> = divided.split('\n').collect();
    let (section, negative) = section_for(value, &sections);
    if re!(r"\[(h+|m+|s+)\]", "i").test(section) {
        return clock_of(round(value * 86400.));
    }
    let letters = re!(aside!(), "g").replace(section, "");
    let letters = re!(r"general|am\/pm|a\/p", "gi").replace(&letters, "");
    if re!(r"[ymdhs]", "i").test(&letters) {
        return moment_of(value, &letters.to_lowercase(), from_1904);
    }
    format!("{}{}", if negative { "-" } else { "" }, number_of(section, value.abs()))
}
/// Which part of the format is for this number, and whether it still needs a minus.
fn section_for<'a>(value: f64, sections: &[&'a str]) -> (&'a str, bool) {
    let first = sections.first().copied().unwrap_or_default();
    let second = sections.get(1).copied();
    let third = sections.get(2).copied();
    let meant = |s: &str| {
        let m = re!(r"\[([<>=]+)(-?[\d.]+)\]").exec(s)?;
        let sign = m.or(1);
        let diff = value - number(m.or(2));
        Some(sign.contains('=') && diff == 0. || sign.contains('<') && diff < 0. || sign.contains('>') && diff > 0.)
    };
    if let Some(yes) = meant(first) {
        return (if yes { first } else { second.filter(|s| meant(s) != Some(false)).or(third).unwrap_or("General") }, value < 0.);
    }
    if value < 0.
        && let Some(section) = second
    {
        return (section, false);
    }
    (if value == 0. { third.unwrap_or(first) } else { first }, value < 0.)
}
fn number_of(section: &str, value: f64) -> String {
    let digits = re!(aside!(), "g").replace(section, "");
    // Nobody loses anything if '7 1/2' comes as 7.5.
    if re!(r"e[+-]|[?#0]\s*\/\s*[?#0\d]", "i").test(&digits) {
        return general_of(value);
    }
    if re!(r"general|@", "i").test(&digits) {
        return text_around(section, &general_of(value), "");
    }
    if !re!(r"[0#?]").test(&digits) {
        return text_around(section, "", "");
    }
    let cleaned = re!(r"[^0#?.,]", "g").replace(&digits, "");
    let mut parts = cleaned.split('.');
    let whole = parts.next().unwrap_or_default();
    let places = parts.next().unwrap_or_default().replace(',', "");
    let thousands = re!(r",*$").exec(whole).map_or(0, |m| m.all().len());
    let scaled = value * num::pow(100f64, digits.matches('%').count() as f64) / num::pow(1000f64, thousands as f64);
    // A computer keeps 1.005 as a little less, but Excel rounds it up.
    let rounded = to_fixed(round(precision(scaled * num::pow(10f64, places.len() as f64), 15)), 0);
    let rounded = format!("{rounded:0>width$}", width = places.len() + 1);
    let plain = whole.replace(',', "");
    let zeros = plain.find('0').map_or(0, |i| plain.len() - i);
    let (before, behind) = rounded.split_at(rounded.len() - places.len());
    let before = format!("{:0>zeros$}", re!(r"^0+").replace(before, ""));
    let needed = places.rfind('0').map_or(0, |i| i + 1);
    let shown = format!("{}{}", &behind[..needed], re!(r"0+$").replace(&behind[needed..], ""));
    let grouped = if re!(r"[0#?],+[0#?]").test(whole) { re!(r"\B(?=(\d{3})+$)", "g").replace(&before, ",").into_owned() } else { before };
    text_around(section, &grouped, &if shown.is_empty() { shown } else { format!(".{shown}") })
}
/// The number goes to where the format has its digits. In '(###) ###-####' they stand apart.
fn text_around(section: &str, before: &str, behind: &str) -> String {
    let pieces: Vec<_> = re!(concat!(aside!(), r"|general|[0#?@]|(.)"), "gi").all(section).collect();
    let is_digit = |i: usize| re!(r"^(general|[0#?@])", "i").test(pieces[i].all());
    let point = pieces.iter().position(|m| m.all() == ".");
    let spots: Vec<_> = (0..point.unwrap_or(pieces.len())).filter(|&i| is_digit(i)).collect();
    let last = spots.last().copied();
    let first = spots.first().copied();
    let apart = !before.contains(',') && (first.unwrap_or(0)..last.unwrap_or(0)).any(|i| !is_digit(i) && pieces[i].all() != ",");
    let mut rest = before;
    let mut digits = vec![None; pieces.len()];
    for &spot in spots.iter().rev() {
        if Some(spot) == first {
            digits[spot] = Some(rest)
        } else if !apart {
            digits[spot] = Some("")
        } else {
            digits[spot] = Some(text::slice(rest, -1, None));
            rest = text::slice(rest, 0, Some(-1))
        }
    }
    let mut out = String::new();
    for (i, m) in pieces.iter().enumerate() {
        if let Some(digit) = digits[i] {
            out.push_str(digit);
            if Some(i) == last {
                out.push_str(behind)
            }
            continue;
        }
        if is_digit(i) || matches!(m.all(), "." | ",") {
            continue;
        }
        out.push_str((1..=4).find_map(|n| m.get(n)).unwrap_or(if m.all().starts_with('_') { " " } else { "" }));
    }
    if last.is_none() && point.is_some() {
        out.push_str(behind)
    }
    text::trim(&out).into()
}
fn precision(value: f64, digits: usize) -> f64 {
    if value == 0. || !value.is_finite() {
        return value;
    }
    // At an exact half, take the larger magnitude even if the last digit is even.
    let places = digits - 1;
    let scientific = format!("{value:.places$e}");
    let exponent = scientific.split_once('e').and_then(|(_, n)| n.parse::<i32>().ok()).unwrap_or_default();
    let decimals = places as i32 - exponent;
    if (0..=100).contains(&decimals) {
        return number(&to_fixed(value, decimals as u8));
    }
    if (-22..0).contains(&decimals) {
        let step = 10f64.powi(-decimals);
        if value.abs() % step == step / 2. {
            return (value.abs() + step / 2.).copysign(value);
        }
    }
    number(&scientific)
}
/// Without a format, Excel shows no more than eleven digits.
fn general_of(value: f64) -> String {
    Num(if value.fract() == 0. { value } else { precision(value, 11) }).to_string()
}
/// What a format shows of a moment. Excel makes the first of March from 'Mar 2024', so nobody has written that day.
fn moment_of(value: f64, letters: &str, from_1904: bool) -> String {
    let seconds = round(value * 86_400.);
    let days = (seconds / 86_400.).floor();
    let clock = clock_of(seconds - days * 86_400.);
    let has_clock = re!(r"[hs]").test(letters);
    if has_clock && !re!(r"[yd]").test(letters) {
        return clock;
    }
    // Excel believes that there was a February 29, 1900.
    let start = if from_1904 { Date::utc(1904, 1, 1) } else { Date::utc(1899, 12, if days < 60. { 31 } else { 30 }) };
    if !(0.0..=3_000_000.).contains(&days) {
        return general_of(value);
    }
    let at = Date(start.0 + days as i64 * 86_400_000);
    if at.utc_day().0 > 9999 {
        return general_of(value);
    }
    let day = &at.iso()[..10];
    if !letters.contains('d') && day.ends_with("-01") {
        return day[..if letters.contains('m') || !day.ends_with("-01-01") { 7 } else { 4 }].into();
    }
    if has_clock && clock != "00:00" { format!("{day} {clock}") } else { day.into() }
}
fn clock_of(seconds: f64) -> String {
    let minutes = (seconds / 60.).floor();
    format!("{:0>2}:{:0>2}", Num((minutes / 60.).floor()).to_string(), Num(minutes % 60.).to_string())
}
bridge! {
"FORMATS"=>|_g|say(&*FORMATS),
"shownAs"=>|g|say(shown_as(&g.get::<String>(0)?,g.get(1)?,g.get::<Option<bool>>(2)?.unwrap_or_default())),
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_halves_in_the_last_shown_digit() {
        assert_eq!(shown_as("General", 1000000000.25, false), "1000000000.3");
        assert_eq!(shown_as("General", 10000000000.5, false), "10000000001");
        assert_eq!(shown_as("0", 1000000000000005., false), "1000000000000010");
    }
}
