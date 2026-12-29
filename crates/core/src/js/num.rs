//! Numbers, all of them `f64` as in JavaScript.

use std::fmt;

/// `Math.pow`, `Math.log`, `Math.sin` and `Math.hypot`, down to the last digit.
pub use super::host::{hypot, ln, pow, sin};

/// Writes a number the way JavaScript does: `5` and not `5.0`.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Num(pub f64);

impl fmt::Display for Num {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(ryu_js::Buffer::new().format(self.0))
    }
}

/// `value.toFixed(digits)`
pub fn to_fixed(value: f64, digits: u8) -> String {
    ryu_js::Buffer::new().format_to_fixed(value, digits).to_owned()
}

/// `Math.round(value)`: halves go up, also below zero.
pub fn round(value: f64) -> f64 {
    let down = value.floor();
    if value - down >= 0.5 { down + 1.0 } else { down }
}

/// `Number(text)`, where NaN stands for what isn't one.
pub fn number(text: &str) -> f64 {
    let text = super::text::trim(text);
    if text.is_empty() {
        return 0.0;
    }
    for (start, radix) in [("0x", 16), ("0b", 2), ("0o", 8)] {
        if text.get(..2).is_some_and(|begin| begin.eq_ignore_ascii_case(start)) {
            return u64::from_str_radix(&text[2..], radix).map_or(f64::NAN, |number| number as f64);
        }
    }
    match text {
        "Infinity" | "+Infinity" => f64::INFINITY,
        "-Infinity" => f64::NEG_INFINITY,
        _ if text.bytes().all(|sign| sign.is_ascii_digit() || b"+-.eE".contains(&sign)) => text.parse().unwrap_or(f64::NAN),
        _ => f64::NAN,
    }
}

/// `parseInt(text, 10)`
pub fn parse_int(text: &str) -> f64 {
    let text = super::text::trim_start(text);
    let (sign, digits) = match text.as_bytes().first() {
        Some(b'-') => (-1.0, &text[1..]),
        Some(b'+') => (1.0, &text[1..]),
        _ => (1.0, text),
    };
    let end = digits.bytes().take_while(u8::is_ascii_digit).count();
    if end == 0 { f64::NAN } else { sign * digits[..end].parse::<f64>().unwrap_or(f64::NAN) }
}

/// `value.toLocaleString('en-US')` with exactly so many decimals: '118,900.0'
pub fn grouped(value: f64, digits: u8) -> String {
    if value.is_infinite() {
        return if value.is_sign_negative() { "-∞" } else { "∞" }.into();
    }
    if value.is_nan() {
        return "NaN".into();
    }
    let written = Num(value).to_string();
    let mut fixed = if let Some((mantissa, power)) = written.split_once("e+") {
        // The exponent counts from the first digit, before the decimal point.
        let mut whole = mantissa.replace('.', "");
        let places = power.parse::<usize>().unwrap_or_default() + 1;
        whole.extend(std::iter::repeat_n('0', places.saturating_sub(whole.trim_start_matches('-').len())));
        whole
    } else if written.contains("e-") || written.split_once('.').is_some_and(|(_, tail)| tail.len() > digits as usize) {
        to_fixed(value, digits)
    } else {
        written
    };
    if digits > 0 {
        if !fixed.contains('.') {
            fixed.push('.');
        }
        let places = fixed.split_once('.').map_or(0, |(_, tail)| tail.len());
        fixed.extend(std::iter::repeat_n('0', digits as usize - places));
    }
    let (sign, rest) = fixed.strip_prefix('-').map_or(("", fixed.as_str()), |rest| ("-", rest));
    let (whole, decimals) = rest.split_once('.').map_or((rest, None), |(whole, decimals)| (whole, Some(decimals)));
    let mut out = String::from(sign);
    for (at, digit) in whole.chars().enumerate() {
        if at > 0 && (whole.len() - at) % 3 == 0 {
            out.push(',');
        }
        out.push(digit);
    }
    if let Some(decimals) = decimals {
        out.push('.');
        out.push_str(decimals);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_look_as_in_javascript() {
        assert_eq!([5.0, 0.1, 1e21, -0.0, 1e-7].map(|value| Num(value).to_string()), ["5", "0.1", "1e+21", "0", "1e-7"]);
        assert_eq!([(2.5, 0), (-2.5, 0), (1.005, 2), (0.5, 0), (1234.0, 1)].map(|(value, digits)| to_fixed(value, digits)), ["3", "-3", "1.00", "1", "1234.0"]);
        assert_eq!([2.5, -2.5, -0.2, 0.49999999999999994].map(round), [3.0, -2.0, 0.0, 0.0]);
        assert_eq!([" 12 ", "", "1e3", ".5", "0x1F"].map(number), [12.0, 0.0, 1000.0, 0.5, 31.0]);
        assert!(["12a", "1,000", "inf", "nan", "-"].iter().all(|text| number(text).is_nan()));
        assert_eq!([grouped(1234567.891, 1), grouped(-999.0, 0), grouped(1000.0, 0)], ["1,234,567.9", "-999", "1,000"]);
    }
}
