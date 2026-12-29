//! What a report has in its columns about each day.
use super::{
    history_blocks::is_nearly_day,
    history_columns::{Layout, Part, day_cell_of, is_whole},
    history_heads::{Bit, bits_of, column_at, is_across, is_words},
    history_letters::Letters,
    history_told::{Item, is_picture, items_in},
    history_words::is_address,
    table_days::{Day, day_of},
    table_entries::is_office,
    visit_lines::{CLEAR, Cell, Line, clearness, legibility, place},
};
use crate::js::{
    Re,
    text::{len, slice, trim},
};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    pub line: Line,
    /// Missing if nobody could read it.
    pub day: Option<Day>,
    /// Whether anything stands where the day should be.
    pub is_dated: bool,
    /// How well it was read, from 0 to 1.
    pub sure: f64,
    pub stand: Option<Bit>,
    pub source: Vec<Bit>,
    pub told: Vec<Bit>,
    pub items: Vec<Item>,
    /// Where each column begins in its first line.
    pub lefts: Vec<Option<f64>>,
}
pub fn events_in(parts: &[Part], letters: &Letters) -> Vec<Event> {
    let mut events: Vec<Event> = vec![];
    let day_below = centered_in(parts);
    let mut open: Option<usize> = None;
    // Below the last event stands what the words of the report mean.
    let mut over = false;
    for part in parts {
        if part.is_headed {
            open = None;
            over = false
        }
        let lines = &part.lines;
        let (left, right) = lines.iter().flat_map(|l| &l.pieces).fold((1f64, 0f64), |(left, right), p| (left.min(p.x), right.max(p.x + p.width)));
        for (index, line) in lines.iter().enumerate() {
            if let Some(i) = open
                && !events[i].told.is_empty()
                && let Some(before) = index.checked_sub(1).and_then(|i| lines.get(i))
                && is_wrapped(line, before, left, right)
            {
                events[i].told.push(Bit { text: line.cells[0].text.clone(), sure: 1. });
                continue;
            }
            let current = open.map(|i| &events[i]);
            let Cells { mut day, mut stand, source, told, lefts } = cells_of(line, part, current);
            let dated = day_below.iter().find(|(first, _)| *first == line).map_or(line, |(_, d)| *d);
            if dated != line {
                let cells = cells_of(dated, part, None);
                day = cells.day;
                stand = cells.stand;
            } else if day_below.iter().any(|(_, d)| *d == line) {
                day = nothing();
                stand = nothing()
            }
            let digits = digits_of(dated, &day.text);
            let on = day_of(digits);
            let mended_on = day_of(&re!(r"^(\d\d)\W?(\d\d)\W?((?:19|20)\d\d)$").replace(digits, "$1/$2/$3"));
            let is_day = is_whole(on) || is_whole(mended_on);
            let unread = is_nearly_day(&day.text) || NO_DAY.test(&day.text);
            // A single letter or number is only a mark that was misread.
            if !is_day && (is_across(line, &part.borders) || part.day == 0 && re!(r"[a-z]{4}", "i").test(&day.text) && !unread) {
                open = None;
                over = true;
                continue;
            }
            let new = is_day
                || unread
                || !told.text.is_empty()
                    && if over {
                        ONLY_SERVICED.test(&told.text)
                    } else {
                        current.is_none_or(|o| !o.told.is_empty() && is_undated(&stand, &source, &told, o, lines.get(index + 1), part))
                    };
            if new {
                over = false;
                let exact = is_whole(on);
                open = Some(events.len());
                events.push(Event {
                    line: dated.clone(),
                    day: if exact { on } else { mended_on.filter(|d| is_whole(Some(*d))) },
                    is_dated: !day.text.is_empty() && !NO_DAY.test(&day.text),
                    sure: if exact { day.sure } else { day.sure.min(CLEAR - 0.1) },
                    stand: re!(r"\d").test(&stand.text).then_some(stand),
                    source: vec![],
                    told: vec![],
                    items: vec![],
                    lefts,
                });
            }
            if let Some(i) = open {
                if !source.text.is_empty() {
                    events[i].source.push(source)
                }
                if !told.text.is_empty() {
                    events[i].told.push(told)
                }
            }
        }
    }
    for event in &mut events {
        event.mend(letters)
    }
    events
}
pub fn mended(bits: &[Bit], by: impl Fn(&str) -> String) -> Vec<Bit> {
    bits.iter().map(|bit| Bit { text: by(&bit.text), sure: bit.sure }).collect()
}
impl Event {
    pub(super) fn mend(&mut self, letters: &Letters) {
        self.source = mended(&self.source, |s| letters.named(s));
        self.items = items_in(&mended(&self.told, |s| letters.said(s)));
    }
}

