use super::{paper::Row, rows::rows_of, table_groups::group_by};
use crate::sort::InOrder;
use crate::{js::num::round, records::Piece};
use serde::{Deserialize, Serialize};

/// Rows that were put together anew, and for each of them the one it began in before.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Moved {
    pub rows: Vec<Row>,
    pub from: Vec<usize>,
}

/// Puts the pieces of a photo where they would be if the paper had lain flat and straight, so that whatever is in a column stands right below its heading.
pub fn flat(rows: &[Row]) -> Moved {
    let pages = group_by(rows.iter().map(without_merged).enumerate(), |(_, row), _| row.page.to_bits());
    let mut all = Moved::default();
    for page in pages.into_values() {
        let (from, own): (Vec<_>, Vec<_>) = page.into_iter().unzip();
        if let Some(filed) = straight(&own) {
            all.rows.extend(filed.rows);
            all.from.extend(filed.from.into_iter().map(|i| from[i]));
        } else {
            all.rows.extend(upright(&level(&own)));
            all.from.extend(from);
        }
    }
    all
}
/// Columns can be so narrow that a day and the mileage beside it are read as one text: '03/14/2024 94,207'
static MERGED: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}) (\d{1,3}(?:,\d{3})?|\d{4,6})$", ""));
fn without_merged(row: &Row) -> Row {
    row.with(|r| {
        let mut pieces = Vec::with_capacity(r.pieces.len());
        for piece in &r.pieces {
            let Some(m) = MERGED.exec(&piece.text) else {
                pieces.push(piece.clone());
                continue;
            };
            let (all, day, number) = (m.all(), m.or(1), m.or(2));
            r.text = r.text.replacen(all, &format!("{day}\t{number}"), 1);
            let letter = piece.width / all.len() as f64;
            let part = |words: &str, x: f64| {
                piece.with(|p| {
                    p.text = words.into();
                    p.x = x;
                    p.width = letter * words.len() as f64;
                    p.sure = p.sure.map(|sure| crate::js::num::pow(sure, words.len() as f64 / all.len() as f64));
                })
            };
            pieces.push(part(day, piece.x));
            pieces.push(part(number, piece.x + letter * (day.len() + 1) as f64));
        }
        r.pieces = pieces;
    })
}

// Files

fn middle_of(piece: &Piece) -> f64 {
    piece.y + piece.height / 2.
}

/// In a file, everything in a line stands equally high, so that a year between two visits can't slip into one of them. `null` for a photo, and for a scan with its words behind it, which can be as crooked.
fn straight(rows: &[Row]) -> Option<Moved> {
    let mut pieces: Vec<_> = rows.iter().enumerate().flat_map(|(at, row)| row.pieces.iter().map(move |p| (p, at))).collect();
    if pieces.iter().any(|(p, _)| p.sure.is_some()) {
        return None;
    }
    pieces.order_by(|a, b| middle_of(a.0).total_cmp(&middle_of(b.0)));
    let mut lines: Vec<Vec<(&Piece, usize)>> = vec![];
    for one in pieces {
        if let Some(line) = lines.last_mut() {
            let first = line[0].0;
            if middle_of(one.0) - middle_of(first) < 0.4 * one.0.height.min(first.height) {
                line.push(one);
                continue;
            }
        }
        lines.push(vec![one])
    }
    let crooked = lines.iter().filter(|line| middle_of(line[line.len() - 1].0) - middle_of(line[0].0) > 0.15 * line[0].0.height).count();
    if crooked * 5 > lines.len() {
        return None;
    }
    let mut moved = Moved::default();
    for line in lines {
        let at = line.iter().map(|one| one.1).min()?;
        let is_whole = line.len() == rows[at].pieces.len() && line.iter().all(|one| one.1 == at);
        if is_whole {
            moved.rows.push(rows[at].clone());
            moved.from.push(at)
        } else {
            let pieces: Vec<_> = line.into_iter().map(|(p, _)| p.clone()).collect();
            for row in rows_of(&pieces) {
                moved.rows.push(row);
                moved.from.push(at)
            }
        }
    }
    Some(moved)
}

// Lines

/// So much of the page a line has to reach across to show how steep it is.
const WIDE: f64 = 0.25;

