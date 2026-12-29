//! The headings of a printed table, and what stands in the columns below them.
use super::{
    table_heads::{Field, head_of},
    visit_lines::{Cell, Line},
    visit_words::{Speller, alike, speller},
};
use crate::{
    js::text::{len, slice, trim},
    records::Piece,
};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;
/// The headings of a printed table, and what stands in the columns below them.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Column {
    /// As it was meant: 'Mileage', also if a letter was misread.
    pub text: String,
    /// What it says, if anybody knows.
    pub field: Option<Field>,
    pub left: f64,
    pub right: f64,
}
const WORDS: &[&str] = &[
    "date",
    "service",
    "serviced",
    "services",
    "performed",
    "completed",
    "odometer",
    "mileage",
    "miles",
    "reading",
    "description",
    "details",
    "operation",
    "operations",
    "amount",
    "charges",
    "total",
    "price",
    "cost",
    "vendor",
    "source",
    "location",
    "comments",
    "notes",
    "remarks",
    "invoice",
    "number",
    "technician",
    "advisor",
    "opcode",
    "gallons",
    "repair",
    "repairs",
    "maintenance",
    "work",
    "done",
    "shop",
    "dealer",
    "facility",
    "type",
    "category",
    "labor",
    "parts",
    "customer",
    "quantity",
    "vehicle",
    "history",
    "opened",
    "closed",
    "meter",
    "event",
    "location",
    "task",
];
static SPELLING: LazyLock<Speller> = LazyLock::new(|| {
    let mut spelling = speller(None);
    for word in WORDS {
        spelling.learn(word, None)
    }
    spelling
});
/// One letter can be misread: 'Mileoge'
fn mended(text: &str) -> String {
    re!(r"[A-Za-z|!\d]{6,}", "g")
        .replace_by(text, |m| {
            let shape = alike(&m.all().to_lowercase());
            SPELLING.exact(&shape).map(str::to_owned).or_else(|| SPELLING.almost(&shape)).unwrap_or_else(|| m.all().into())
        })
        .into_owned()
}
fn meaning_of(text: &str, left: f64, right: f64) -> Column {
    let mut column = Column { text: text.into(), field: head_of(text).means.first().copied(), left, right };
    if column.field.is_none() {
        let other = mended(text);
        if let Some(&f) = head_of(&other).means.first() {
            column.field = Some(f);
            column.text = other
        }
    }
    column
}
/// The columns that a line has the headings of. `null` if it is no such line.
pub fn headings_in(line: &Line) -> Option<Vec<Column>> {
    if line.cells.len() + line.pieces.len() < 4
        || re!(r"\d{3}|\d[/.:-]\d|:\s*\S").test(&line.text)
        || line.cells.iter().any(|c| re!(r"^[•·*▪◦‣+–—-] ?\w").test(&c.text))
    {
        return None;
    }
    let mut columns = vec![];
    for c in &line.cells {
        let whole = meaning_of(&c.text, c.left, c.right);
        if whole.field.is_some() {
            columns.push(whole);
            continue;
        }
        let pieces = line.pieces.iter().filter(|p| p.x + p.width / 2. > c.left && p.x + p.width / 2. < c.right);
        // Narrow columns are so close to each other that they look like one, but not as close as two words.
        let mut parts: Vec<Vec<&Piece>> = vec![];
        for p in pieces {
            if let Some(group) = parts.last_mut()
                && let Some(last) = group.last()
                && p.x - last.x - last.width < 1.2 * (last.width / len(&last.text) as f64).min(p.width / len(&p.text) as f64)
            {
                group.push(p)
            } else {
                parts.push(vec![p])
            }
        }
        if parts.len() < 2 {
            let others: Vec<_> = line.cells.iter().filter(|x| x.text != c.text).filter_map(|x| meaning_of(&x.text, x.left, x.right).field).collect();
            columns.extend(apart(whole, &others))
        } else {
            for part in parts {
                let text = part.iter().map(|p| p.text.as_str()).collect::<Vec<_>>().join(" ");
                let last = part.last()?;
                columns.push(meaning_of(&text, part[0].x, last.x + last.width))
            }
        }
    }
    let known = columns.iter().filter(|c| c.field.is_some()).count();
    (known > 1 && known * 2 >= columns.len() && !columns.iter().any(|c| len(&c.text) > 40)).then_some(columns)
}
/// 'Mileage Source' can be read as one text, although each of the two has a column of its own. `others` are the fields of the other columns.
fn apart(column: Column, others: &[Field]) -> Vec<Column> {
    let text = &column.text;
    let at = |n: usize| column.left + (column.right - column.left) * n as f64 / len(text) as f64;
    for (i, _) in text.match_indices(' ') {
        let index = len(&text[..i]);
        let one = meaning_of(&text[..i], column.left, at(index));
        let other = meaning_of(&text[i + 1..], at(index + 1), column.right);
        if let (Some(a), Some(b)) = (one.field, other.field)
            && !others.contains(&a)
            && !others.contains(&b)
            && a != b
            && [a, b].iter().any(|f| matches!(f, Field::Day | Field::Odometer))
        {
            return vec![one, other];
        }
    }
    vec![column]
}
fn over(c: &Cell, left: f64, right: f64) -> bool {
    c.right.min(right) - c.left.max(left) > 0.3 * (c.right - c.left).min(right - left)
}
#[derive(Clone, Debug, Serialize)]
pub struct Headings {
    pub columns: Vec<Column>,
    pub from: usize,
    pub to: usize,
}
/// Headings can take three lines: 'Odometer' stands above the others, and 'Reading' below them. `from` and `to` are the lines they take.
pub fn headings_at(page: &[Line], index: usize) -> Option<Headings> {
    let line = page.get(index)?;
    let mut columns = headings_in(line)?;
    let near = |i: usize| {
        page.get(i)
            .filter(|l| (l.middle - line.middle).abs() < 2.5 * line.height && !re!(r"\d").test(&l.text) && l.cells.iter().all(|c| len(&c.text) < 20))
            .map_or(&[][..], |l| &l.cells[..])
    };
    let above = index.checked_sub(1).map_or(&[][..], near);
    let below = near(index + 1);
    let between: Vec<_> = above
        .iter()
        .filter_map(|cell| {
            let under = below.iter().find(|c| over(c, cell.left, cell.right))?;
            if columns.iter().any(|c| over(cell, c.left, c.right)) {
                return None;
            }
            let both = meaning_of(&format!("{} {}", cell.text, under.text), cell.left.min(under.left), cell.right.max(under.right));
            both.field.map(|_| both)
        })
        .collect();
    let joined = |all: &[Column], cells: &[Cell], is_above: bool| -> Option<Vec<Column>> {
        if cells.is_empty() || !cells.iter().all(|cell| all.iter().chain(&between).any(|c| over(cell, c.left, c.right))) {
            return None;
        }
        all.iter()
            .map(|c| {
                let words = cells.iter().filter(|x| over(x, c.left, c.right)).map(|x| x.text.as_str()).collect::<Vec<_>>().join(" ");
                if words.is_empty() {
                    return Some(c.clone());
                }
                let name = if is_above { format!("{words} {}", c.text) } else { format!("{} {words}", c.text) };
                let both = meaning_of(&name, c.left, c.right);
                (both.field.is_some() || c.field.is_none()).then_some(both)
            })
            .collect()
    };
    let (mut from, mut to) = (index, index);
    if let Some(more) = joined(&columns, above, true) {
        from -= 1;
        columns = more
    }
    if let Some(more) = joined(&columns, below, false) {
        to += 1;
        columns = more
    }
    columns.extend(between);
    columns.sort_by(|a, b| a.left.total_cmp(&b.left));
    Some(Headings { columns, from, to })
}
/// Where one column ends and the next one begins. Between two headings, that is where the fewest texts cross, and wider than the space between two words.
pub fn borders_of(columns: &[Column], lines: &[Line]) -> Vec<f64> {
    borders(columns, lines.iter().flat_map(|l| &l.pieces))
}
pub(super) fn borders<'a>(columns: &[Column], pieces: impl Iterator<Item = &'a Piece>) -> Vec<f64> {
    let middle = |c: &Column| (c.left + c.right) / 2.;
    // A sentence below a visit can run across all columns.
    let wide = |(left, right): &(f64, f64)| columns.iter().filter(|c| middle(c) > *left && middle(c) < *right).count() > 2;
    let edges: Vec<_> = columns.iter().map(|c| (c.left, c.right)).chain(pieces.map(|p| (p.x, p.x + p.width)).filter(|t| !wide(t))).collect();
    columns
        .windows(2)
        .map(|pair| {
            let (from, to) = (middle(&pair[0]), middle(&pair[1]));
            let mut gaps = vec![(usize::MAX, from, from)];
            let mut at = from;
            while at <= to {
                let crossed = edges.iter().filter(|&&(a, b)| a < at - 0.003 && b > at + 0.003).count();
                if let Some(last) = gaps.last_mut()
                    && last.0 == crossed
                {
                    last.2 = at
                } else {
                    gaps.push((crossed, at, at))
                }
                if at + 0.002 == at {
                    break;
                }
                at += 0.002
            }
            gaps.into_iter().min_by(|a, b| a.0.cmp(&b.0).then((b.2 - b.1).total_cmp(&(a.2 - a.1)))).map_or(from, |(_, a, b)| (a + b) / 2.)
        })
        .collect()
}
/// In which column something stands.
pub fn column_at(borders: &[f64], x: f64) -> usize {
    borders.iter().position(|&b| x < b).unwrap_or(borders.len())
}
/// What a line says in one column, and how surely that was read.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bit {
    pub text: String,
    pub sure: f64,
}
/// What a line says in each column. A piece across a border is cut where its nearest space is.
pub fn bits_of(line: &Line, borders: &[f64]) -> Vec<Bit> {
    let mut bits = vec![Bit { text: String::new(), sure: 1. }; borders.len() + 1];
    let mut add = |i: usize, text: &str, sure: f64| {
        let bit = &mut bits[i];
        let text = trim(text);
        if !text.is_empty() {
            if !bit.text.is_empty() {
                bit.text.push(' ')
            }
            bit.text.push_str(text);
            bit.sure = bit.sure.min(sure);
        }
    };
    for piece in &line.pieces {
        let text = &piece.text;
        let sure = sureness_of(piece);
        let size = len(text);
        let letter = piece.width / size.max(1) as f64;
        let mut from = 0;
        for (i, &border) in borders.iter().enumerate() {
            let at = (border - piece.x) / letter;
            if at <= from as f64 + 1. || at >= size as f64 - 1. {
                continue;
            }
            let space = re!(r"\s+", "g")
                .all(text)
                .map(|m| len(&text[..m.start()]))
                .filter(|&j| j > from && (j as f64 - at).abs() < 4.)
                .min_by(|&a, &b| (a as f64 - at).abs().total_cmp(&(b as f64 - at).abs()));
            if let Some(space) = space {
                add(i, slice(text, from as isize, Some(space as isize)), sure);
                from = space
            }
        }
        let rest = slice(text, from as isize, None);
        // A long text begins in its column and reaches into the next one. A number does so the other way round.
        let x = if re!(r"^[\W\d]+$").test(rest) { piece.x + piece.width - letter } else { piece.x + (from + 1) as f64 * letter };
        add(column_at(borders, x), rest, sure)
    }
    bits
}
/// A number has to be right as a whole. A sentence with one wrong letter still says what it says.
fn sureness_of(p: &Piece) -> f64 {
    let sure = p.sure.unwrap_or(1.);
    if is_words(&p.text) { sure.powf(1_f64.min(6. / len(&p.text) as f64)) } else { sure }
}
pub fn is_words(text: &str) -> bool {
    re!("[a-z]{3}", "i").test(text)
}
/// Whether a line runs across the columns, as a sentence below the table does. Its words can have been read one by one.
pub fn is_across(line: &Line, borders: &[f64]) -> bool {
    let crosses = |t: &str, left: f64, right: f64| len(t) > 25 && borders.iter().filter(|&&b| b > left + 0.01 && b < right - 0.01).count() > 1;
    line.pieces.iter().any(|p| crosses(&p.text, p.x, p.x + p.width))
        || matches!(line.cells.as_slice(),[first] if borders.first().is_some_and(|&b|first.left<b)&&crosses(&first.text,first.left,first.right))
}
#[derive(Deserialize)]
struct Pieces {
    pieces: Vec<Piece>,
}
bridge! {
    "headingsIn" => |given| say(headings_in(&given.get(0)?)),
    "headingsAt" => |given| say(headings_at(&given.get::<Vec<Line>>(0)?, given.get(1)?)),
    "columnAt" => |given| say(column_at(&given.get::<Vec<f64>>(0)?, given.get(1)?)),
    "bitsOf" => |given| say(bits_of(&given.get(0)?, &given.get::<Vec<f64>>(1)?)),
    "isWords" => |given| say(is_words(&given.get::<String>(0)?)),
    "isAcross" => |given| say(is_across(&given.get(0)?, &given.get::<Vec<f64>>(1)?)),

    "bordersOf" => |given| say(borders(&given.get::<Vec<Column>>(0)?, given.get::<Vec<Pieces>>(1)?.iter().flat_map(|l|&l.pieces))),
}