/// Some web pages have the day of an event in the middle of its lines. For each of these events, this has its first line and the line with the day.
fn centered_in(parts: &[Part]) -> Vec<(&Line, &Line)> {
    let mut below = vec![];
    let (mut blocks, mut middle) = (0, 0);
    for p in parts {
        for block in p.lines.chunk_by(|a, b| b.middle - a.middle < 1.9 * b.height) {
            if block.len() < 2 {
                continue;
            }
            let mut dates = block.iter().filter(|l| day_cell_of(l, p).is_some());
            let Some(day) = dates.next() else { continue };
            if dates.next().is_some() {
                continue;
            }
            blocks += 1;
            let first = &block[0];
            if first != day {
                below.push((first, day));
                if (day.middle - (first.middle + block[block.len() - 1].middle) / 2.).abs() < 0.4 * day.height {
                    middle += 1
                }
            }
        }
    }
    if middle > 1 && middle * 2 > blocks { below } else { vec![] }
}

fn nothing() -> Bit {
    Bit { text: String::new(), sure: 1. }
}
static NO_DAY: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*(?:(?:date )?not (?:reported|available|known)|unknown|n\/a)\W*$", "i"));
static ONLY_SERVICED: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*(?:[a-z]\W+)?vehicle serviced\W*$", "i"));

/// On a web page, a text that is too long for its column goes on at the left edge of the page.
fn is_wrapped(line: &Line, before: &Line, left: f64, right: f64) -> bool {
    let ([cell, others @ ..], Some(piece)) = (line.cells.as_slice(), line.pieces.first()) else { return false };
    let Some(word) = re!(r"^[A-Za-z]\S*").exec(&cell.text) else { return false };
    if others.iter().any(|c| !is_picture(&c.text)) || re!(r"[:\d]").test(&cell.text) {
        return false;
    }
    let end =
        before.pieces.iter().map(|p| p.x + p.width).fold(f64::NEG_INFINITY, f64::max) + (len(word.all()) + 1) as f64 * (piece.width / len(&piece.text) as f64);
    cell.left < left + 0.01 && end > right
}

/// Whether something begins whose day is missing. Whoever publishes a report can black it out, and a photo can lose it. Then it isn't about the day above.
fn is_undated(stand: &Bit, source: &Bit, told: &Bit, open: &Event, next: Option<&Line>, part: &Part) -> bool {
    if re!(r"^\d{1,3}(?:[,.]\d{3})+$|^\d{1,6}$").test(&stand.text) || ONLY_SERVICED.test(&told.text) {
        return true;
    }
    if re!(r"^\W*(?:damage|accident) report\W*$", "i").test(&source.text) && re!(r"\breported\b|\btotal loss\b", "i").test(&told.text) {
        return true;
    }
    let complete = open.source.iter().any(|s| is_address(&s.text) || is_office(&s.text));
    // 'Nevada' above 'Motor Vehicle Dept.'
    complete
        && !is_address(&source.text)
        && (is_office(&source.text)
            || re!(r"^[A-Z][a-z]").test(&source.text) && next.is_some_and(|l| bits_of(l, &part.borders).get(part.source).is_some_and(|s| is_office(&s.text))))
}
fn digits_of<'a>(line: &'a Line, words: &'a str) -> &'a str {
    let Some(i) = line.text.find(words) else { return words };
    let at = len(&line.text[..i]);
    slice(&line.digits, at as isize, Some((at + len(words)) as isize))
}
struct Cells {
    day: Bit,
    stand: Bit,
    source: Bit,
    told: Bit,
    lefts: Vec<Option<f64>>,
}

