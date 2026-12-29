//! The end of the car's VIN. The whole number is nobody's business, so only its last four characters leave this file.

use super::{
    paper::{Row, RowOnPaper, Said},
    visit_lines::{CLEAR, LEGIBLE, Label, Line, Part, Place, Where, above, before, clearness, lines_of, parts_at, pieces_at, says, says_last},
};
use crate::js::{
    Re,
    text::{len, slice},
};
use crate::sort::InOrder;
use std::sync::LazyLock;

/// Where the rows have a VIN, up to its last four characters, so that whoever keeps the words of a paper can leave it out.
/// One that was read wrong counts too, and one in several pieces has a part in each of them.
pub fn vins_on(rows: &[Row]) -> Vec<Part> {
    let lines = lines_of(rows);
    lines.iter().flat_map(|line| like_vins(&lines, line)).flat_map(|place| parts_at(&place)).collect()
}

const WEIGHTS: [u32; 17] = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const VALUES: [u32; 26] = [1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 2, 3, 4, 5, 0, 7, 0, 9, 2, 3, 4, 5, 6, 7, 8, 9];

/// One digit in the middle of a VIN proves the others. Cars made for Europe don't have it.
fn is_proven(vin: &str) -> bool {
    let rest = vin
        .bytes()
        .zip(WEIGHTS)
        .map(|(sign, weight)| {
            let value = if sign.is_ascii_uppercase() { VALUES[(sign - b'A') as usize] } else { u32::from(sign - b'0') };
            value * weight
        })
        .sum::<u32>()
        % 11;
    vin.as_bytes().get(8) == Some(&if rest == 10 { b'X' } else { b'0' + rest as u8 })
}

/// I, O and Q are never in a VIN, and its last four signs are digits.
fn as_vin(text: &str) -> String {
    let last = text.len().saturating_sub(4);
    text.bytes()
        .enumerate()
        .map(|(at, sign)| match sign.to_ascii_uppercase() {
            b'I' => '1',
            b'O' | b'Q' => '0',
            s if at < last => s as char,
            b'S' => '5',
            b'B' => '8',
            b'Z' => '2',
            b'G' => '6',
            b'L' => '1',
            b'D' => '0',
            b'T' => '7',
            s => s as char,
        })
        .collect()
}

/// Pairs that text recognition mixes up.
const MIXED: &[&str] =
    &["5S", "8B", "2Z", "6G", "0D", "1L", "1T", "7T", "EF", "4A", "UV", "VY", "CG", "PR", "MN", "HN", "KX", "S8", "38", "3B", "56", "17", "69", "08"];
static VIN: LazyLock<Re> =
    LazyLock::new(|| says(&["vin", "vehicle id", "vehicle i d", "v i n", "serial", "vin no", "vehicle id no", "vehicle identification"]));

pub fn vin_end_of(lines: &[Line]) -> Option<Said<String>> {
    let mut whole: Vec<_> = lines
        .iter()
        .flat_map(|line| vins_in(lines, line))
        .map(|(place, vin, named)| {
            let clear = clearness(&place);
            let right = is_proven(&vin);
            (place, vin, named, right, clear)
        })
        .collect();
    whole.order_by(|a, b| b.3.cmp(&a.3).then_with(|| b.4.total_cmp(&a.4)));
    let Some((place, vin, named, right, clear)) = whole.first() else { return lines.iter().find_map(|line| ends_in(lines, line)) };
    let end = &vin[13..];
    let rivaled = whole.iter().any(|(_, other, _, valid, _)| &other[13..] != end && valid == right);
    // Where every letter has a box of its own, reading is hard, but the digit in the middle proves them all.
    let is_clear = *clear
        > if *right {
            LEGIBLE
        } else if is_nearly_proven(vin) {
            CLEAR
        } else {
            0.95
        }
        || (*right && *named);
    Some(Said::new(end.to_owned(), pieces_at(place), !rivaled && is_clear))
}

