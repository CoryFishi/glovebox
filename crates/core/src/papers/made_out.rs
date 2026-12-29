use super::{
    history::history_in,
    paper::{About, Listing, Row, Visit},
    rows::rows_of,
    table::table_in,
    visit::visits_in,
};
use crate::{records::Piece, same::Same};
use std::{cell::RefCell, collections::HashMap, sync::Weak};

/// Making out a long history takes a second, and whatever comes in is compared with all that wait. So what was made out of
/// something is kept as long as the thing itself, for the last few ways to read it.
pub fn remembered<T, F: Clone>(make: impl Fn(&T, &About) -> F) -> impl Fn(&Same<T>, &About) -> F {
    let known = Known::<T, Vec<(About, F)>>::default();
    move |of, about| {
        known.with(of, |before| {
            let found = if let Some(index) = before.iter().position(|(how, _)| how == about) { before.remove(index).1 } else { make(of, about) };
            before.insert(0, (about.clone(), found.clone()));
            before.truncate(WAYS);
            found
        })
    }
}

/// Both units, with both orders of day and month.
const WAYS: usize = 4;

type Saved<T, F> = HashMap<*const T, (Weak<T>, F)>;
pub(super) struct Known<T, F>(RefCell<Saved<T, F>>);
impl<T, F> Default for Known<T, F> {
    fn default() -> Self {
        Self(RefCell::default())
    }
}
impl<T, F: Default> Known<T, F> {
    pub fn with<R>(&self, of: &Same<T>, read: impl FnOnce(&mut F) -> R) -> R {
        let mut known = self.0.borrow_mut();
        let key = of.weak();
        if !known.contains_key(&key.as_ptr()) {
            known.retain(|_, (one, _)| one.strong_count() > 0);
        }
        read(&mut known.entry(key.as_ptr()).or_insert_with(|| (key, F::default())).1)
    }
}
impl<T, F: Clone> Known<T, Option<F>> {
    pub fn get(&self, of: &Same<T>, make: impl FnOnce() -> F) -> F {
        self.with(of, |slot| slot.get_or_insert_with(make).clone())
    }
}

pub type Pieces = Same<Vec<Piece>>;
pub type Rows = Same<Vec<Row>>;
pub type Cells = Same<Vec<Vec<String>>>;
type Reader<T, F> = Box<dyn Fn(&Same<T>, &About) -> Same<F>>;
thread_local! {
    static ROWS: Known<Vec<Piece>,Option<Rows>>=Known::default();
    static VISITS:Reader<Vec<Row>,Vec<Visit>>=Box::new(remembered(|rows:&Vec<Row>,about|visits_in(rows,about).into()));
    static HISTORY:Reader<Vec<Row>,Option<Listing>>=Box::new(remembered(|rows:&Vec<Row>,about|history_in(rows,about).into()));
    static TABLE:Reader<Vec<Vec<String>>,Option<Listing>>=Box::new(remembered(|cells:&Vec<Vec<String>>,about|table_in(cells,about).into()));
}
pub fn rows_in(pieces: &Pieces) -> Rows {
    ROWS.with(|rows| rows.get(pieces, || rows_of(pieces).into()))
}
pub fn visits_on(rows: &Rows, about: &About) -> Same<Vec<Visit>> {
    VISITS.with(|make| make(rows, about))
}
pub fn history_on(rows: &Rows, about: &About) -> Same<Option<Listing>> {
    HISTORY.with(|make| make(rows, about))
}
pub fn table_on(cells: &Cells, about: &About) -> Same<Option<Listing>> {
    TABLE.with(|make| make(cells, about))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keeps_the_last_four_ways_for_each_paper() {
        let found = remembered(|_: &(), how| Same::new(how.today.clone()));
        let paper = Same::new(());
        let how = About::default();
        let first = found(&paper, &how);
        for n in 1..4 {
            found(&paper, &About { today: n.to_string(), ..how.clone() });
        }
        assert!(found(&paper, &how).is(&first));
        assert!(!found(&Same::new(()), &how).is(&first));
        for n in 1..5 {
            found(&paper, &About { today: n.to_string(), ..how.clone() });
        }
        assert!(!found(&paper, &how).is(&first));
        let rows = rows_in(&Pieces::default());
        assert!(visits_on(&rows, &how).is(&visits_on(&rows, &how)));
        assert!(history_on(&rows, &how).is(&history_on(&rows, &how)));
        let cells = Cells::default();
        assert!(table_on(&cells, &how).is(&table_on(&cells, &how)));
    }
}
bridge! {
    "rowsIn"=>|given|say(rows_in(&given.get(0)?)),
    "visitsOn"=>|given|say(visits_on(&given.get(0)?,&given.get(1)?)),
    "historyOn"=>|given|say(history_on(&given.get(0)?,&given.get(1)?)),
    "tableOn"=>|given|say(table_on(&given.get(0)?,&given.get(1)?)),
}
