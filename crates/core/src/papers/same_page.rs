//! Whether two photos show the same page. The next receipt of the same shop has the same words at the same places, so the
//! long numbers decide: the day, the mileage, the number of the invoice.

use crate::js::{
    num::{hypot, number},
    text::len,
};
use crate::sort::InOrder;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// A word and where its middle is, in shares of the page.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Placed {
    pub word: String,
    pub x: f64,
    pub y: f64,
    /// How well it was read, from 0 to 1.
    pub sure: f64,
}

type Place = (f64, f64);
impl Placed {
    fn place(&self) -> Place {
        (self.x, self.y)
    }
}

/// How many words both have at the same places. The second page of an invoice has the head of the first, and a blurred photo has few words right.
const CLEAR: f64 = 0.6;
const BLURRED: f64 = 0.3;
/// How much alike long numbers have to be on average. Those of two visits come to 0.5, misread ones to 0.7 at least.
const ALIKE: f64 = 0.6;
/// How much of a page from a file is on another file that has it too. Two orders of one shop come to 0.7.
const IN_COMMON: f64 = 0.8;

pub fn is_same_page(one: &[Placed], other: &[Placed]) -> bool {
    let (less, more) = if one.len() <= other.len() { (one, other) } else { (other, one) };
    // Comparing all places takes long, and a file can have hundreds of pages.
    let few = counts_of(less);
    let many = counts_of(more);
    if less.iter().chain(more).all(|p| p.sure == 1.) {
        let common: usize = few.iter().map(|(word, count)| (*count).min(*many.get(word).unwrap_or(&0))).sum();
        if (common as f64) < IN_COMMON * less.len() as f64 {
            return false;
        }
    }
    let Some(place_of) = overlaid(less, more, &few, &many) else { return false };
    let (mut seen, mut found) = (0usize, 0usize);
    let mut numbers = vec![];
    for at in less {
        let place = place_of(at.place());
        // The other photo doesn't show that much of the page.
        if place.0.min(place.1) < 0. || place.0.max(place.1) > 1. {
            continue;
        }
        seen += 1;
        let mut like = false;
        let long = is_long(&at.word);
        let mut best = None;
        for two in more.iter().filter(|two| is_near(place, two.place())) {
            like = like || is_like(&at.word, &two.word);
            if long && re!(r"\d").test(&two.word) {
                let likeness = likeness_of(&at.word, &two.word);
                if best.is_none_or(|(old, _)| likeness > old) {
                    best = Some((likeness, at.sure.min(two.sure)))
                }
            }
        }
        found += usize::from(like);
        numbers.extend(best);
    }
    let share = found as f64 / seen.max(1) as f64;
    let average = numbers.iter().map(|(likeness, _)| likeness).sum::<f64>() / numbers.len().max(1) as f64;
    let same = numbers.iter().filter(|(like, _)| *like > 0.75).count();
    let others = numbers.iter().filter(|(like, sure)| *like < ALIKE && *sure > 0.6).count();
    // The phone number of the shop is on all of its receipts.
    let is_enough = same > 1 || (!numbers.is_empty() && share > 0.7);
    let least = if clearness_of(one).min(clearness_of(other)) < 0.5 { BLURRED } else { CLEAR };
    // Two halves of a long page have a strip in common.
    seen as f64 > 0.6 * less.len() as f64 && share > least && average > ALIKE && is_enough && others <= (same / 4).max(1)
}

/// How often each word is on a page. For a photo, any of them can be wrong.
fn counts_of(words: &[Placed]) -> HashMap<&str, usize> {
    let mut found = HashMap::new();
    for at in words {
        *found.entry(at.word.as_str()).or_default() += 1
    }
    found
}

fn clearness_of(words: &[Placed]) -> f64 {
    let mut total = 0;
    let mut clear = 0.;
    for at in words {
        let size = len(&at.word);
        total += size;
        clear += size as f64 * at.sure
    }
    clear / total.max(1) as f64
}

/// What a camera takes for the same sign. No two digits are among them, because a number with another digit is that of the next invoice.
fn looks(letter: char) -> char {
    match letter {
        'O' | 'Q' | 'D' => '0',
        'I' | 'L' => '1',
        'Z' => '2',
        'A' => '4',
        'S' => '5',
        'G' | 'C' => '6',
        'T' => '7',
        'B' => '8',
        'V' => 'U',
        other => other,
    }
}

/// The number of an invoice as a camera sees it: 'GMCS301266' and 'CMCS301266' are the same one.
pub fn as_seen(number: &str) -> String {
    number.to_uppercase().chars().map(looks).collect()
}

/// Whether a shop has given out both within a few days: 226240 and 226286. The one of a work order looks different.
pub fn is_next_to(one: &str, other: &str) -> bool {
    let [a, b] = [one, other].map(|n| re!(r"\D", "g").replace(n, ""));
    a.len() == b.len() && a != b && (number(&a) - number(&b)).abs() < 1000.
}

/// Prices don't count, because the same work costs the same the next time.
fn is_long(word: &str) -> bool {
    word.bytes().filter(u8::is_ascii_digit).nth(3).is_some() && !re!(r"^\d{1,4}[.,]\d\d$").test(word)
}
fn is_near(a: Place, b: Place) -> bool {
    (a.0 - b.0).abs() < 0.04 && (a.1 - b.1).abs() < 0.02
}

/// One letter in four can be wrong.
fn is_like(a: &str, b: &str) -> bool {
    if a == b {
        return true;
    }
    let (la, lb) = (len(a), len(b));
    let most = if la.min(lb) > 3 { la.max(lb) / 4 } else { 0 };
    most > 0 && edits_of(a, b, most) <= most
}

