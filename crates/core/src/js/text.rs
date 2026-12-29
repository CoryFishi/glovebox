//! Texts. JavaScript counts them in UTF-16 units, Rust in bytes. Wherever a length or a place is compared with a number,
//! it has to be counted as there.

use std::cmp::Ordering;
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

/// TextDecoder with its usual handling of a byte order mark. None if the name is unknown,
/// or for broken text when a clean reading was asked for.
pub fn decode(bytes: &[u8], charset: &str, fatal: bool) -> Option<String> {
    let label = charset.trim_matches(|c| matches!(c, '\t' | '\n' | '\x0c' | '\r' | ' ')).to_ascii_lowercase();
    if matches!(label.as_str(), "utf-8" | "utf8" | "unicode-1-1-utf-8" | "unicode11utf8" | "unicode20utf8" | "x-unicode20utf8") {
        let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes);
        return if fatal { std::str::from_utf8(bytes).ok().map(String::from) } else { Some(String::from_utf8_lossy(bytes).into_owned()) };
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let encoding = encoding_rs::Encoding::for_label_no_replacement(label.as_bytes())?;
        let (text, errors) = encoding.decode_with_bom_removal(bytes);
        (!fatal || !errors).then(|| text.into_owned())
    }
    #[cfg(target_arch = "wasm32")]
    None
}

/// `text.length`
pub fn len(text: &str) -> usize {
    if text.is_ascii() { text.len() } else { text.encode_utf16().count() }
}

/// The byte where so many UTF-16 units end. A character that would be cut in two is left out.
pub fn byte_at(text: &str, units: usize) -> usize {
    if text.is_ascii() {
        return units.min(text.len());
    }
    let mut seen = 0;
    for (at, sign) in text.char_indices() {
        if seen + sign.len_utf16() > units {
            return at;
        }
        seen += sign.len_utf16();
    }
    text.len()
}

/// `text.slice(from, to)`, also with places counted from the end
pub fn slice(text: &str, from: isize, to: Option<isize>) -> &str {
    let all = len(text);
    let place = |at: isize| if at < 0 { all.saturating_sub(at.unsigned_abs()) } else { (at as usize).min(all) };
    let (from, to) = (place(from), to.map_or(all, place));
    if from >= to { "" } else { &text[byte_at(text, from)..byte_at(text, to)] }
}

/// What JavaScript takes for white space
pub fn is_space(sign: char) -> bool {
    matches!(sign, '\t'..='\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'..='\u{200a}' | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}')
}
pub fn trim(text: &str) -> &str {
    text.trim_matches(is_space)
}
pub fn trim_start(text: &str) -> &str {
    text.trim_start_matches(is_space)
}
pub fn trim_end(text: &str) -> &str {
    text.trim_end_matches(is_space)
}

/// `a < b` and `list.sort()`
pub fn compare(a: &str, b: &str) -> Ordering {
    if a.is_ascii() || b.is_ascii() { a.cmp(b) } else { a.encode_utf16().cmp(b.encode_utf16()) }
}

/// `text.normalize('NFD').replace(/\p{M}/gu, '')`: 'Citroën' becomes 'Citroen'
pub fn without_accents(text: &str) -> String {
    if text.is_ascii() { text.to_owned() } else { text.nfd().filter(|sign| !is_combining_mark(*sign)).collect() }
}
/// The same with `NFKD`, which also takes '½' apart
pub fn without_accents_or_forms(text: &str) -> String {
    if text.is_ascii() { text.to_owned() } else { text.nfkd().filter(|sign| !is_combining_mark(*sign)).collect() }
}
pub fn nfc(text: &str) -> String {
    text.nfc().collect()
}
pub fn nfkc(text: &str) -> String {
    text.nfkc().collect()
}

/// `text.charAt(0).toUpperCase() + text.slice(1)`
pub fn upper_first(text: &str) -> String {
    let mut signs = text.chars();
    signs.next().map_or_else(String::new, |first| first.to_uppercase().chain(signs.flat_map(Some)).collect())
}
pub fn lower_first(text: &str) -> String {
    let mut signs = text.chars();
    signs.next().map_or_else(String::new, |first| first.to_lowercase().chain(signs.flat_map(Some)).collect())
}

/// `a.localeCompare(b)`, the way English sorts
pub fn locale_compare(a: &str, b: &str) -> Ordering {
    plain_compare(a, b).unwrap_or_else(|| compare_as_words(a, b))
}

/// Most of what gets sorted are days, ids and names in plain letters. Where the first two signs that differ aren't the same
/// letter once large and once small, they decide, and it needs no dictionary.
fn plain_compare(a: &str, b: &str) -> Option<Ordering> {
    const ORDER: &[u8] = b" _-,;:!?.'\"()[]{}@*/\\&#%`^+<=>|~$0123456789abcdefghijklmnopqrstuvwxyz";
    if a == b {
        return Some(Ordering::Equal);
    }
    if ![a, b].iter().all(|text| text.bytes().all(|sign| (b' '..=b'~').contains(&sign))) {
        return None;
    }
    let place = |sign: u8| ORDER.iter().position(|known| *known == sign.to_ascii_lowercase());
    for (one, other) in a.bytes().zip(b.bytes()) {
        if one != other {
            return Some(place(one)?.cmp(&place(other)?)).filter(|order| order.is_ne());
        }
    }
    Some(a.len().cmp(&b.len()))
}

#[cfg(not(target_arch = "wasm32"))]
fn compare_as_words(a: &str, b: &str) -> Ordering {
    use icu_collator::{Collator, CollatorBorrowed, options::CollatorOptions};
    thread_local!(static ENGLISH: CollatorBorrowed<'static> = Collator::try_new(icu_locale_core::locale!("en-US").into(), CollatorOptions::default()).expect("English is always there"));
    ENGLISH.with(|english| english.compare(a, b))
}
#[cfg(target_arch = "wasm32")]
fn compare_as_words(a: &str, b: &str) -> Ordering {
    js_sys::JsString::from(a).locale_compare(b, &js_sys::Array::new(), &js_sys::Object::new()).cmp(&0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn texts_are_counted_as_in_javascript() {
        assert_eq!([len("a’é"), len("🚗x")], [3, 3]);
        assert_eq!([slice("Torrent", 0, Some(3)), slice("Torrent", -3, None), slice("a’b", 1, Some(2)), slice("abc", 2, Some(1))], ["Tor", "ent", "’", ""]);
        assert_eq!(without_accents("Citroën Škoda"), "Citroen Skoda");
        assert_eq!(upper_first("éa b"), "Éa b");
    }

    #[test]
    fn lists_are_sorted_as_in_the_page() {
        let mut names = vec!["b", "A", "a", "B", "10-x", "2026-01-02", "2026-01", "Éa", "e", "f"];
        names.sort_by(|a, b| locale_compare(a, b));
        assert_eq!(names, ["10-x", "2026-01", "2026-01-02", "a", "A", "b", "B", "e", "Éa", "f"]);
    }

    #[test]
    fn plain_texts_are_sorted_as_by_the_dictionary() {
        let mut state = 7u32;
        let mut next = |most: u32| {
            state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (state >> 8) % most
        };
        for _ in 0..200_000 {
            let [a, b] = [0, 1].map(|_| {
                (0..=next(4)).map(|_| if next(3) == 0 { b"aAbBzZ09"[next(8) as usize] as char } else { char::from(b' ' + next(95) as u8) }).collect::<String>()
            });
            if let Some(order) = plain_compare(&a, &b) {
                assert_eq!(order, compare_as_words(&a, &b), "{a:?} and {b:?}");
            }
        }
    }
}
