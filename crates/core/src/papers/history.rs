use super::{
    history_blocks::sections_of,
    history_flat::flat,
    history_grid::grid_of,
    history_report::report_in,
    history_sides::sides_of,
    paper::{About, Listing, Row},
    table::table_in,
    table_heads::{Field, head_of},
    visit_lines::{Line, lines_of},
};
use crate::records::Entry;
use crate::sort::InOrder;
use indexmap::IndexSet;

/// The entries of a printed service history. `null` if the paper is about a single visit, or about something else. A photo that nobody could read has no entries, only lines in `left`.
pub fn history_in(rows: &[Row], about: &About) -> Option<Listing> {
    let whole = flat(rows);
    let lines = lines_of(&whole.rows);
    if let Some(listing) = listing_of(&lines, about) {
        return Some(with_lines(listing, &whole.from));
    }
    let sides = sides_of(&lines, about)?;
    let other = listing_of(&lines_of(&sides.rows), about)?;
    let from: Vec<_> = sides.from.iter().map(|&i| whole.from[i]).collect();
    Some(with_lines(other, &from))
}

/// `from` tells for each line which one it was on the paper.
fn with_lines(mut listing: Listing, from: &[usize]) -> Listing {
    for entry in &mut listing.entries {
        entry.line = entry.line.and_then(|n| from.get(n as usize)).map(|&i| i as f64);
    }
    listing.left = listing.left.iter().filter_map(|&n| from.get(n as usize).map(|&i| i as f64)).collect();
    listing.left.order_by(f64::total_cmp);
    listing.left.dedup();
    listing
}

fn listing_of(lines: &[Line], about: &About) -> Option<Listing> {
    if let Some(report) = report_in(lines, about) {
        return Some(report);
    }
    let sections = sections_of(lines, about)?;
    let grid = grid_of(&sections, lines, about);
    let mut listing = table_in(&grid.cells, about).unwrap_or_default();
    if listing.entries.is_empty() && grid.left.is_empty() {
        return None;
    }
    for entry in &mut listing.entries {
        let source = grid.from.get(entry.line? as usize)?;
        let mut all: IndexSet<_> = entry.unsure.take().unwrap_or_default().into_iter().collect();
        for head in &source.unsure {
            if let Some(field) = field_of(head_of(head).means.first().copied(), &entry.filled) {
                all.insert(field.to_owned());
            }
        }
        if entry.car.is_none() {
            entry.car = source.car.clone().filter(|s| !s.is_empty())
        }
        entry.line = Some(source.at as f64);
        entry.unsure = (!all.is_empty()).then(|| all.into_iter().collect());
    }
    listing.left = listing.left.iter().filter_map(|&i| grid.from.get(i as usize).map(|r| r.at as f64)).chain(grid.left.iter().map(|&i| i as f64)).collect();
    listing.left.order_by(f64::total_cmp);
    listing.left.dedup();
    Some(listing)
}

/// What a column becomes in the log.
fn field_of(field: Option<Field>, entry: &Entry) -> Option<&'static str> {
    use Field::*;
    let can_fill = matches!(entry, Entry::Work(_) | Entry::Fuel(_));
    match field? {
        Day if entry.on().is_some() => Some("on"),
        // The owner can fill in what nobody could read.
        Odometer if entry.odometer().is_some() || can_fill => Some("odometer"),
        Cost if entry.cost().is_some() || can_fill => Some("cost"),
        Volume if matches!(entry, Entry::Fuel(_)) => Some("liters"),
        Shop if matches!(entry,Entry::Work(w) if w.shop.is_some()) => Some("shop"),
        What | Notes if matches!(entry, Entry::Work(_)) => Some("jobs"),
        _ => None,
    }
}

bridge! {
    "historyIn" => |given| say(history_in(&given.get::<Vec<Row>>(0)?, &given.get(1)?)),
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{format::Units, js::text::len, papers::paper::RowOnPaper, records::PieceOnPaper};
    fn read(cells: &[&[&str]], swap: Option<(usize, usize)>) -> Listing {
        let mut rows: Vec<Row> = cells
            .iter()
            .enumerate()
            .map(|(i, line)| {
                let pieces = line
                    .iter()
                    .enumerate()
                    .map(|(j, &text)| {
                        PieceOnPaper {
                            text: text.into(),
                            x: 0.02 + j as f64 * 0.23,
                            y: i as f64 * 0.04 + 0.06,
                            width: 0.008 * len(text) as f64,
                            height: 0.015,
                            ..Default::default()
                        }
                        .into()
                    })
                    .collect();
                RowOnPaper { page: 0., text: line.join("\t"), pieces }.into()
            })
            .collect();
        if let Some((a, b)) = swap {
            rows.swap(a, b)
        }
        let about = About { today: "2026-10-11".into(), currency: "USD".into(), units: Units::Us, ..Default::default() };
        history_in(&rows, &about).expect("a list of visits")
    }
    #[test]
    fn entries_keep_the_original_line_after_straightening() {
        let list = read(
            &[
                &["Service History"],
                &["Date", "Mileage", "Service", "Cost"],
                &["03/10/2023", "51,023", "Oil changed", "35.00"],
                &["04/12/2024", "61,073", "Tires rotated", "41.00"],
                &["07/24/2024", "64,100", "Battery replaced", "159.10"],
                &["08/21/2025", "71,001", "Oil changed", "43.51"],
            ],
            Some((2, 4)),
        );
        assert!(list.left.is_empty());
        assert_eq!(list.entries.iter().filter_map(|e| e.line).collect::<Vec<_>>(), [4., 3., 2., 5.]);
        assert_eq!(list.entries[2].filled.on(), Some("2024-07-24"));
        assert_eq!(list.entries[2].filled.cost().map(|c| c.amount), Some(159.1));
    }

    #[test]
    fn a_completed_recall_leaves_no_second_job_to_do() {
        let list = read(
            &[
                &["CARFAX Vehicle History Report"],
                &["Date", "Mileage", "Source", "Comments"],
                &["03/10/2023", "51,023", "Pine Auto", "Vehicle serviced"],
                &["04/12/2024", "61,073", "Pine Auto", "Recall #X12 Replace pump"],
                &["04/13/2024", "61,085", "Pine Auto", "Recall #X12 pump replaced"],
            ],
            None,
        );
        assert_eq!(list.from.as_deref(), Some("CARFAX"));
        assert!(list.left.is_empty());
        assert_eq!(list.entries.len(), 3);
        assert!(matches!(&list.entries[0].filled,Entry::Work(w) if w.shop.as_deref()==Some("Pine Auto")));
        assert!(matches!(&list.entries[1].filled,Entry::Mileage(m) if m.odometer==98287.5));
        assert!(matches!(&list.entries[2].filled,Entry::Work(w) if w.jobs==["recall"]));
    }
}