fn level(rows: &[Row]) -> Vec<Row> {
    let middles: Vec<Vec<_>> = rows.iter().map(|row| row.pieces.iter().map(|p| (p.x + p.width / 2., middle_of(p))).collect()).collect();
    let steep: Vec<_> = middles.iter().map(|points| slope_of(points)).collect();
    rows.iter()
        .enumerate()
        .map(|(index, row)| {
            let mut near: Vec<_> = [0, 1, -1, 2, -2, 3, -3, 4, -4].into_iter().filter_map(|off| *steep.get(index.checked_add_signed(off)?)?).take(3).collect();
            near.order_by(f64::total_cmp);
            let slope = near.get(near.len() / 2).copied().unwrap_or(0.);
            let points = &middles[index];
            let middle = points.iter().fold(0., |sum, &(x, y)| sum + y - slope * (x - 0.5)) / points.len() as f64;
            row.with(|r| {
                for p in &mut r.pieces {
                    *p = p.with(|p| p.y = middle - p.height / 2.)
                }
            })
        })
        .collect()
}
fn slope_of(points: &[(f64, f64)]) -> Option<f64> {
    if points.last()?.0 - points.first()?.0 < WIDE {
        return None;
    }
    let x = points.iter().map(|point| point.0).sum::<f64>() / points.len() as f64;
    let y = points.iter().map(|point| point.1).sum::<f64>() / points.len() as f64;
    Some(points.iter().map(|p| (p.0 - x) * (p.1 - y)).sum::<f64>() / points.iter().map(|p| (p.0 - x).powi(2)).sum::<f64>())
}

// Columns

/// How far a column moves to the right from the top of the page to its bottom: `lean` in the middle, and `fan` more for each page width to the right.
#[derive(Clone, Copy, Default)]
struct Tilt {
    lean: f64,
    fan: f64,
}

/// So much of the page is one step to the side. The edges of a column hardly ever differ by more.
const STEP: f64 = 0.008;
fn upright(rows: &[Row]) -> Vec<Row> {
    let tilt = tilt_of(rows.iter().flat_map(|row| &row.pieces));
    rows.iter()
        .map(|row| {
            row.with(|r| {
                for p in &mut r.pieces {
                    *p = moved(p, tilt)
                }
            })
        })
        .collect()
}
fn moved(piece: &Piece, tilt: Tilt) -> Piece {
    let [left, right] = [piece.x, piece.x + piece.width].map(|x| place_of(x, middle_of(piece), tilt));
    piece.with(|p| {
        p.x = left;
        p.width = right - left
    })
}
fn place_of(x: f64, y: f64, tilt: Tilt) -> f64 {
    x - (tilt.lean + tilt.fan * (x - 0.5)) * (y - 0.5)
}
struct Edge {
    left: f64,
    right: f64,
    y: f64,
}
fn tilt_of<'a>(pieces: impl Iterator<Item = &'a Piece>) -> Tilt {
    let edges: Vec<_> = pieces.map(|p| Edge { left: p.x, right: p.x + p.width, y: middle_of(p) }).collect();
    // What nearly stands upright already is no photo.
    let zero = Tilt::default();
    let mut best = (1.03 * aligned(&edges, zero), zero);
    let search = |best: &mut (f64, Tilt), center: Tilt, reach: f64, step: f64| {
        let mut a = center.lean - reach;
        while a <= center.lean + reach + 1e-9 {
            let mut b = center.fan - 1.5 * reach;
            while b <= center.fan + 1.5 * reach + 1e-9 {
                let tilt = Tilt { lean: a, fan: b };
                let value = aligned(&edges, tilt) * (1. - 0.1 * (a.abs() + b.abs()));
                if value > best.0 {
                    *best = (value, tilt)
                }
                b += 3. * step;
            }
            a += step;
        }
    };
    search(&mut best, zero, 0.32, 0.016);
    let center = best.1;
    if center.lean != 0. || center.fan != 0. {
        search(&mut best, center, 0.016, 0.004)
    }
    best.1
}
/// How many edges are right above each other.
fn aligned(edges: &[Edge], tilt: Tilt) -> f64 {
    const SIZE: usize = (2. / STEP).ceil() as usize;
    let mut lefts = [0u16; SIZE];
    let mut rights = [0u16; SIZE];
    for edge in edges {
        for (x, counts) in [(edge.left, &mut lefts), (edge.right, &mut rights)] {
            let at = round((place_of(x, edge.y, tilt) + 0.5) / STEP);
            if (0.0..SIZE as f64).contains(&at) {
                let n = &mut counts[at as usize];
                *n = n.wrapping_add(1)
            }
        }
    }
    let mut sum = 0.;
    for at in 1..SIZE {
        sum += (lefts[at - 1] as f64 + lefts[at] as f64).powi(2) + (rights[at - 1] as f64 + rights[at] as f64).powi(2)
    }
    sum
}

bridge! {
    "flat" => |given| say(flat(&given.get::<Vec<Row>>(0)?)),
}