static LAST: LazyLock<Re> = LazyLock::new(|| {
    says_last(&[
        "vin",
        "vin last",
        "vin ending",
        "vin ending in",
        "vin ends in",
        "vin end",
        "vin no",
        "vin number",
        "vin last digits",
        "vehicle id",
        "vehicle id no",
        "vehicle identification no",
        "vehicle identification number",
    ])
});
/// 'VIN ending in 0417', 'VIN …301294', 'VIN (LAST 8)  U6040417'
fn ends_in(lines: &[Line], line: &Line) -> Option<Said<String>> {
    // The second of '1402/1409' is where the odometer stood when the car left.
    re!(r#"(?<![A-Za-z\d]|\d ?\/ ?)(?<hidden>[*xX#•]{3,})?[A-Z\d]{0,4}(?<end>\d{4})(?![\w.,/-]*[\w])"#, "g").all(&line.text).find_map(|found| {
        let hidden = found.name("hidden").is_some();
        let from = len(&line.text[..found.start()]);
        let place = super::visit_lines::place(line, from, from + len(found.all()));
        let label = before(&place)
            .into_iter()
            .chain(std::iter::once_with(|| above(lines, &place)).flatten())
            .find(|one| is_right_before(one, &place) && LAST.test(&one.shape))?;
        // 'VIN: 2008 PONTIAC' only has an empty field.
        let year = re!(r#"^(?:19|20)\d\d$"#).test(found.all()) && !hidden && !re!(r#"last|end|[.…*]{2}"#, "i").test(&label.text);
        // The plate can stand right next to the VIN: 'CGR2217'
        let plate = len(found.all()) > 4 && !hidden && !re!(r#"\d{5}$"#).test(found.all());
        if year || plate {
            return None;
        }
        Some(Said::new(found.name("end")?.to_owned(), pieces_at(&place), clearness(&place) > CLEAR))
    })
}

fn is_right_before(label: &Label, place: &Place) -> bool {
    label.where_ == Where::Above || !re!(r#"[A-Za-z\d]"#).test(slice(&place.line.text, label.place.to as isize, Some(place.from as isize)))
}

/// One mistake in front of the last four explains why the number doesn't prove itself.
fn is_nearly_proven(vin: &str) -> bool {
    re!(r#"^\d{4}$"#).test(&vin[13..])
        && vin[..13]
            .char_indices()
            .any(|(at, sign)| MIXED.iter().any(|pair| pair.contains(sign) && is_proven(&format!("{}{}{}", &vin[..at], pair.replace(sign, ""), &vin[at + 1..]))))
}

/// Whether a text has a whole VIN in it, also one that was read wrong.
pub fn has_vin(text: &str) -> bool {
    if text.len() < 15 || text.bytes().filter(u8::is_ascii_digit).nth(3).is_none() {
        return false;
    }
    let lines = lines_of(&[Row::new(RowOnPaper { text: text.to_owned(), ..Default::default() })]);
    let Some(line) = lines.first() else { return false };
    let words = words_of(line);
    (0..words.len()).any(|i| runs_from(&words[i..]).any(|run| strength_of(&lines, line, &run) > 1))
}

struct Word<'a> {
    text: &'a str,
    from: usize,
    to: usize,
}

fn words_of(line: &Line) -> Vec<Word<'_>> {
    let (mut byte, mut units) = (0, 0);
    re!(r#"[A-Za-z\d]+"#, "g")
        .all(&line.text)
        .map(|found| {
            let from = units + len(&line.text[byte..found.start()]);
            byte = found.end();
            units = from + found.all().len();
            Word { text: found.all(), from, to: units }
        })
        .collect()
}

/// Everything that is a VIN or looks like one, without its last four characters.
fn like_vins(lines: &[Line], line: &Line) -> Vec<Place> {
    if line.text.bytes().filter(u8::is_ascii_digit).nth(3).is_none() {
        return vec![];
    }
    let words = words_of(line);
    let mut runs: Vec<_> = (0..words.len())
        .flat_map(|i| runs_from(&words[i..]))
        .filter_map(|run| {
            let strength = strength_of(lines, line, &run);
            (strength > 0).then_some((strength, run))
        })
        .collect();
    runs.order_by_key(|(strength, run)| (std::cmp::Reverse(*strength), run.text.len().abs_diff(17)));
    let mut found: Vec<Run> = vec![];
    for (_, run) in runs {
        if !found.iter().any(|other| run.from < other.to && other.from < run.to) {
            found.push(run)
        }
    }
    found
        .into_iter()
        .filter_map(|run| {
            let text = slice(&line.text, run.from as isize, Some(run.to as isize));
            let (end, _) = text.char_indices().rev().filter(|(_, c)| c.is_ascii_alphanumeric()).nth(3)?;
            Some(super::visit_lines::place(line, run.from, run.from + len(&text[..end])))
        })
        .collect()
}

/// Words that stand right next to each other.
struct Run<'a> {
    text: String,
    from: usize,
    to: usize,
    words: &'a [Word<'a>],
}

