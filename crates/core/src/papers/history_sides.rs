use super::{
    history_flat::Moved,
    paper::{About, RowOnPaper},
    table_groups::group_by,
    visit_day::{Day, days_in},
    visit_lines::{Line, x_of},
};
use crate::sort::InOrder;

/// The boxes of a service booklet stand side by side. This gives the left half of each page, and then its right half as a page of its own. `null` if the days don't stand in two columns next to each other.
pub fn sides_of(lines: &[Line], about: &About) -> Option<Moved> {
    let days = days_in(lines, about);
    let mut sides = Moved::default();
    for (page, own) in group_by(lines, |line, _| line.page.to_bits()) {
        let page = f64::from_bits(page);
        let border = border_of(&own, days.iter().filter(|day| day.line.page == page))?;
        for half in [0., 0.5] {
            for line in &own {
                let cells: Vec<_> = line.cells.iter().filter(|c| (half == 0.) == ((c.left + c.right) / 2. < border)).map(|c| c.text.as_str()).collect();
                let pieces: Vec<_> = line.pieces.iter().filter(|p| (half == 0.) == (p.x + p.width / 2. < border)).cloned().collect();
                if cells.is_empty() || pieces.is_empty() {
                    continue;
                }
                sides.rows.push(RowOnPaper { page: page + half, text: cells.join("\t"), pieces }.into());
                sides.from.push(line.at);
            }
        }
    }
    (!sides.rows.is_empty()).then_some(sides)
}

/// Where the right half begins.
fn border_of<'a>(lines: &[&Line], days: impl Iterator<Item = &'a Day>) -> Option<f64> {
    // The cell with the day also has its label: 'Date: 9/20/2019'
    let mut all = vec![];
    for day in days {
        let begin = day.line.cells.iter().find(|cell| cell.from <= day.from && cell.to > day.from)?.left;
        all.push((begin, x_of(&day.line, day.to)))
    }
    all.order_by(|a, b| a.0.total_cmp(&b.0));
    let (mut widest, mut gap) = (0, 0.);
    for i in 1..all.len() {
        let distance = all[i].0 - all[i - 1].0;
        if distance > gap {
            widest = i;
            gap = distance
        }
    }
    let (left, right) = all.split_at(widest);
    // On a crooked photo, two boxes next to each other can look as if one were a line higher. As many days are in both columns anyway.
    if left.len() < 2 || right.len() < 2 || left.len().abs_diff(right.len()) > 1 {
        return None;
    }
    let border = right[0].0 - 0.01;
    let across = lines.iter().filter(|l| l.cells.iter().any(|c| c.left < border - 0.02 && c.right > border + 0.02)).count();
    (left.iter().all(|&(_, end)| end < border) && across * 4 < lines.len()).then_some(border)
}

bridge! {
    "sidesOf" => |given| say(sides_of(&given.get::<Vec<Line>>(0)?, &given.get(1)?)),
}
