//! Where the columns of a report stand. That can change from page to page.
use super::{
    history_heads::{Column, borders, headings_at, headings_in, is_words},
    history_told::OF_REPORT,
    history_words::BELOW_NAME,
    table_days::{Day, day_of},
    table_groups::group_by,
    table_heads::Field,
    visit_lines::{Cell, Line},
};
use crate::js::text::len;
use crate::sort::InOrder;
use serde::{Deserialize, Serialize};
use std::ops::Deref;

/// Which column has what. The last one tells what happened.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Layout {
    pub columns: Vec<Column>,
    pub day: usize,
    pub stand: usize,
    pub source: usize,
}

/// A part of a page whose columns stay the same.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Part {
    #[serde(flatten)]
    pub layout: Layout,
    pub from: Option<usize>,
    pub to: Option<usize>,
    /// Whether the headings stand right above it, and not on the page before.
    pub is_headed: bool,
    pub borders: Vec<f64>,
    pub lines: Vec<Line>,
    pub page: f64,
}
impl Deref for Part {
    type Target = Layout;
    fn deref(&self) -> &Layout {
        &self.layout
    }
}
impl Part {
    fn continued(&self, page: f64, lines: Vec<Line>) -> Self {
        Self { layout: self.layout.clone(), from: self.from, to: self.to, page, lines, ..Self::default() }
    }
}

/// What stands above the first headings only repeats what follows, unless it is on their page and has days. A page without headings, such as a photo of a single one, is read by where its texts stand.
pub fn parts_of(lines: &[Line]) -> Vec<Part> {
    let mut parts: Vec<(usize, Part)> = vec![];
    let bare: Vec<_> = lines.iter().map(without_colons).collect();
    let mut above = vec![];
    let mut below = 0;
    for (index, line) in lines.iter().enumerate() {
        if index < below {
            continue;
        }
        if let Some((layout, from, to)) = layout_at(&bare, index) {
            if from < index {
                parts.last_mut().map_or(&mut above, |(_, last)| &mut last.lines).pop();
            }
            below = to + 1;
            parts.push((index, Part { layout, from: Some(from), to: Some(to), is_headed: true, page: line.page, ..Part::default() }));
        } else if let Some((key, last)) = parts.last_mut() {
            if last.page == line.page {
                last.lines.push(line.clone())
            } else {
                let next = (*key, last.continued(line.page, vec![line.clone()]));
                parts.push(next);
            }
        } else {
            above.push(line.clone())
        }
    }
    let mut first_parts = vec![];
    for (key, its) in group_by(above, |line, _| line.page.to_bits()) {
        let page = f64::from_bits(key);
        if let Some((id, next)) = parts.iter().find(|(_, part)| part.page == page) {
            if its.iter().any(|l| l.cells.first().is_some_and(|c| WITH_DAY.test(&c.text))) {
                first_parts.push((*id, next.continued(page, its)))
            }
        } else if let Some(layout) = layout_below(&its) {
            first_parts.push((lines.len() + first_parts.len(), Part { layout, page, lines: its, ..Part::default() }));
        }
    }
    let groups = group_by(first_parts.into_iter().chain(parts), |(key, _), _| *key);
    let mut result = vec![];
    for alike in groups.into_values() {
        let columns = &alike[0].1.columns;
        let day = alike[0].1.day;
        let edges: Vec<_> = alike.iter().map(|(_, part)| edge_of(part)).collect();
        let first = edges.iter().flatten().copied().next();
        // On a photo, the columns of the next page stand somewhere else.
        let off: Vec<_> = edges.into_iter().map(|edge| edge.zip(first).map_or(0., |(e, f)| e - f)).collect();
        let pieces: Vec<_> = alike
            .iter()
            .zip(&off)
            .flat_map(|((_, part), &by)| part.lines.iter().flat_map(|l| &l.pieces).map(move |p| if by == 0. { p.clone() } else { p.with(|p| p.x -= by) }))
            .collect();
        let mut borders = borders(columns, pieces.iter());
        // Whatever stands to the left of the days is about the owner.
        if let Some(first) = first
            && day > 0
        {
            borders[day - 1] = borders[day - 1].max(first - 0.005)
        }
        for ((_, mut part), by) in alike.into_iter().zip(off) {
            for c in &mut part.layout.columns {
                c.left += by;
                c.right += by
            }
            part.borders = borders.iter().map(|b| b + by).collect();
            result.push(part)
        }
    }
    result
}

fn without_colons(line: &Line) -> Line {
    let bare = |s: &mut String| {
        if s.contains(':') {
            *s = re!(r" ?:(?=\t|$)", "g").replace(s, "").into_owned()
        }
    };
    line.with(|l| {
        bare(&mut l.text);
        for cell in &mut l.cells {
            *cell = cell.with(|c| bare(&mut c.text))
        }
        for piece in &mut l.pieces {
            *piece = piece.with(|p| bare(&mut p.text))
        }
    })
}

/// `from` and `to` are the lines that the headings take.
fn layout_at(lines: &[Line], index: usize) -> Option<(Layout, usize, usize)> {
    let columns = headings_in(lines.get(index)?)?;
    if let Some(alone) = layout_of(columns) {
        return Some((alone, index, index));
    }
    let all = headings_at(lines, index)?;
    Some((layout_of(all.columns)?, all.from, all.to))
}
fn layout_of(mut columns: Vec<Column>) -> Option<Layout> {
    let day = columns.iter().position(|c| c.field == Some(Field::Day))?;
    let stand = columns.iter().position(|c| c.field == Some(Field::Odometer))?;
    let source = columns.iter().position(|c| re!(r"\bsource\b", "i").test(&c.text))?;
    let is_priced = columns.iter().any(|c| matches!(c.field, Some(Field::Cost | Field::Price | Field::Volume)));
    if source + 1 == columns.len() || is_priced {
        return None;
    }
    // Something behind the last heading was only misread.
    if let Some(told) = columns.iter().rposition(|c| matches!(c.field, Some(Field::Notes | Field::What)))
        && told > source
    {
        columns.truncate(told + 1)
    }
    Some(Layout { columns, day, stand, source })
}