fn runs_from<'a>(words: &'a [Word<'a>]) -> impl Iterator<Item = Run<'a>> {
    words.iter().enumerate().scan(String::new(), move |text, (index, word)| {
        if text.len() + word.text.len() > 20 || (index > 0 && word.from - words[index - 1].to > 1) {
            return None;
        }
        text.push_str(word.text);
        Some(Run { text: text.clone(), from: words[0].from, to: word.to, words: &words[..=index] })
    })
}

/// How much a run looks like a VIN. A camera can lose some of the characters or see too many, and still everybody could read it.
fn strength_of(lines: &[Line], line: &Line, run: &Run) -> u8 {
    let text = &run.text;
    let digits = text.bytes().filter(u8::is_ascii_digit).count();
    if digits < 4 || digits + 2 > text.len() {
        return 0;
    }
    let named = || is_named_vin(lines, &super::visit_lines::place(line, run.from, run.to));
    let ended = re!(r#"\d{4}$"#).test(&as_vin(text));
    if run.words.len() == 1 {
        return if text.len() > 14 && !is_words(text) { 3 } else { u8::from(text.len() > 5 && ended && named()) };
    }
    // 'HECTOR LUNA 418 1187' can stand below the word VIN, too.
    if !ended || run.words.iter().any(|word| re!(r#"^[A-Za-z]{4,}$"#).test(word.text)) {
        return 0;
    }
    let between = re!(r#"[A-Za-z\d]"#, "g").replace(slice(&line.text, run.from as isize, Some(run.to as isize)), "");
    let specks = re!(r#"\s"#, "g").replace(&between, "");
    // '2CKDL/43F3U6040417' has nothing but a speck in it.
    if text.len() == 17 && len(&specks) < 2 && if between == specks { is_vin(text) } else { is_proven(&as_vin(text)) } {
        return 2;
    }
    u8::from(text.len() > 14 && text.len() < 20 && re!(r#"^[./,]*$"#).test(&specks) && named())
}

/// Also with spaces in it, because some forms have a box for each letter.
fn vins_in(lines: &[Line], line: &Line) -> Vec<(Place, String, bool)> {
    if line.text.len() < 17 || line.text.bytes().filter(u8::is_ascii_digit).nth(5).is_none() {
        return vec![];
    }
    let words = words_of(line);
    let mut found = vec![];
    for (i, first) in words.iter().enumerate() {
        let mut text = String::new();
        let mut end = first.from;
        for word in &words[i..] {
            if word.from - end > 1 || text.len() + word.text.len() > 17 {
                break;
            }
            text.push_str(word.text);
            end = word.to;
            if text.len() < 17 {
                continue;
            }
            if !is_vin(&text) {
                break;
            }
            let place = super::visit_lines::place(line, first.from, end);
            let named = is_named_vin(lines, &place);
            // 'Customer5095550117' without its first letter has 17 signs, too.
            let is_word = re!(r#"[a-z]{3}"#).test(&text) && re!(r#"[A-Z]"#).test(&line.text);
            if named || (word.text == text && !is_word) {
                found.push((place, as_vin(&text), named))
            }
            break;
        }
    }
    found
}

/// Text recognition loses the spaces between words: '2027or101614miles'. Only European VINs have that many letters in a row, 'WVWZZZAUZUW', and the end is always a number.
fn is_words(text: &str) -> bool {
    let end = &text[text.len() - 4..];
    (re!(r#"[A-Za-z]{9}"#).test(text) && !re!(r#"^[A-Z\d]{3}ZZZ"#, "i").test(text))
        || !(re!(r#"\d.*\d.{0,2}$"#).test(end) || re!(r#"^[\dBDGILOQSZT]{4}$"#, "i").test(end))
}

fn is_named_vin(lines: &[Line], place: &Place) -> bool {
    before(place).is_some_and(|label| VIN.test(&label.shape)) || above(lines, place).is_some_and(|label| VIN.test(&label.shape))
}

fn is_vin(text: &str) -> bool {
    let digits = text.bytes().filter(u8::is_ascii_digit).count();
    digits > 5
        && digits < 16
        && !is_words(text)
        && re!(r#"[A-Za-z]"#).test(&text[..5])
        && re!(r#"^\d{3,4}$"#).test(&re!(r#"[A-Z]"#).replace(&as_vin(text)[13..], ""))
}

bridge! {
 "vinsOn"=>|given|say(vins_on(&given.get::<Vec<Row>>(0)?)),
 "vinEndOf"=>|given|or_undefined(vin_end_of(&given.get::<Vec<Line>>(0)?)),
 "hasVin"=>|given|say(has_vin(&given.get::<String>(0)?)),
}

#[test]
fn words_keep_their_positions_after_long_non_ascii_text() {
    let text = format!("é {}🛞 VIN: A23BC45DE67FG8901", "oil  ".repeat(10_000));
    let piece = crate::records::PieceOnPaper { text: text.clone(), width: 1., height: 1., ..Default::default() };
    let parts = vins_on(&[RowOnPaper { text, page: 0., pieces: vec![piece.into()] }.into()]);
    assert_eq!(parts.iter().map(|p| (p.from, p.to)).collect::<Vec<_>>(), [(50_010, 50_023)]);
}
