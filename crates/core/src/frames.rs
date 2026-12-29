use serde::{Deserialize, Serialize};
use std::collections::HashMap;
/// What one of the car's computers said, put back together from its lines.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Answer {
    /// '7E8' on 11-bit cars, the last two digits of the address ('10') on all others.
    pub computer: String,
    pub data: Vec<u8>,
}
#[derive(Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct Reply {
    pub answers: Vec<Answer>,
    /// Part of a message was lost or garbled, so asking again is worthwhile.
    pub damaged: bool,
}
pub fn is_can(protocol: &str) -> bool {
    re!(r"^[6-9]$").test(protocol)
}
struct Long {
    data: Vec<u8>,
    missing: isize,
    last: u8,
}
/// Turns the adapter's lines into messages. Expects headers to be switched on.
/// Protocol is the adapter's own number for it: 6 and 8 are CAN with short
/// addresses, 7 and 9 CAN with long ones, 1 to 5 are the older systems.
pub fn parse_reply(lines: &[impl AsRef<str>], protocol: &str) -> Reply {
    let mut answers = vec![];
    let mut damaged = false;
    let mut long: HashMap<String, Long> = HashMap::new();
    for line in lines {
        let hex = re!(r"^SEARCHING\.*|^BUS INIT: *\.*(OK)?").replace(line.as_ref(), "").replace(' ', "");
        // What the adapter says when the car has nothing to say. Anything else unreadable is damage.
        if re!(r"^(NODATA|OK|\?)?$").test(&hex) {
            continue;
        }
        let Some((computer, bytes)) = read_frame(&hex, protocol) else {
            damaged = true;
            continue;
        };
        if !is_can(protocol) {
            answers.push(Answer { computer, data: bytes });
            continue;
        }
        // ISO-TP: the first byte says whether this is a whole message (0), the
        // start of a long one (1) or a numbered continuation (2).
        let first = bytes.first().copied().unwrap_or_default();
        let low = first & 0x0f;
        match first >> 4 {
            0 => {
                if low == 0 || bytes.len() <= low as usize {
                    damaged = true
                } else {
                    answers.push(Answer { computer, data: bytes[1..=low as usize].to_vec() })
                }
            }
            1 => {
                if bytes.len() < 8 {
                    damaged = true
                } else {
                    long.insert(computer, Long { data: bytes[2..].to_vec(), missing: ((isize::from(low) << 8) | isize::from(bytes[1])) - 6, last: 0 });
                }
            }
            2 => {
                let Some(message) = long.get_mut(&computer) else {
                    damaged = true;
                    continue;
                };
                if low == message.last {
                    continue;
                } // The same frame again.
                let end = 1 + message.missing;
                let end = if end < 0 { bytes.len().saturating_sub(end.unsigned_abs()) } else { bytes.len().min(end as usize) };
                let more = bytes.get(1..end).unwrap_or_default();
                if low != (message.last + 1) % 16 || (more.len() as isize) < message.missing.min(7) {
                    long.remove(&computer);
                    damaged = true;
                    continue;
                }
                message.data.extend_from_slice(more);
                message.missing -= more.len() as isize;
                message.last = low;
                if message.missing == 0 {
                    answers.push(Answer { computer, data: message.data.clone() })
                }
            }
            _ => {}
        }
    }
    Reply { answers, damaged: damaged || long.values().any(|m| m.missing > 0) }
}
fn read_frame(hex: &str, protocol: &str) -> Option<(String, Vec<u8>)> {
    if !re!(r"^[0-9A-F]+$").test(hex) {
        return None;
    }
    if matches!(protocol, "6" | "8") {
        return (hex.len() >= 5).then(|| (hex[..3].into(), to_bytes(&hex[3..])));
    }
    if matches!(protocol, "7" | "9") {
        return (hex.len() >= 10).then(|| (hex[6..8].into(), to_bytes(&hex[8..])));
    }
    let bytes = to_bytes(hex);
    if bytes.len() < 5 {
        return None;
    }
    // KWP (4 and 5) puts the length in a fourth header byte if it isn't in the first.
    let header = if matches!(protocol, "4" | "5") && bytes[0] & 0x3f == 0 { 4 } else { 3 };
    Some((hex[4..6].into(), bytes[header..bytes.len() - 1].to_vec()))
}
pub fn to_bytes(hex: &str) -> Vec<u8> {
    hex.as_bytes().as_chunks::<2>().0.iter().filter_map(|pair| u8::from_str_radix(std::str::from_utf8(pair).ok()?, 16).ok()).collect()
}
pub fn to_hex(byte: u8) -> String {
    format!("{byte:02X}")
}

// The adapter only deals in bytes, but the page can ask for any number on its own.
fn hex_number(value: f64) -> String {
    if !value.is_finite() {
        return crate::js::Num(value).to_string().to_uppercase();
    }
    if (0.0..=255.0).contains(&value) && value.fract() == 0.0 {
        return to_hex(value as u8);
    }
    let digit = |v: f64| b"0123456789ABCDEF"[(v % 16.) as usize] as char;
    let mut whole = value.abs().trunc();
    let mut digits = vec![digit(whole)];
    while whole >= 16. {
        whole = (whole / 16.).trunc();
        digits.push(digit(whole));
    }
    if value < 0. {
        digits.push('-');
    }
    let mut hex: String = digits.into_iter().rev().collect();
    let mut fraction = value.abs().fract();
    if fraction != 0. {
        hex.push('.');
        while fraction != 0. {
            fraction *= 16.;
            hex.push(digit(fraction));
            fraction = fraction.fract();
        }
    }
    hex
}
// Only validated hex goes into a frame. A pair supplied on its own may have
// just one digit, or no number at all.
fn byte_numbers(hex: &str) -> crate::bridge::Answer {
    use crate::bridge::{say, say_number};
    if hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return say(to_bytes(hex));
    }
    let units: Vec<_> = hex.encode_utf16().collect();
    let values = units
        .as_chunks::<2>()
        .0
        .iter()
        .map(|pair| {
            let pair = String::from_utf16_lossy(pair);
            let pair = crate::js::text::trim_start(&pair);
            let (sign, digits) = match pair.as_bytes().first() {
                Some(b'-') => (-1., &pair[1..]),
                Some(b'+') => (1., &pair[1..]),
                _ => (1., pair),
            };
            let digits = digits.strip_prefix("0x").or_else(|| digits.strip_prefix("0X")).unwrap_or(digits);
            let n = digits.bytes().take_while(u8::is_ascii_hexdigit).count();
            say_number(sign * u8::from_str_radix(&digits[..n], 16).map_or(f64::NAN, f64::from))
        })
        .collect::<Result<Vec<_>, _>>()?;
    Ok(serde_json::Value::Array(values))
}
bridge! {
"isCan"=>|g|say(is_can(&g.get::<String>(0)?)),
"parseReply"=>|g|say(parse_reply(&g.get::<Vec<String>>(0)?,&g.get::<String>(1)?)),
"toBytes"=>|g|byte_numbers(&g.get::<String>(0)?),
"toHex"=>|g|say(hex_number(g.get(0)?)),
}

#[test]
fn hex_given_something_other_than_one_byte() {
    for (value, expected) in [(256., "100"), (-10., "-A"), (1.5, "1.8"), (1e30, "C9F2C9CD04675000000000000")] {
        let mut given = crate::bridge::Given::new(vec![serde_json::json!(value)]);
        assert_eq!(call("toHex", &mut given), Some(Ok(expected.into())));
    }
}