/// What a line says in each column.
fn cells_of(line: &Line, part: &Part, open: Option<&Event>) -> Cells {
    let columns = &part.columns;
    let borders = &part.borders;
    // Two or three letters that could hardly be read are what is left of a logo.
    let pieces =
        line.pieces.iter().filter(|p| !(p.sure.unwrap_or(1.) < 0.6 && re!(r"^[a-z]{1,3}$", "i").test(&p.text)) && !is_picture(&p.text)).collect::<Vec<_>>();
    let cells = line
        .cells
        .iter()
        .filter(|c| !is_picture(&c.text) && pieces.iter().any(|p| p.x + p.width / 2. >= c.left && p.x + p.width / 2. <= c.right))
        .collect::<Vec<_>>();
    let mut lefts = vec![None; columns.len()];
    let mut bits = vec![nothing(); columns.len()];
    let places = places_of(&cells, part).or_else(|| {
        let open = open?;
        cells.iter().map(|cell| place_below(cell, &open.lefts)).collect::<Option<Vec<_>>>()
    });
    if let Some(places) = places.filter(|p| !p.is_empty() && p.iter().all(|&i| i < bits.len())) {
        for (c, &i) in cells.iter().zip(&places) {
            let p = place(line, c.from, c.to);
            bits[i] = Bit { text: trim(&c.text).into(), sure: if is_words(&c.text) { legibility(&p) } else { clearness(&p) } };
            lefts[i] = Some(c.left)
        }
        // Below their headings, the borders know better.
        if cells.iter().zip(places).all(|(c, i)| column_at(borders, c.left + 0.01) == i) {
            lefts.fill(None)
        }
    } else {
        // A box with advice begins a bit to the left of the comments.
        let moved = pieces
            .into_iter()
            .map(|p| {
                if let Some(&last) = borders.last()
                    && p.x < last
                    && p.x + p.width / 2. > last
                    && columns.get(part.source).is_some_and(|c| p.x > c.left + 0.02)
                {
                    p.with(|p| p.x = last)
                } else {
                    p.clone()
                }
            })
            .collect();
        let adjusted = line.with(|l| l.pieces = moved);
        for (dest, bit) in bits.iter_mut().zip(bits_of(&adjusted, borders)) {
            *dest = bit
        }
    }
    let bit = |i: usize| bits.get(i).cloned().unwrap_or_else(nothing);
    let (day, mut stand, mut source) = apart(bit(part.day), bit(part.stand), bit(part.source));
    // A picture on the page can shift the border: '61,204' is still a text of its own beside 'Nevada'.
    if stand.text.is_empty()
        && let Some(c) =
            cells.iter().find(|c| re!(r"^\d{1,3}(?:,\d{3})+$").test(&c.text) && source.text.strip_prefix(&c.text).is_some_and(|tail| tail.starts_with(' ')))
    {
        stand = Bit { text: c.text.clone(), sure: source.sure };
        source.text.drain(..c.text.len() + 1);
    }
    Cells { day, stand, source, told: bits.pop().unwrap_or_else(nothing), lefts }
}

