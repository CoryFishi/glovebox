use super::paper::{Row, RowOnPaper};
use crate::sort::InOrder;
use crate::{
    js::{
        num::round,
        text::{len, trim},
    },
    records::Piece,
};
use indexmap::IndexMap;
use std::{array::from_fn, cmp::Ordering};

/// A piece by its middle. Level is where that would be if the paper lay flat and straight.
struct Spot {
    piece: Piece,
    x: f64,
    /// Without the bend that is being tried.
    y: f64,
    left: f64,
    right: f64,
    height: f64,
    level: f64,
}
fn cmp(a: f64, b: f64) -> Ordering {
    a.partial_cmp(&b).unwrap_or(Ordering::Equal)
}
/// Puts the pieces of a paper into lines, page by page from top to bottom. On a photo the lines are often a little crooked,
/// and a receipt curls, so the right end of a line can be as high as the left end of the one before.
pub fn rows_of(pieces: &[Piece]) -> Vec<Row> {
    let mut pages: Vec<_> = pieces.iter().filter(|p| !trim(&p.text).is_empty()).cloned().collect();
    pages.order_by(|a, b| cmp(a.page, b.page));
    pages.chunk_by(|a, b| a.page == b.page).flat_map(rows_on).collect()
}
/// Cameras are never sure of every letter on a page. Words from a file have no sure, or 1 once they were saved.
pub fn is_photo(pieces: &[Piece]) -> bool {
    pieces.iter().any(|p| p.sure.unwrap_or(1.) < 1.)
}
fn rows_on(pieces: &[Piece]) -> Vec<Row> {
    // A receipt can be small in its photo. How lines run is measured in shares of what is written on it.
    let left = pieces.iter().map(|p| p.x).fold(f64::INFINITY, f64::min);
    let right = pieces.iter().map(|p| p.x + p.width).fold(f64::NEG_INFINITY, f64::max);
    let top = pieces.iter().map(|p| p.y).fold(f64::INFINITY, f64::min);
    let bottom = pieces.iter().map(|p| p.y + p.height).fold(f64::NEG_INFINITY, f64::max);
    let size = (right - left).max(bottom - top).max(0.2);
    let across = |x: f64| (x - (left + right) / 2.) / size + 0.5;
    let down = |y: f64| (y - (top + bottom) / 2.) / size + 0.5;
    let mut spots: Vec<_> = pieces
        .iter()
        .map(|p| {
            let y = down(p.y + p.height / 2.);
            Spot { piece: p.clone(), x: across(p.x + p.width / 2.), y, left: across(p.x), right: across(p.x + p.width), height: p.height / size, level: y }
        })
        .collect();
    // A page from a file lies straight.
    if is_photo(pieces) {
        flatten(&mut spots)
    }
    let (mut rows, _) = together(&spots);
    rows.order_by(|a, b| cmp(level_of(a), level_of(b)));
    rows.into_iter()
        .map(|mut row| {
            row.order_by(|a, b| cmp(a.left, b.left));
            RowOnPaper { page: pieces[0].page, text: text_of(&row), pieces: row.into_iter().map(|s| s.piece.clone()).collect() }.into()
        })
        .collect()
}
fn level_of(row: &[&Spot]) -> f64 {
    row.iter().map(|s| s.level).sum::<f64>() / row.len() as f64
}
fn middle(mut numbers: Vec<f64>) -> f64 {
    numbers.order_by(|a, b| cmp(*a, *b));
    numbers.get(numbers.len() / 2).copied().unwrap_or_default()
}
/// Two pieces that would be in one line at a certain slope.
struct Pair {
    slope: f64,
    /// How far apart they are, in heights of the smaller one, and where.
    across: f64,
    y: f64,
    /// Less if one is written larger than the other: a large total stands next to a large amount.
    weight: f64,
}
/// How steep lines are looked for, in shares of the page: a photo held 15 degrees askew has 0.2.
const STEEPEST: f64 = 0.25;
const STEP: f64 = 0.005;
const SLOPES: usize = 101;
fn slope(i: usize) -> f64 {
    i as f64 * STEP - STEEPEST
}
/// The page is looked at in so many bands from top to bottom, because the lines fan out and bend.
const BANDS: usize = 16;
type Bands = [[f64; SLOPES]; BANDS];
/// A way the lines can run. Taken from the side or from below, they fan out.
#[derive(Default, Clone, Copy)]
struct Fan {
    /// In the middle of the page.
    slope: f64,
    /// How much steeper the last line is than the first.
    change: f64,
    value: f64,
}
/// Column edges lean by at most 45 in 100, and are told apart by 1 in 100.
const LEAN: f64 = 0.01;
const LEANS: i32 = 45;
/// Two tries with nearly the same slope lead to the same lines.
const SAME: f64 = 0.01;
/// If a flat page has so many lines less one way than any other, it runs that way.
const CLEARLY: f64 = 2.5;
/// How much steeper or flatter the lines may be than they look at first. On folded paper, an amount can seem to stand level with the words one line below its own.
const TILTS: [f64; 8] = [0.03, -0.03, 0.045, -0.045, 0.06, -0.06, 0.08, -0.08];
/// How much higher or lower both ends of a line may be than its middle, because receipts curl.
const CURLED: [f64; 2] = [0.03, -0.03];
const OTHER_BENDS: [f64; 4] = [0.015, -0.015, 0.045, -0.045];
struct Try {
    bend: f64,
    slope: f64,
    levels: Vec<f64>,
    /// About how many lines there are, and more for all that speaks against them. The smaller, the better.
    value: f64,
}
fn flatten(spots: &mut [Spot]) {
    let heights: Vec<_> = spots.iter().map(|s| s.y).collect();
    let turned = -slant_of(spots) / 2.;
    let mut tries = vec![];
    let mut bent_by = |bend: f64, against: f64, tries: &mut Vec<Try>| {
        for (spot, y) in spots.iter_mut().zip(&heights) {
            spot.y = y - bend * 4. * (spot.x - 0.5).powi(2)
        }
        let pairs = pairs_of(spots);
        if pairs.is_empty() {
            return;
        }
        let bands = bands_of(&pairs);
        let mut fans = fans_of(&pairs, &bands);
        let Some(&best) = fans.first() else { return };
        if against == 0. {
            fans.truncate(3);
            fans.push(Fan::default())
        } else if bend == 0. {
            fans = TILTS.map(|tilt| Fan { slope: best.slope + tilt, ..best }).to_vec()
        } else {
            fans.truncate(1)
        }
        for (index, fan) in fans.iter().enumerate() {
            let slopes = smoothest(&bands, |y| fan.slope + fan.change * (y - 0.5));
            let slope = slopes.iter().sum::<f64>() / BANDS as f64;
            if tries.iter().any(|one| one.bend == bend && (one.slope - slope).abs() < SAME) {
                continue;
            }
            straighten(spots, &slopes);
            let (rows, loose) = together(spots);
            tries.push(Try {
                bend,
                slope,
                levels: spots.iter().map(|s| s.level).collect(),
                value: rows.len() as f64
                    + loose
                    + 20. * unevenness(spots)
                    + 20. * (slope - turned).abs().min(0.1)
                    + if index > 0 && against == 0. { 0.3 } else { against },
            })
        }
    };
    bent_by(0., 0., &mut tries);
    for bend in CURLED {
        bent_by(bend, 1.5, &mut tries)
    }
    tries.order_by(|a, b| cmp(a.value, b.value));
    let Some(first) = tries.first() else { return };
    if first.bend != 0. || tries.get(1).is_some_and(|s| s.value < first.value + CLEARLY) {
        bent_by(0., 1.5, &mut tries);
        for bend in OTHER_BENDS {
            bent_by(bend, 1.5, &mut tries)
        }
    }
    tries.order_by(|a, b| cmp(a.value, b.value));
    for (spot, level) in spots.iter_mut().zip(&tries[0].levels) {
        spot.level = *level
    }
}
fn max_index(values: &[f64]) -> usize {
    values.iter().enumerate().min_by(|a, b| cmp(*b.1, *a.1)).map_or(0, |p| p.0)
}
/// How the left and right edges of columns lean: to the left further down if the page is turned clockwise.
fn slant_of(spots: &[Spot]) -> f64 {
    let near = 0.35 * middle(spots.iter().map(letter).collect());
    let mut votes = [0.; (2 * LEANS + 1) as usize];
    for one in spots {
        for other in spots {
            let down = other.y - one.y;
            if down < 0.7 * one.height || down > 0.4 {
                continue;
            }
            for across in [other.left - one.left, other.right - one.right] {
                let lean = across / down / LEAN;
                let reach = (near / down / LEAN).max(1.);
                for i in ((lean - reach).ceil() as i32).max(-LEANS)..=((lean + reach).floor() as i32).min(LEANS) {
                    votes[(i + LEANS) as usize] += (1. - ((i as f64 - lean) / reach).powi(2)) * (down / (4. * one.height)).min(1.);
                }
            }
        }
    }
    (max_index(&votes) as i32 - LEANS) as f64 * LEAN
}
fn straighten(spots: &mut [Spot], slopes: &[f64; BANDS]) {
    for spot in spots.iter_mut() {
        spot.level = spot.y;
        // Which line it is on decides its slope, and that is only known once it is straightened.
        for _ in 0..3 {
            spot.level = spot.y - slope_at(slopes, spot.level) * (spot.x - 0.5)
        }
    }
    unbend(spots)
}
/// Two pieces beside each other that can be on one line.
struct Link {
    one: usize,
    /// To the right of it.
    other: usize,
    /// How much higher or lower, in heights of the smaller one.
    off: f64,
}
fn by_level(spots: &[Spot]) -> Vec<usize> {
    let mut indices: Vec<_> = (0..spots.len()).collect();
    indices.order_by(|&a, &b| cmp(spots[a].level, spots[b].level));
    indices
}
/// All pieces beside each other that aren't further apart than this.
fn links_of(spots: &[Spot], near: f64) -> Vec<Link> {
    let mut links = vec![];
    let sorted = by_level(spots);
    for (at, &i) in sorted.iter().enumerate() {
        let spot = &spots[i];
        for &j in &sorted[at + 1..] {
            let next = &spots[j];
            let down = next.level - spot.level;
            if down > near * spot.height {
                break;
            }
            if down > near * next.height {
                continue;
            }
            let (one, other) = if spot.left < next.left { (i, j) } else { (j, i) };
            if spots[other].left >= spots[one].right - 0.01 {
                links.push(Link { one, other, off: down / spot.height.min(next.height) })
            }
        }
    }
    links
}
fn overlap(one: &Spot, next: &Spot) -> bool {
    one.right.min(next.right) - one.left.max(next.left) >= 0.3 * (one.right - one.left).min(next.right - next.left)
}
/// The lines of a text are equally far apart. At a wrong slope they aren't, because the middle of a longer one is further right.
fn unevenness(spots: &[Spot]) -> f64 {
    let mut below = vec![None; spots.len()];
    let sorted = by_level(spots);
    for (at, &i) in sorted.iter().enumerate() {
        let one = &spots[i];
        for &j in &sorted[at + 1..] {
            let next = &spots[j];
            let down = next.level - one.level;
            if down >= 2.4 * one.height {
                break;
            }
            if down < 0.4 * one.height || !overlap(one, next) {
                continue;
            }
            below[i] = Some(j);
            break;
        }
    }
    let (mut sum, mut n) = (0., 0);
    for i in sorted {
        if let Some(j) = below[i]
            && let Some(k) = below[j]
        {
            let (one, next, last) = (&spots[i], &spots[j], &spots[k]);
            sum += ((2. * next.level - one.level - last.level).abs() / one.height.min(next.height).min(last.height)).min(0.5);
            n += 1
        }
    }
    sum / n.max(1) as f64
}
fn pairs_of(spots: &[Spot]) -> Vec<Pair> {
    let mut pairs = vec![];
    for one in spots {
        for other in spots {
            let across = other.x - one.x;
            if other.left < one.right - 0.01 || (other.y - one.y).abs() > STEEPEST * across + one.height {
                continue;
            }
            let height = one.height.min(other.height);
            pairs.push(Pair {
                slope: (other.y - one.y) / across,
                across: across / height,
                y: (one.y + other.y) / 2.,
                weight: height / one.height.max(other.height),
            })
        }
    }
    pairs
}
/// How well a pair fits a slope: 1 if they are level, less than 0 if one is half a line higher.
fn fits(pair: &Pair, slope: f64) -> f64 {
    let off = (pair.slope - slope).abs() * pair.across;
    if off < 0.4 {
        pair.weight * (1. - (off / 0.4).powi(2))
    } else if off < 0.9 {
        -0.25
    } else {
        0.
    }
}
fn changes() -> impl Iterator<Item = f64> {
    (-5..=5).map(|i| i as f64 * 0.06)
}
fn range(slope: f64, reach: f64, step: f64) -> std::ops::Range<usize> {
    let from = ((slope - reach + STEEPEST) / STEP / step).ceil();
    let to = ((slope + reach + STEEPEST) / STEP / step).floor();
    if from.is_nan() || to.is_nan() {
        return 0..0;
    }
    from as usize..((to + 1.) as usize).min(if step == 1. { SLOPES } else { SLOPES.div_ceil(2) })
}
/// The ways that fit the most pairs, the best one first. In a table, lines that run from one row into the next fit nearly as well as its own.
fn fans_of(pairs: &[Pair], bands: &Bands) -> Vec<Fan> {
    let against = |s: f64, c: f64| (s.abs() + c.abs()) * 0.5 * (pairs.len() as f64).sqrt();
    let (mut near, mut most) = (0., f64::NEG_INFINITY);
    for change in changes() {
        let more: [isize; BANDS] = from_fn(|i| round(change * ((i as f64 + 0.5) / BANDS as f64 - 0.5) / STEP) as isize);
        for i in 0..SLOPES {
            let mut value = -against(slope(i), change);
            for at in 0..BANDS {
                value += bands[at].get(i.wrapping_add_signed(more[at])).copied().unwrap_or_default()
            }
            if value > most {
                near = change;
                most = value
            }
        }
    }
    // The bands only show it roughly.
    let mut fans: Vec<_> = (0..SLOPES).step_by(2).map(|i| Fan { slope: slope(i), change: 0., value: f64::NEG_INFINITY }).collect();
    for change in changes().filter(|c| (c - near).abs() < 0.13) {
        let mut values: Vec<_> = fans.iter().map(|f| -against(f.slope, change)).collect();
        for pair in pairs {
            let s = pair.slope - change * (pair.y - 0.5);
            for i in range(s, 0.9 / pair.across, 2.) {
                values[i] += fits(pair, pair.slope - s + fans[i].slope)
            }
        }
        for (f, value) in fans.iter_mut().zip(values) {
            if value > f.value {
                f.value = value;
                f.change = change
            }
        }
    }
    let best = fans.iter().map(|f| f.value).fold(f64::NEG_INFINITY, f64::max);
    let mut out: Vec<_> = fans
        .iter()
        .enumerate()
        .filter(|(i, f)| f.value >= best / 2. && fans[i.saturating_sub(4)..(i + 5).min(fans.len())].iter().all(|o| o.value <= f.value))
        .map(|(_, f)| *f)
        .collect();
    out.order_by(|a, b| cmp(b.value, a.value));
    out
}
fn band(y: f64) -> f64 {
    (y * BANDS as f64 - 0.5).clamp(0., (BANDS - 1) as f64)
}
/// How well the pairs in each band fit each slope, from top to bottom.
fn bands_of(pairs: &[Pair]) -> Bands {
    let mut bands = [[0.; SLOPES]; BANDS];
    for pair in pairs {
        let at = band(pair.y);
        let above = at as usize;
        let share = at.fract();
        // Further off, it has no say.
        for i in range(pair.slope, 0.9 / pair.across, 1.) {
            let fit = fits(pair, slope(i));
            bands[above][i] += fit * (1. - share);
            if above + 1 < BANDS {
                bands[above + 1][i] += fit * share
            }
        }
    }
    bands
}
/// The way through the bands that has the most pairs level, without sudden changes.
fn smoothest(bands: &Bands, usual: impl Fn(f64) -> f64) -> [f64; BANDS] {
    let mut best = [0.; SLOPES];
    let mut came_from = [[0; SLOPES]; BANDS];
    for (at, band) in bands.iter().enumerate() {
        // One table with six columns shouldn't outvote everything around it.
        let most = band.iter().copied().fold(1., f64::max);
        let expected = usual((at as f64 + 0.5) / BANDS as f64);
        best = from_fn(|i| {
            let (mut top, mut before) = (f64::NEG_INFINITY, i);
            for (j, &last) in best.iter().enumerate().take(i + 6).skip(i.saturating_sub(5)) {
                let value = last - 0.12 * (i as f64 - j as f64).powi(2);
                if value > top {
                    top = value;
                    before = j
                }
            }
            came_from[at][i] = before;
            top + (band[i] / most) * most.min(3.) - 12. * (slope(i) - expected).abs()
        })
    }
    let mut at = max_index(&best);
    let mut slopes = [0.; BANDS];
    for i in (0..BANDS).rev() {
        slopes[i] = slope(at);
        at = came_from[i][at]
    }
    slopes
}
fn slope_at(slopes: &[f64; BANDS], y: f64) -> f64 {
    let at = band(y);
    let above = at as usize;
    slopes[above] * (1. - at.fract()) + slopes[(above + 1).min(BANDS - 1)] * at.fract()
}
/// Takes out how the lines bend from left to right, as far as the pieces that are clearly level show it.
fn unbend(spots: &mut [Spot]) {
    let bends = |s: &Spot| {
        let (x, y) = (s.x - 0.5, s.y - 0.5);
        [x * x, x.powi(3), x * x * y, x * y.powi(2), x]
    };
    for near in [0.6, 0.45, 0.4] {
        // Each piece with the next one on its line.
        let mut nexts = IndexMap::<usize, usize>::new();
        for Link { one, other, .. } in links_of(spots, near) {
            if nexts.get(&one).is_none_or(|&j| spots[other].left < spots[j].left) {
                nexts.insert(one, other);
            }
        }
        if nexts.len() < 8 {
            return;
        }
        let mut all: [[f64; 6]; 5] = from_fn(|i| from_fn(|j| if i == j { 0.02 } else { 0. }));
        for (i, j) in nexts {
            let (a, b) = (bends(&spots[i]), bends(&spots[j]));
            let along: [f64; 5] = from_fn(|k| b[k] - a[k]);
            let down = spots[j].level - spots[i].level;
            for row in 0..5 {
                for col in 0..5 {
                    all[row][col] += along[row] * along[col]
                }
                all[row][5] += along[row] * down
            }
        }
        let most = solved(all);
        for s in spots.iter_mut() {
            s.level -= most.iter().zip(bends(s)).map(|(a, b)| a * b).sum::<f64>()
        }
    }
}
/// Solves a few equations with as many unknowns.
fn solved(mut all: [[f64; 6]; 5]) -> [f64; 5] {
    for at in 0..5 {
        let first = all[at][at];
        for v in &mut all[at][at..] {
            *v /= first
        }
        let row = all[at];
        for (i, other) in all.iter_mut().enumerate() {
            if i == at {
                continue;
            }
            let times = other[at];
            for j in at..6 {
                other[j] -= times * row[j]
            }
        }
    }
    all.map(|row| row[5])
}
/// Joins the pieces to lines, those that are most clearly level first. Loose is how many heights they are off, all together.
fn together(spots: &[Spot]) -> (Vec<Vec<&Spot>>, f64) {
    let mut row_of: Vec<_> = (0..spots.len()).collect();
    let mut rows: Vec<_> = row_of.iter().map(|&i| vec![i]).collect();
    // What is far away has had more room to go astray.
    let doubt = |l: &Link| l.off + 0.3 * (spots[l.other].left - spots[l.one].right);
    let mut loose = 0.;
    let mut links = links_of(spots, 0.6);
    links.order_by(|a, b| cmp(doubt(a), doubt(b)));
    let get = |indices: &[usize]| indices.iter().map(|&i| &spots[i]).collect::<Vec<_>>();
    for Link { one, other, off } in links {
        let (row, more) = (row_of[one], row_of[other]);
        if row == more || !is_one_line(&get(&rows[row]), &get(&rows[more])) {
            continue;
        }
        loose += off;
        for i in std::mem::take(&mut rows[more]) {
            rows[row].push(i);
            row_of[i] = row
        }
    }
    let mut made = vec![];
    for i in row_of {
        if !rows[i].is_empty() {
            made.push(get(&rows[i]));
            rows[i].clear()
        }
    }
    (made, loose)
}
fn is_one_line(row: &[&Spot], more: &[&Spot]) -> bool {
    let height = |r: &[&Spot]| middle(r.iter().map(|s| s.height).collect());
    (level_of(row) - level_of(more)).abs() <= 0.6 * height(row).min(height(more)) && row.iter().all(|one| more.iter().all(|other| !overlap(one, other)))
}
/// In widths of a letter. Words are closer together, columns further apart.
const COLUMN: f64 = 1.7;
fn letter(s: &Spot) -> f64 {
    (s.right - s.left) / len(&s.piece.text) as f64
}
fn text_of(row: &[&Spot]) -> String {
    let mut text = String::new();
    for (i, s) in row.iter().enumerate() {
        if i > 0 {
            let before = row[i - 1];
            text.push(if s.left - before.right > COLUMN * letter(s).min(letter(before)) { '\t' } else { ' ' })
        }
        text.push_str(&s.piece.text)
    }
    text
}
bridge! {
"rowsOf"=>|g|say(rows_of(&g.get::<Vec<Piece>>(0)?)),
"isPhoto"=>|g|say(is_photo(&g.get::<Vec<Piece>>(0)?)),
}
