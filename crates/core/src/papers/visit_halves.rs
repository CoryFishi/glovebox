//! Some programs of garages print two tables side by side, the parts on the left and the work on the right,
//! each with prices of its own. Quick lubes have a checklist beside the bill.
use super::{
    paper::{Row, RowOnPaper},
    visit_lines::{Cell, Line, lines_of, says, says_only},
};
use crate::js::{
    Re,
    text::{len, slice},
};
use std::sync::LazyLock;
/// Some programs of garages print two tables side by side, the parts on the left and the work on the right, each with prices of its own. Quick lubes have a checklist beside the bill.

static PARTS: LazyLock<Re> = LazyLock::new(|| says(&["part description", "parts description", "description of parts", "part number", "part no", "parts"]));
static WORK: LazyLock<Re> = LazyLock::new(|| {
    says(&["labor description", "labour description", "description of labor", "labor performed", "work performed", "description of work", "services performed"])
});
static CHECKS: LazyLock<Re> = LazyLock::new(|| says(&["checklist", "check list"]));
static BILL: LazyLock<Re> = LazyLock::new(|| says_only(&["description", "item", "items", "service", "services"]));
static PRICE: LazyLock<Re> = LazyLock::new(|| says(&["ext", "extended", "extension", "amount", "total", "price", "sale", "list", "charge", "cost", "net"]));
/// Below the tables, the lines go right across again.
static END: LazyLock<Re> = LazyLock::new(|| says(&["estimate", "subtotal", "sub total", "total", "tax", "supplies"]));
static EARLIER: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "service history",
        "vehicle history",
        "maintenance history",
        "repair history",
        "visit history",
        "previous services",
        "past services",
        "prior services",
        "previous visits",
        "past visits",
        "prior visits",
    ])
});
static DAY: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W?\d{1,2}[/-]\d{1,2}[/-](?:\d{4}|\d\d)(?!\d)", ""));

fn day_in(line: &Line) -> Option<&Cell> {
    line.cells.iter().find(|c| DAY.test(slice(&line.digits, c.from as isize, Some(c.to as isize))))
}
/// Quick lubes print the last visits of the car on the bill of the new one. Their days and miles say nothing about this one.
pub fn without_earlier(rows: &[Row]) -> Vec<Row> {
    let lines = lines_of(rows);
    let Some(title) =
        lines.iter().find(|l| l.cells.iter().any(|c| c.text.split(' ').count() < 5 && EARLIER.test(slice(&l.shape, c.from as isize, Some(c.to as isize)))))
    else {
        return rows.to_vec();
    };
    let Some((first, left)) = lines.iter().skip(title.at + 1).take(3).filter(|l| l.page == title.page).find_map(|l| day_in(l).map(|c| (l, c.left))) else {
        return rows.to_vec();
    };
    let end = lines[first.at..].iter().find(|l| l.page != first.page || (day_in(l).map_or(-1., |c| c.left) - left).abs() > 0.03).map_or(lines.len(), |l| l.at);
    // A list of visits is all that some papers are.
    let bill = lines.iter().any(|l| (l.at < title.at || l.at >= end) && re!(r"\d[/-]\d{1,2}[/-]\d").test(&l.digits));
    if !bill || end - first.at <= 1 {
        return rows.to_vec();
    }
    rows.iter().enumerate().filter_map(|(at, r)| if at > title.at && at < end { halves_of(r, left - 0.02).0 } else { Some(r.clone()) }).collect()
}
/// The same rows, but where two tables stand side by side, first all of the left one and then all of the right one.
pub fn apart(rows: &[Row]) -> Vec<Row> {
    let lines = lines_of(rows);
    let Some((head, mut edge)) = lines.iter().find_map(|l| edge_of(l, lines.get(l.at + 1)).map(|e| (l, e))) else { return rows.to_vec() };
    let beside = CHECKS.test(&head.shape);
    let mut end = head.at;
    let (mut left, mut right) = (vec![], vec![]);
    for line in &lines[head.at..] {
        if line.page != head.page
            || line.pieces.iter().any(|p| p.x < edge - 0.02 && p.x + p.width > edge + 0.01)
            || end != head.at && !beside && END.test(&line.shape)
        {
            break;
        }
        // On a photo, a column doesn't stand upright.
        if let Some(p) = line.pieces.iter().find(|p| (p.x - edge).abs() < 0.02) {
            edge = p.x
        }
        let (a, b) = halves_of(&rows[end], edge - 0.01);
        left.extend(a);
        right.extend(b);
        end += 1
    }
    if left.len() <= 1 || right.len() <= 1 {
        return rows.to_vec();
    }
    let mut out = rows[..head.at].to_vec();
    out.extend(left);
    out.extend(right);
    out.extend_from_slice(&rows[end..]);
    out
}
/// Where the second table begins, if this is the line above two of them.
fn edge_of(line: &Line, next: Option<&Line>) -> Option<f64> {
    let cells = &line.cells;
    let test = |c: &Cell, r: &Re| r.test(slice(&line.shape, c.from as isize, Some(c.to as isize)));
    let is = |r: &Re| cells.iter().position(|c| test(c, r));
    let price = |from: usize, to: usize| cells[from..to].iter().any(|c| test(c, &PRICE));
    if let (Some(checks), Some(bill)) = (is(&CHECKS), is(&BILL))
        && bill > checks
        && price(bill + 1, cells.len())
    {
        let own = &cells[bill];
        // A heading in the middle of its column begins further right than what stands below it.
        return Some(own.left.min(next.and_then(|l| l.cells.iter().find(|c| c.left < own.right && c.right > own.left)).map_or(1., |c| c.left)));
    }
    let (a, b) = (is(&PARTS)?, is(&WORK)?);
    let (one, other) = (a.min(b), a.max(b));
    (one != other && price(one + 1, other) && price(other + 1, cells.len())).then_some(cells[other].left)
}
fn halves_of(row: &Row, edge: f64) -> (Option<Row>, Option<Row>) {
    let count = row.pieces.iter().filter(|p| p.x < edge).count();
    let end = row.pieces[..count].iter().map(|p| len(&p.text) + 1).sum::<usize>() as isize;
    (
        (count > 0).then(|| RowOnPaper { page: row.page, text: slice(&row.text, 0, Some(end - 1)).into(), pieces: row.pieces[..count].to_vec() }.into()),
        (count < row.pieces.len())
            .then(|| RowOnPaper { page: row.page, text: slice(&row.text, end, None).into(), pieces: row.pieces[count..].to_vec() }.into()),
    )
}
bridge! {
"withoutEarlier"=>|g|say(without_earlier(&g.get::<Vec<Row>>(0)?)),
"apart"=>|g|say(apart(&g.get::<Vec<Row>>(0)?)),
}