/// The columns of a page without headings. Each event begins with its day, and beside that stand the mileage, who told of it, and what happened.
fn layout_below(lines: &[Line]) -> Option<Layout> {
    let rows: Vec<_> = lines
        .iter()
        .filter_map(|line| {
            let (first, others) = line.cells.split_first()?;
            let on = WITH_DAY.exec(&first.text)?;
            // The mileage and the name of the shop can be so close to the day that they look like one.
            let day = first.with(|c| c.right = c.left + (c.right - c.left) * len(on.all()) as f64 / len(&c.text) as f64);
            Some((day, others))
        })
        .collect();
    let last: Vec<_> = rows.iter().filter_map(|(_, others)| others.iter().rfind(|c| is_words(&c.text))).collect();
    if last.is_empty() || last.len() * 2 < rows.len() || (last.len() < 2 && !OF_REPORT.test(&last[0].text)) {
        return None;
    }
    let day = span_of(rows.iter().map(|r| &r.0))?;
    let told = span_of(last.iter().copied())?;
    if last.iter().filter(|c| (c.left - told.0).abs() < 0.03).count() * 2 <= last.len() {
        return None;
    }
    let name_in = |c: &Cell, to: f64| c.left > day.1 && c.left < to && re!(r"^[a-z]", "i").test(&c.text) && !BELOW_NAME.test(&c.text);
    let names = lines.iter().flat_map(|line| &line.cells).filter(|c| name_in(c, told.0 - 0.08)).collect();
    let own = in_columns(names).into_iter().fold(Vec::new(), |most, one| if one.len() > most.len() { one } else { most });
    if own.len() < 2 {
        return None;
    }
    let source = span_of(own)?;
    let places: Vec<_> = rows.iter().filter_map(|(_, others)| others.iter().find(|c| name_in(c, source.0 - 0.05))).collect();
    let place = if places.len() * 2 > rows.len() { span_of(places) } else { None };
    let stands = rows.iter().flat_map(|(_, others)| others.iter()).filter(|c| c.left < source.0 && IS_STAND.test(&c.text));
    let stand = span_of(stands).unwrap_or((place.unwrap_or(day).1 + 0.01, source.0 - 0.01));
    let column = |text: &str, field, (left, right)| Column { text: text.into(), field, left, right };
    let mut columns = vec![column("Date", Some(Field::Day), day)];
    if let Some(place) = place {
        columns.push(column("Location", None, place))
    }
    columns.push(column("Mileage", Some(Field::Odometer), stand));
    columns.push(column("Source", Some(Field::Shop), source));
    columns.push(column("Comments", Some(Field::Notes), told));
    Some(Layout { day: 0, stand: columns.len() - 3, source: columns.len() - 2, columns })
}
pub static WITH_DAY: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*\d{1,2}\D\d{1,2}\D(?:19|20)\d\d\b", ""));
static IS_STAND: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*\d[\d,.]*(?: ?(?:miles|mi|km))?\W*$", "i"));
fn middle(mut values: Vec<f64>) -> Option<f64> {
    values.order_by(f64::total_cmp);
    values.get(values.len() / 2).copied()
}
fn span_of<'a>(cells: impl IntoIterator<Item = &'a Cell>) -> Option<(f64, f64)> {
    let (left, right) = cells.into_iter().map(|c| (c.left, c.right)).unzip();
    Some((middle(left)?, middle(right)?))
}

/// What begins at the same place, from left to right.
fn in_columns(mut cells: Vec<&Cell>) -> Vec<Vec<&Cell>> {
    cells.order_by(|a, b| a.left.total_cmp(&b.left));
    let mut columns: Vec<Vec<&Cell>> = vec![];
    for cell in cells {
        if let Some(last) = columns.last_mut()
            && last.last().is_some_and(|c| cell.left - c.left < 0.01)
        {
            last.push(cell)
        } else {
            columns.push(vec![cell])
        }
    }
    columns
}

/// Where the days of a part begin.
fn edge_of(part: &Part) -> Option<f64> {
    middle(part.lines.iter().filter_map(|l| day_cell_of(l, part).map(|c| c.left)).collect())
}

/// The days of the owners have two digits for the year.
pub fn day_cell_of(line: &Line, layout: &Layout) -> Option<Cell> {
    let left = layout.columns.get(layout.day)?.left;
    line.cells.iter().find(|c| is_whole(day_of(&c.text)) && re!(r"\d{4}").test(&c.text) && (c.left - left).abs() < 0.15).cloned()
}
pub fn is_whole(day: Option<Day>) -> bool {
    day.is_some_and(|d| d.year.is_some() && (d.pair.is_some() || d.date.is_some()))
}

bridge! {
    "partsOf" => |given| say(parts_of(&given.get::<Vec<Line>>(0)?)),
    "dayCellOf" => |given| or_undefined(day_cell_of(&given.get(0)?, &given.get(1)?)),
    "isWhole" => |given| say(is_whole(given.get(0)?)),

    "WITH_DAY" => |given| say(serde_json::json!({"$regex":[r"^\W*\d{1,2}\D\d{1,2}\D(?:19|20)\d\d\b",""]})),
}
