//! Where the tables of a file begin and end. An app puts several below each other, and people also put two side by side.
use super::{
    job_words::jobs_in,
    table_cars::{Rank, called_in, card_on, is_model},
    table_days::{day_in, day_of},
    table_heads::{Field::*, Head, UNNAMED, head_of},
    table_numbers::amount_of,
    table_turned::{Placed, turned},
};
use crate::{
    js::text::{len, trim},
    same::Same,
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;

#[skip_serializing_none]
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct TableLine {
    /// Which line of the file it is, counted from 0.
    pub at: usize,
    pub cells: Vec<String>,
    /// An empty line stands before it.
    pub is_apart: bool,
    /// It has the names of the columns, however they sound.
    pub is_head: Option<bool>,
}
pub type Line = Same<TableLine>;
pub fn cell(cells: &[String], column: usize) -> &str {
    cells.get(column).map_or("", String::as_str)
}
impl TableLine {
    pub fn cell(&self, column: usize) -> &str {
        cell(&self.cells, column)
    }
    pub fn with_cells(&self, cells: Vec<String>) -> Line {
        TableLine { cells, at: self.at, is_apart: self.is_apart, is_head: self.is_head }.into()
    }
}
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Table {
    /// What stands right above it: 'Fill-Up Records'
    pub titles: Vec<String>,
    pub heads: Vec<Head>,
    /// It has no heading at all.
    pub is_bare: bool,
    pub lines: Vec<Line>,
}
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
pub struct Blocks {
    pub tables: Vec<Table>,
    /// Lines above the first table and between two of them: the name of the car, a remark.
    pub loose: Vec<Line>,
}
static EMPTY: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^(?:[-–—.\s]+|n\/?a|null|none|nil|undefined|nan|\?+|#(?:N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!)|\p{Sc}\s*-+)$", "iu")
});
fn clean(cell: &str) -> String {
    let text = re!(r"[\u00a0\u202f\t ]+", "g").replace(cell, " ");
    let text = trim(&text);
    if EMPTY.test(text) { String::new() } else { text.into() }
}
pub fn blocks_in(cells: &[Vec<String>]) -> Blocks {
    let rows = cells.iter().enumerate().map(|(at, row)| Placed { at, cells: row.iter().map(|x| clean(x)).collect(), is_head: None }).collect();
    let mut lines = vec![];
    let mut apart = true;
    for row in turned(rows) {
        let line = TableLine { at: row.at, cells: row.cells, is_head: row.is_head, is_apart: apart };
        // A line of dashes separates as well as an empty one.
        apart = line.cells.iter().all(String::is_empty);
        if !apart {
            lines.push(Line::new(line))
        }
    }
    let mut groups: Vec<(Vec<Part>, Vec<Line>)> = vec![];
    let mut loose = vec![];
    let mut i = 0;
    while i < lines.len() {
        let line = &lines[i];
        let next = lines.get(i + 1);
        if is_section(line) {
            // In an export the headings follow at once, in whatever language.
            let heads = next.filter(|n| !is_section(n)).map(|n| heads_of(&n.cells)).unwrap_or_default();
            i += 1 + usize::from(!heads.is_empty());
            groups.push((vec![Part { table: Table { titles: vec![title_of(line)], heads, ..Default::default() }, ..Default::default() }], vec![]));
            continue;
        }
        let header = header_at(&lines, i, !groups.is_empty() && (!line.is_apart || next.is_none()));
        let (current, before) = match groups.last_mut() {
            Some((parts, rows)) => (parts.first(), rows),
            None => (None, &mut loose),
        };
        let Some(header) = header else {
            before.push(line.clone());
            i += 1;
            continue;
        };
        i += header.lines;
        // Printed page by page, or once for each year.
        if let Some(part) = current
            && is_same(&header.heads, &part.table.heads)
        {
            while before.last().is_some_and(|l| filled(l) == 1 && part.table.titles.contains(&title_of(l))) {
                before.pop();
            }
            continue;
        }
        // The cars of two tables next to each other can also stand a line higher.
        let above = header.above.or_else(|| {
            if before.last().is_some_and(|l| filled(l) > 1 && l.cells.iter().all(|c| c.is_empty() || is_car(c))) {
                Some(before.pop()?.cells.clone())
            } else {
                None
            }
        });
        let titles = take_titles(before);
        let parts = side_by_side(&header.heads, &titles, above.as_deref().unwrap_or_default());
        // All parts share the lines until they are cut apart below.
        groups.push((parts, vec![]));
    }
    if groups.is_empty() {
        let Some(from) = loose
            .iter()
            .enumerate()
            .position(|(i, l)| filled(l) > 1 && (l.cells.iter().any(|c| day_of(c).is_some()) || loose[i..].iter().all(|x| filled(x) > 1)))
        else {
            return Blocks { loose, tables: vec![] };
        };
        let wide = loose.iter().map(|l| l.cells.len()).max().unwrap_or_default();
        let titles = loose[..from].iter().filter(|l| filled(l) == 1).map(title_of).collect();
        groups.push((
            vec![Part { table: Table { titles, heads: vec![UNNAMED.clone(); wide], is_bare: true, lines: vec![] }, ..Default::default() }],
            loose.split_off(from),
        ));
    }
    let tables = groups.into_iter().flat_map(|(parts, lines)| parts.into_iter().map(move |part| cut_out(part, &lines))).collect();
    Blocks { tables, loose }
}
fn heads_of(cells: &[String]) -> Vec<Head> {
    cells.iter().map(|c| head_of(c)).collect()
}
fn filled(line: &Line) -> usize {
    line.cells.iter().filter(|c| !c.is_empty()).count()
}
fn title_of(line: &Line) -> String {
    trim(&re!(r"^#+\s*").replace(line.cells.iter().find(|c| !c.is_empty()).map_or("", String::as_str), "")).into()
}
/// '## Log', '##Refuelling'
fn is_section(line: &Line) -> bool {
    filled(line) == 1 && line.cells.iter().any(|c| re!(r"^##\s*[\p{L}]", "u").test(c))
}
/// Whether a cell is something that was written down, and no heading.
fn is_value(cell: &str) -> bool {
    if !re!(r"\d").test(cell) || !head_of(cell).means.is_empty() {
        return false;
    }
    day_of(cell).is_some() || (amount_of(cell, false).is_some_and(|a| len(&re!("[^a-z]", "gi").replace(&a.words, "")) < 4) && !is_model(cell))
}
fn is_car(cell: &str) -> bool {
    called_in(cell).is_some_and(|c| matches!(c.is, Rank::Car | Rank::Kind))
}
struct Header {
    heads: Vec<Head>,
    /// How many lines it takes.
    lines: usize,
    /// What stands above the headings, over several columns: 'Fuel', 'Service'
    above: Option<Vec<String>>,
}
/// `isAmong`: it stands among the lines of a table, so it has to be clearly a new heading.
fn header_at(lines: &[Line], i: usize, among: bool) -> Option<Header> {
    let (line, next, after) = (&lines[i], lines.get(i + 1), lines.get(i + 2));
    let single = || Header { heads: heads_of(&line.cells), lines: 1, above: None };
    if line.is_head == Some(true) {
        return Some(single());
    }
    if filled(line) < 2 || line.cells.iter().any(|c| is_value(c)) {
        return None;
    }
    // 'Vehicle: Civic' above the headings is no part of them, but 'Betsy' and 'Blue' above those of two tables are their titles.
    let card = |n: &Line| card_on(&line.cells).is_some() && n.cells.iter().filter(|c| head_of(c).means.first() == Some(&Day)).count() < 2;
    if let Some(n) = next
        && !n.is_apart
        && !n.cells.iter().any(|c| is_value(c))
        && !card(n)
        && filled(n) > 1
    {
        let whole = is_header(&n.cells, after, among) && line.cells.iter().enumerate().all(|(i, c)| c.is_empty() || known(n.cell(i)));
        // Below a table, that is its last line: 'Vehicle serviced' above headings that are printed again.
        let group = line.cells.iter().all(|c| c.is_empty() || (len(c) < 30 && (!among || is_car(c) || !head_of(c).means.is_empty())));
        if whole && group {
            return Some(Header { heads: grouped(&line.cells, &n.cells), lines: 2, above: Some(line.cells.clone()) });
        }
        let both: Vec<_> = (0..line.cells.len().max(n.cells.len()))
            .map(|j| [line.cell(j), n.cell(j)].into_iter().filter(|c| !c.is_empty()).collect::<Vec<_>>().join(" "))
            .collect();
        let (own, below, together) = (known_in(&line.cells), known_in(&n.cells), known_in(&both));
        // 'Price per' above 'gallon', and 'Odometer' above '(miles)'.
        if is_header(&both, after, among)
            && together + usize::from(own > 0) > own.max(below)
            && n.cells.iter().enumerate().all(|(i, c)| c.is_empty() || line.cell(i).is_empty() || known(&both[i]))
        {
            return Some(Header { heads: heads_of(&both), lines: 2, above: None });
        }
    }
    is_header(&line.cells, next, among).then(single)
}
/// 'Next due' above 'Date' and 'Miles' goes for both. What else stands above whole headings is a title.
fn grouped(above: &[String], below: &[String]) -> Vec<Head> {
    let mut group = "";
    below
        .iter()
        .enumerate()
        .map(|(i, c)| {
            if !cell(above, i).is_empty() {
                group = cell(above, i)
            }
            let own = head_of(c);
            let both = head_of(&format!("{group} {c}"));
            if both.means.first() == Some(&Due) && (own.means.first() == Some(&Day) || own.means.contains(&Odometer)) { both } else { own }
        })
        .collect()
}
fn known(c: &str) -> bool {
    !c.is_empty() && !c.ends_with(':') && !head_of(c).means.is_empty()
}
/// How many cells are headings that somebody would put above a column.
fn known_in(cells: &[String]) -> usize {
    cells.iter().filter(|c| known(c)).count()
}
fn is_header(cells: &[String], next: Option<&Line>, among: bool) -> bool {
    let all: Vec<_> = cells.iter().filter(|c| !c.is_empty()).collect();
    let known = known_in(cells);
    if all.len() < 2 || known == 0 || cells.iter().any(|c| is_value(c)) || all.iter().any(|c| len(c) > 60) {
        return false;
    }
    let strange: Vec<_> = all.iter().filter(|c| head_of(c).means.is_empty() && len(c) < 30).collect();
    let cars = if all.iter().filter(|c| is_car(c)).take(2).count() > 1 { strange.iter().filter(|c| is_car(c)).count() } else { 0 };
    // 'Winter wheels' next to 'Garage' is one more line, unless a table begins there.
    let jobs = if among { 0 } else { cars + strange.iter().filter(|c| !jobs_in(c).is_empty()).count() };
    // 'Vehicle' next to 'Truck'
    if known + jobs < 2 || all.iter().all(|c| head_of(c).means.first() == Some(&Car)) {
        return false;
    }
    if (known + jobs) * 2 > all.len() {
        return true;
    }
    // Many of the words are strange, but what stands below them is what the others say.
    known > 1
        && next.is_some_and(|n| {
            let above_day = cells.iter().enumerate().any(|(i, c)| head_of(c).means.first() == Some(&Day) && day_of(n.cell(i)).is_some());
            (above_day || (known + jobs) * 2 == all.len()) && n.cells.iter().filter(|c| is_value(c)).count() > 1
        })
}
fn is_same(one: &[Head], other: &[Head]) -> bool {
    let words = |heads: &[Head]| heads.iter().map(|h| h.words.as_str()).collect::<Vec<_>>().join("|");
    words(one).trim_end_matches('|') == words(other).trim_end_matches('|')
}
/// When somebody made the list: 'Updated 3/2/2025'
pub static STAMP: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^\W*(?:(?:last|date) )?(?:updated?|printed|exported|created|generated|prepared|downloaded|revised|as of)\b", "i")
});
/// Lines with a single text right above the headings are what the table is called. 'Bought 5/3/2019 for $9,800' isn't.
fn take_titles(lines: &mut Vec<Line>) -> Vec<String> {
    let mut titles = vec![];
    while let Some(line) = lines.last().filter(|l| filled(l) == 1) {
        let t = title_of(line);
        if !(re!(r"^(?:19|20)\d\d$").test(&t)
            || STAMP.test(&t)
            || (!is_value(&t) && day_in(&t).is_none())
            || is_car(&t)
            || card_on(std::slice::from_ref(&t)).is_some())
        {
            break;
        }
        lines.pop();
        titles.push(t)
    }
    titles.reverse();
    titles
}
#[derive(Default)]
struct Part {
    table: Table,
    from: usize,
    /// The last one goes on to the end of the lines.
    to: Option<usize>,
    /// So many of the first columns belong to it as well.
    shared: usize,
}
/// A second 'Date' begins a table of its own. 'Service' in front of the first one is about both.
fn side_by_side(heads: &[Head], titles: &[String], above: &[String]) -> Vec<Part> {
    let mut begins: Vec<_> = heads
        .iter()
        .enumerate()
        .filter_map(|(i, h)| (h.means.first() == Some(&Day) && heads.iter().filter(|x| x.words == h.words).count() > 1).then_some(i))
        .collect();
    if begins.len() < 2 {
        begins = vec![0]
    }
    let first = begins[0];
    let tells = |some: &[Head]| some.iter().any(|h| matches!(h.means.first(), Some(What | Kind)));
    begins
        .iter()
        .enumerate()
        .map(|(i, &begin)| {
            let to = begins.get(i + 1).copied();
            let end = to.unwrap_or(heads.len());
            let shared = if begins.len() > 1 && tells(&heads[..first]) && !tells(&heads[begin..end]) { first } else { 0 };
            let from = if i == 0 && shared == 0 { 0 } else { begin };
            let mut own = titles.to_vec();
            own.extend(above[from.min(above.len())..to.unwrap_or(above.len()).min(above.len())].iter().filter(|c| !c.is_empty()).cloned());
            own.extend(named_in(&heads[from..end]));
            let heads = heads[..shared].iter().chain(&heads[from..end]).cloned().collect();
            Part { table: Table { titles: own, heads, ..Default::default() }, from, to, shared }
        })
        .collect()
}
/// Some people write the car where 'Date' would stand. Two of them are columns about what each one has cost.
fn named_in(heads: &[Head]) -> Option<String> {
    let mut names = heads.iter().filter(|h| !h.text.is_empty() && is_car(&h.text));
    let name = names.next()?;
    (names.next().is_none() && name.means.is_empty()).then(|| name.text.clone())
}
/// Only its own columns, and only the lines that have something there.
fn cut_out(Part { mut table, from, to, shared }: Part, lines: &[Line]) -> Table {
    let mut lines = if from == 0 && to.is_none() {
        lines.to_vec()
    } else {
        lines
            .iter()
            .filter_map(|l| {
                let n = l.cells.len();
                let own = &l.cells[from.min(n)..to.unwrap_or(n).min(n)];
                own.iter().any(|c| !c.is_empty()).then(|| l.with_cells(l.cells[..shared.min(n)].iter().chain(own).cloned().collect()))
            })
            .collect()
    };
    // Simply Auto doesn't quote its last column, so every comma in it makes another cell.
    if table.heads.last().is_some_and(|h| h.words == "record desc") {
        for l in &mut lines {
            let (start, end) = l.cells.split_at((table.heads.len() - 1).min(l.cells.len()));
            let mut cells = start.to_vec();
            cells.push(end.iter().filter(|c| !c.is_empty()).map(String::as_str).collect::<Vec<_>>().join(", "));
            *l = l.with_cells(cells)
        }
    } else {
        let wide = lines.iter().fold(table.heads.len(), |w, l| w.max(l.cells.len()));
        table.heads.resize(wide, UNNAMED.clone());
        dittoed(&mut lines)
    }
    table.lines = lines;
    table
}
pub static DITTO: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r#"^(?:["“”〃]|''|["“”] ?["“”]|[-–—]+ ?["“”] ?[-–—]+|same(?: as (?:above|last|before))?|ditto|do\.|see above|\^+|↓|as above)$"#, "i")
});
/// 'Same' and '"' stand for what is written above them.
fn dittoed(lines: &mut [Line]) {
    let mut above = vec![];
    for line in lines {
        above.resize_with(above.len().max(line.cells.len()), String::new);
        let mut cells = None;
        for (i, c) in line.cells.iter().enumerate() {
            if DITTO.test(c) {
                cells.get_or_insert_with(|| line.cells.clone())[i] = above[i].clone()
            } else if !c.is_empty() {
                above[i].clone_from(c)
            }
        }
        if let Some(c) = cells {
            *line = line.with_cells(c)
        }
    }
}
bridge! {
    "blocksIn" => |given| say(blocks_in(&given.get::<Vec<Vec<String>>>(0)?)),
    "STAMP" => |given| say(serde_json::json!({"$regex":[r"^\W*(?:(?:last|date) )?(?:updated?|printed|exported|created|generated|prepared|downloaded|revised|as of)\b","i"]})),
    "DITTO" => |given| say(serde_json::json!({"$regex":[r#"^(?:["“”〃]|''|["“”] ?["“”]|[-–—]+ ?["“”] ?[-–—]+|same(?: as (?:above|last|before))?|ditto|do\.|see above|\^+|↓|as above)$"#,"i"]})),
}