/// The day, the mileage and the shop can be so close to each other that they look like one.
fn apart(day: Bit, mut stand: Bit, mut source: Bit) -> (Bit, Bit, Bit) {
    while let Some(m) = re!(r"^(.*?\d[\d,.]*) +([A-Z].*)$", "i").exec(&stand.text) {
        let name = m.or(2);
        if !re!(r"[a-z]{2}", "i").test(name) || re!(r"^(?:miles|mi|km)\b", "i").test(name) {
            break;
        }
        source = Bit { text: trim(&format!("{name} {}", source.text)).into(), sure: stand.sure.min(source.sure) };
        stand.text = m.or(1).into();
    }
    if day.text.is_empty() || stand.text.is_empty() {
        let value = format!("{} {}", day.text, stand.text);
        if let Some(m) = re!(r"^\W*(\d{1,2}\D\d{1,2}\D\d{4}) +(\d[\d,.]*)$").exec(trim(&value)) {
            let sure = day.sure.min(stand.sure);
            return (Bit { text: m.or(1).into(), sure }, Bit { text: m.or(2).into(), sure }, source);
        }
    }
    (day, stand, source)
}
/// Under which column of its event something stands.
fn place_below(cell: &Cell, lefts: &[Option<f64>]) -> Option<usize> {
    lefts
        .iter()
        .enumerate()
        .position(|(i, left)| left.is_some_and(|x| (x - cell.left).abs() < 0.012) && !lefts[i + 1..].iter().any(|n| n.unwrap_or(1.) < cell.right - 0.01))
}
/// On a page from the web, the texts can stand beside their headings, but there is still one for each of them. Only the mileage is often missing.
fn places_of(cells: &[&Cell], layout: &Layout) -> Option<Vec<usize>> {
    if !is_whole(day_of(&cells.get(layout.day)?.text)) {
        return None;
    }
    if cells.len() == layout.columns.len() {
        return Some((0..cells.len()).collect());
    }
    let without = cells.len() + 1 == layout.columns.len()
        && cells.iter().enumerate().all(|(i, c)| i == layout.day || re!("[a-z]", "i").test(&c.text))
        && !cells.iter().take(cells.len() - 1).enumerate().any(|(i, c)| i != layout.day && re!(r"\d{3}").test(&c.text));
    without.then(|| (0..cells.len()).map(|i| if i < layout.stand { i } else { i + 1 }).collect())
}
#[cfg(test)]
pub(super) fn report_lines(rows: &[&[&str]]) -> Vec<Line> {
    use super::{paper::RowOnPaper, visit_lines::lines_of};
    use crate::records::PieceOnPaper;
    let rows = rows
        .iter()
        .enumerate()
        .map(|(i, cells)| {
            RowOnPaper {
                page: 0.,
                text: cells.join("\t"),
                pieces: cells
                    .iter()
                    .enumerate()
                    .map(|(j, &text)| {
                        PieceOnPaper { text: text.into(), x: j as f64 * 0.25, width: 0.16, y: i as f64 * 0.03, height: 0.01, ..Default::default() }.into()
                    })
                    .collect(),
            }
            .into()
        })
        .collect::<Vec<_>>();
    lines_of(&rows)
}

#[test]
fn separates_events_and_mends_dates_and_letters() {
    use super::{history_heads::Column, history_letters::letters_of, history_told::Topic};
    let lines = report_lines(&[
        &["05/07/2015", "61,204", "Val ey Auto", "Oil changed"],
        &["06082016", "74,003", "Rose Auto", "Battery instal ed"],
        &["N/A", "90,000", "Lake Auto", "Vehicle serviced"],
    ]);
    let letters = letters_of(&lines);
    let columns = (0..4).map(|i| Column { left: i as f64 * 0.25, right: i as f64 * 0.25 + 0.16, ..Default::default() }).collect();
    let part = Part { lines, layout: Layout { columns, day: 0, stand: 1, source: 2 }, is_headed: true, borders: vec![0.2, 0.45, 0.7], ..Default::default() };
    let events = events_in(&[part], &letters);
    assert_eq!(events.len(), 3);
    assert_eq!(events[0].source[0].text, "Valley Auto");
    assert_eq!(events[0].stand.as_ref().map(|b| b.text.as_str()), Some("61,204"));
    assert_eq!(events[0].lefts, vec![None; 4]);
    assert_eq!(events[0].sure, 1.);
    assert_eq!(events[1].day.and_then(|d| d.pair), Some([6., 8.]));
    assert_eq!(events[1].sure, CLEAR - 0.1);
    assert_eq!(events[1].items[0].text, "Battery installed");
    assert_eq!(events[1].items[0].topic, Topic::Work);
    assert!(events[2].day.is_none() && !events[2].is_dated);
    assert_eq!(events[2].items[0].topic, Topic::Serviced);
}
bridge! {}