fn likeness_of(a: &str, b: &str) -> f64 {
    let most = len(a).max(len(b));
    1. - edits_of(a, b, most) as f64 / most as f64
}

/// How many letters have to be changed, put in or taken out. It stops counting above most.
fn edits_of(a: &str, b: &str, most: usize) -> usize {
    let n = len(b);
    if len(a).abs_diff(n) > most {
        return most + 1;
    }
    let mut row: Vec<_> = (0..=n).collect();
    for (i, letter) in a.encode_utf16().enumerate() {
        let mut diagonal = row[0];
        row[0] = i + 1;
        for (j, other) in b.encode_utf16().enumerate() {
            let next = (row[j + 1] + 1).min(row[j] + 1).min(diagonal + usize::from(letter != other));
            diagonal = row[j + 1];
            row[j + 1] = next;
        }
        if row.iter().all(|&x| x > most) {
            return most + 1;
        }
    }
    row[n]
}

type Pair = (Place, Place);

/// Where a place on the one page is on the other one. None if they don't lie on top of each other.
fn overlaid(one: &[Placed], other: &[Placed], few: &HashMap<&str, usize>, many: &HashMap<&str, usize>) -> Option<impl Fn(Place) -> Place + use<>> {
    let theirs: HashMap<_, _> = only_ones(other, many).collect();
    let pairs: Vec<_> = only_ones(one, few).filter_map(|(word, place)| Some((place, *theirs.get(word)?))).collect();
    let mut map = fitted(&pairs, false)?;
    // A word that is on both by chance pulls the page out of its place, so those go that are farthest off.
    let mut inside = Vec::with_capacity(pairs.len());
    for keep in [0.75, 0.6, 0.5] {
        let off = |&(from, to): &Pair| {
            let (x, y) = map(from);
            hypot(x - to.0, 2. * (y - to.1))
        };
        inside.clone_from(&pairs);
        inside.order_by(|a, b| off(a).total_cmp(&off(b)));
        inside.truncate(4.max((keep * pairs.len() as f64).ceil() as usize));
        map = fitted(&inside, false)?;
    }
    // From there on, each round reaches farther out.
    for _ in 0..ROUNDS {
        inside.clear();
        inside.extend(pairs.iter().copied().filter(|&(from, to)| is_near(map(from), to)));
        map = if inside.len() >= TILTED { fitted(&inside, true) } else { None }.or_else(|| fitted(&inside, false))?;
    }
    Some(map)
}

const ROUNDS: usize = 5;
/// With fewer words than this, a page that seems to be photographed at an angle may only be read badly.
const TILTED: usize = 8;

/// Words that are on a page a single time.
fn only_ones<'a>(words: &'a [Placed], counts: &HashMap<&str, usize>) -> impl Iterator<Item = (&'a str, Place)> {
    words.iter().filter(|p| counts.get(p.word.as_str()) == Some(&1)).map(|p| (p.word.as_str(), p.place()))
}

/// The way to move, turn, stretch and skew a page so that these places meet as well as possible, and to tilt it if one of the photos was taken at an angle.
fn fitted(pairs: &[Pair], is_tilted: bool) -> Option<impl Fn(Place) -> Place + use<>> {
    if pairs.len() < 4 {
        return None;
    }
    let equations = pairs.iter().flat_map(|&((x, y), (u, v))| [[x, y, 1., 0., 0., 0., -x * u, -y * u, u], [0., 0., 0., x, y, 1., -x * v, -y * v, v]]);
    let [a, b, c, d, e, f, g, h] = solved(equations, if is_tilted { 8 } else { 6 })?;
    let size = a * e - b * d;
    let nearest = 1f64.min(1. + g).min(1. + h).min(1. + g + h);
    // The same sheet can be a third as large on the other photo, but not mirrored or seen from behind.
    if !(0.1..=10.).contains(&size) || nearest < 0.4 {
        return None;
    }
    Some(move |(x, y)| ((a * x + b * y + c) / (g * x + h * y + 1.), (d * x + e * y + f) / (g * x + h * y + 1.)))
}

/// What fits best to more equations than there are unknowns. Each has its result at the end.
fn solved(equations: impl Iterator<Item = [f64; 9]>, count: usize) -> Option<[f64; 8]> {
    let mut rows = [[0.; 9]; 8];
    for mut equation in equations {
        equation[count] = equation[8];
        for i in 0..count {
            for j in 0..=count {
                rows[i][j] += equation[i] * equation[j]
            }
        }
    }
    for i in 0..count {
        let at = (i..count).fold(i, |best, j| if rows[j][i].abs() > rows[best][i].abs() { j } else { best });
        rows.swap(i, at);
        let top = rows[i];
        if top[i].abs() < 1e-9 {
            return None;
        }
        for (k, row) in rows[..count].iter_mut().enumerate() {
            if k == i {
                continue;
            }
            let by = row[i] / top[i];
            for j in i..=count {
                row[j] -= by * top[j]
            }
        }
    }
    let mut out = [0.; 8];
    for i in 0..count {
        out[i] = rows[i][count] / rows[i][i]
    }
    Some(out)
}

bridge! {
    "isSamePage"=>|given|say(is_same_page(&given.get::<Vec<Placed>>(0)?,&given.get::<Vec<Placed>>(1)?)),
    "asSeen"=>|given|say(as_seen(&given.get::<String>(0)?)),
    "isNextTo"=>|given|say(is_next_to(&given.get::<String>(0)?,&given.get::<String>(1)?)),
}
