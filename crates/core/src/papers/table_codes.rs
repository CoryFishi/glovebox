//! Car makers print a letter for what is due, and many people keep their own table that way: 'R' below 'Air filter' is a new one, 'I' only a look at it.
use super::table_blocks::{Line, Table};
use std::collections::HashMap;
static LEGEND: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"(?<![\p{L}\d])([A-Z])\s*[=:–—-]+\s*(\p{L}{3,})", "gu"));
/// Puts words in place of the letters. Only those for something new say that the job of their column was done.
pub fn with_codes_read(table: &Table, loose: &[Line]) -> Table {
    let beside = table.titles.iter().chain(loose.iter().flat_map(|l| &l.cells)).map(String::as_str).collect::<Vec<_>>().join("  ");
    let mut codes = HashMap::from([
        ("R", "replaced".to_owned()),
        ("I", "inspected".to_owned()),
        ("C", "cleaned".to_owned()),
        ("A", "adjusted".to_owned()),
        ("L", "lubricated".to_owned()),
        ("T", "tightened".to_owned()),
    ]);
    codes.extend(LEGEND.all(&beside).map(|m| (m.or(1), m.or(2).to_lowercase())));
    let columns: Vec<_> = table
        .heads
        .iter()
        .enumerate()
        .filter_map(|(i, h)| {
            if !h.means.is_empty() || h.words.is_empty() {
                return None;
            }
            let mut cells = table.lines.iter().map(|l| l.cell(i)).filter(|c| !c.is_empty()).peekable();
            (cells.peek().is_some() && cells.all(|c| codes.contains_key(c))).then_some(i)
        })
        .collect();
    let has = |code: &str| table.lines.iter().any(|l| columns.iter().any(|&i| l.cell(i) == code));
    let mut out = table.clone();
    if !has("R") || !has("I") {
        return out;
    }
    for line in &mut out.lines {
        *line = line.with(|l| {
            for &i in &columns {
                if let Some(cell) = l.cells.get_mut(i)
                    && let Some(code) = codes.get(cell.as_str())
                {
                    *cell = if re!("^(?:replac|chang|new|renew)").test(code) { "x".into() } else { code.clone() }
                }
            }
        });
    }
    out
}
bridge! {
    "withCodesRead" => |given| say(with_codes_read(&given.get(0)?, &given.get::<Vec<Line>>(1)?)),
}
