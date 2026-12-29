//! Puts things in order with one small piece of code for every type. The standard library brings its own sort once more for
//! each of them, which made up a tenth of what the page loads.

use std::cmp::Ordering;

/// Things that `compare` finds equal keep their order, as in JavaScript.
pub trait InOrder<T> {
    fn order_by(&mut self, compare: impl FnMut(&T, &T) -> Ordering);
    fn order_by_key<K: Ord>(&mut self, mut key: impl FnMut(&T) -> K) {
        self.order_by(|a, b| key(a).cmp(&key(b)));
    }
    fn order(&mut self)
    where
        T: Ord,
    {
        self.order_by(T::cmp);
    }
}
impl<T> InOrder<T> for [T] {
    fn order_by(&mut self, mut compare: impl FnMut(&T, &T) -> Ordering) {
        let from = places(self.len(), &mut |a, b| compare(&self[a], &self[b]) == Ordering::Greater);
        for at in 0..self.len() {
            // What stood there may have made room for another one before.
            let mut place = from[at];
            while place < at {
                place = from[place];
            }
            self.swap(at, place);
        }
    }
}

/// Which one goes where: merges neighbors that are in order already, until there is only one row of them.
fn places(length: usize, is_after: &mut dyn FnMut(usize, usize) -> bool) -> Vec<usize> {
    let mut places: Vec<usize> = (0..length).collect();
    let mut merged = places.clone();
    let mut width = 1;
    while width < length {
        for start in (0..length).step_by(2 * width) {
            let (middle, end) = (length.min(start + width), length.min(start + 2 * width));
            let (mut a, mut b) = (start, middle);
            for place in &mut merged[start..end] {
                let is_first = b == end || a < middle && !is_after(places[a], places[b]);
                let next = if is_first { &mut a } else { &mut b };
                *place = places[*next];
                *next += 1;
            }
        }
        std::mem::swap(&mut places, &mut merged);
        width *= 2;
    }
    places
}

#[test]
fn equal_things_keep_their_order() {
    let mut seed = 7_u32;
    for length in 0..200 {
        let mut mine: Vec<(u32, usize)> = (0..length)
            .map(|at| {
                seed = seed.wrapping_mul(1_103_515_245).wrapping_add(12_345);
                (seed >> 16 & 15, at)
            })
            .collect();
        let mut theirs = mine.clone();
        mine.order_by_key(|one| one.0);
        theirs.sort_by_key(|one| one.0);
        assert_eq!(mine, theirs);
    }
}
