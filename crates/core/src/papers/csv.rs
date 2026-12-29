use crate::js::{num, text};
/// What can stand between two cells. If two of them fit equally well, it's the one that is rarer in a text.
const SEPARATORS: [char; 4] = ['\t', ';', '|', ','];
/// The cells of a CSV file, whatever separates them. An empty line is an empty row, so the rows count as in the file.
pub fn cells_of_csv(text: &str) -> Vec<Vec<String>> {
    let lines = re!(r"^\ufeff").replace(text, "");
    let lines = re!(r"\r\n?", "g").replace(&lines, "\n");
    let lines = re!(r"\n$").replace(&lines, "");
    if text::trim(&lines).is_empty() {
        return vec![];
    }
    // Excel writes and reads a first line that tells.
    if let Some(told) = re!(r#"^"?sep=(.)"?(?:\n|$)"#, "i").exec(&lines)
        && let Some(separator) = told.or(1).chars().next()
        && separator.len_utf16() == 1
    {
        let mut rows = vec![vec![]];
        rows.extend(rows_of(&lines[told.end()..], separator));
        return rows;
    }
    rows_of(&lines, separator_of(&lines))
}
/// A real separator gives a row as many cells as the row above or below it has. A line break if every line is one cell.
fn separator_of(lines: &str) -> char {
    let start = text::slice(lines, 0, Some(40_000));
    let (mut best, mut most) = ('\n', 0.);
    for separator in SEPARATORS {
        // A comma that isn't in the middle of a number, as in '84,207'.
        if separator == ',' && !re!(r",(?!\d{3}(?!\d))|(?<!\d),").test(start) {
            continue;
        }
        let counts: Vec<_> = rows_of(start, separator).iter().take(200).map(Vec::len).filter(|&n| n > 0).collect();
        let mut points = 0.;
        for (row, &count) in counts.iter().enumerate() {
            if counts.len() == 1 || row > 0 && count == counts[row - 1] || counts.get(row + 1) == Some(&count) {
                points += num::ln(count as f64)
            }
        }
        if points > most {
            best = separator;
            most = points
        }
    }
    best
}
fn rows_of(lines: &str, separator: char) -> Vec<Vec<String>> {
    let mut rows = vec![];
    let mut row = vec![];
    let mut at = 0;
    loop {
        let (cell, end) = quoted_at(lines, at, separator).unwrap_or_else(|| plain_at(lines, at, separator));
        row.push(cell);
        if end < lines.len() && lines.as_bytes()[end] != b'\n' {
            at = end + separator.len_utf8();
            continue;
        }
        if row.len() == 1 && row[0].is_empty() {
            row.clear()
        }
        rows.push(row);
        if end >= lines.len() {
            return rows;
        }
        row = vec![];
        at = end + 1;
    }
}
fn plain_at(lines: &str, at: usize, separator: char) -> (String, usize) {
    let end = lines[at..].find([separator, '\n']).map_or(lines.len(), |n| at + n);
    (lines[at..end].into(), end)
}
/// A cell in quotes may have separators, line breaks and doubled quotes in it. None if there is none here.
fn quoted_at(lines: &str, at: usize, separator: char) -> Option<(String, usize)> {
    let rest = lines[at..].trim_start_matches(' ').strip_prefix('"')?;
    let from = lines.len() - rest.len();
    let is_end = |i: usize| i >= lines.len() || lines[i..].starts_with([separator, '\n']);
    let mut next = from;
    while let Some(n) = lines[next..].find('"') {
        let quote = next + n;
        next = quote + 1;
        if lines.as_bytes().get(next) == Some(&b'"') {
            next += 1;
            continue;
        }
        let end = lines.len() - lines[next..].trim_start_matches(' ').len();
        if !is_end(end) {
            continue;
        }
        let cell = &lines[from..quote];
        return if is_end(from) && is_mark(cell, separator) { None } else { Some((cell.replace("\"\"", "\""), end)) };
    }
    None
}
/// People write a single quote for "the same as above". Then the next one begins or ends another cell.
fn is_mark(cell: &str, separator: char) -> bool {
    cell.ends_with(separator) || cell.contains(&format!("{separator}\"")) || (cell.contains(separator) && (cell.ends_with('\n') || cell.contains("\n\"")))
}
bridge! {"cellsOfCsv"=>|g|say(cells_of_csv(&g.get::<String>(0)?)),}

#[test]
fn a_separator_takes_one_unit() {
    assert_eq!(cells_of_csv("sep=🚗\na🚗b"), [vec!["sep=🚗"], vec!["a🚗b"]]);
    assert_eq!(cells_of_csv("sep=é\naéb"), [vec![], vec!["a", "b"]]);
}
