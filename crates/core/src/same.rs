//! Things that many hands hold at once, as objects in JavaScript.

use serde::{
    Deserialize, Deserializer, Serialize, Serializer,
    de::{DeserializeOwned, Error},
};
use serde_json::Value;
use std::{fmt, ops::Deref, sync::Arc};

/// Something that is cheap to hand on, because all of its copies share one value. Two are equal if they are the same one
/// or say the same, so `a === b` in TypeScript is `a == b` here, also for what came through WebAssembly in two pieces.
pub struct Same<T>(Arc<T>);

impl<T> Same<T> {
    pub fn new(value: T) -> Self {
        Self(Arc::new(value))
    }
    /// The same with other content: `{ ...one, on: day }` is `one.with(|one| one.on = day)`.
    #[must_use]
    pub fn with(&self, change: impl FnOnce(&mut T)) -> Self
    where
        T: Clone,
    {
        let mut value = T::clone(&self.0);
        change(&mut value);
        Self::new(value)
    }
    /// Whether it is the very same one. Only for speed: `==` is what TypeScript means by `===`.
    pub fn is(&self, other: &Self) -> bool {
        Arc::ptr_eq(&self.0, &other.0)
    }
    /// Remember what was made of this without keeping it alive.
    pub(crate) fn weak(&self) -> std::sync::Weak<T> {
        Arc::downgrade(&self.0)
    }
}
impl<T> Clone for Same<T> {
    fn clone(&self) -> Self {
        Self(self.0.clone())
    }
}
impl<T> Deref for Same<T> {
    type Target = T;
    fn deref(&self) -> &T {
        &self.0
    }
}
impl<T> From<T> for Same<T> {
    fn from(value: T) -> Self {
        Self::new(value)
    }
}
impl<T: PartialEq> PartialEq for Same<T> {
    fn eq(&self, other: &Self) -> bool {
        self.is(other) || *self.0 == *other.0
    }
}
impl<T: Default> Default for Same<T> {
    fn default() -> Self {
        Self::new(T::default())
    }
}
impl<T: fmt::Debug> fmt::Debug for Same<T> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}
impl<T: Serialize + 'static> Serialize for Same<T> {
    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        match kept::number_of(Arc::as_ptr(&self.0).cast()) {
            Some(number) => kept::Reference { number }.serialize(to),
            None => self.0.serialize(to),
        }
    }
}
impl<'de, T: DeserializeOwned + 'static> Deserialize<'de> for Same<T> {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        // The page can do without the speed, but not with all of this code once more for every way to read something.
        if !cfg!(target_arch = "wasm32") && !kept::in_use() {
            return T::deserialize(from).map(Self::new);
        }
        let value = Value::deserialize(from)?;
        match kept::number_in(&value) {
            Some(number) => kept::find(number).map(Self).map_err(D::Error::custom),
            None => T::deserialize(&value).map(Self::new).map_err(D::Error::custom),
        }
    }
}

/// What the page has handed over before. It holds hundreds of records and asks many small questions about all of them, so
/// each one makes the way through WebAssembly once, and then only its number does. On the way back a number becomes the very
/// object the page has, so `===` keeps working there. Nothing is in here unless `put` is called, which only the page does.
pub mod kept {
    use super::{Arc, DeserializeOwned, Serialize, Value};
    use std::{
        any::Any,
        cell::{Cell, RefCell},
        collections::{HashMap, HashSet},
    };

    #[derive(Serialize)]
    pub(super) struct Reference {
        #[serde(rename = "$ref")]
        pub number: u32,
    }

    struct Kept {
        value: Value,
        /// The same record can be read as different types, by functions that want to know more or less of it.
        read: Vec<Read>,
    }
    struct Read {
        place: *const (),
        /// An `Arc` of some type.
        shared: Box<dyn Any>,
    }
    #[derive(Default)]
    struct Shelf {
        kept: HashMap<u32, Kept>,
        /// By where they are. Nothing else can be there for as long as they are kept.
        numbers: HashMap<*const (), u32>,
    }
    thread_local! {
        static SHELF: RefCell<Shelf> = RefCell::default();
        static IN_USE: Cell<bool> = const { Cell::new(false) };
        static ANSWERING: Cell<bool> = const { Cell::new(false) };
        /// The places in a question whose number was looked up.
        static SEEN: RefCell<HashSet<u32>> = RefCell::default();
    }

    pub fn put(number: u32, value: Value) {
        IN_USE.set(true);
        SHELF.with_borrow_mut(|shelf| shelf.kept.insert(number, Kept { value, read: vec![] }));
    }
    /// The page has no use for it any more.
    pub fn drop(number: u32) {
        let gone = SHELF.with_borrow_mut(|shelf| {
            let gone = shelf.kept.remove(&number);
            for read in gone.iter().flat_map(|gone| &gone.read) {
                shelf.numbers.remove(&read.place);
            }
            gone
        });
        std::mem::drop(gone);
    }
    pub(crate) fn in_use() -> bool {
        IN_USE.get()
    }
    /// The number of a record, and above it the place where it stands in the question, see `count_places`.
    pub(super) fn number_in(value: &Value) -> Option<u64> {
        value.get("$ref")?.as_u64()
    }
    /// Tells the places of all numbers in a question apart, counted from 1. Gives back how many there are.
    pub(crate) fn count_places(value: &mut Value) -> usize {
        fn count(value: &mut Value, last: &mut u32) {
            match value {
                Value::Array(all) => all.iter_mut().for_each(|one| count(one, last)),
                Value::Object(fields) => match fields.get_mut("$ref") {
                    Some(number) => {
                        *last += 1;
                        *number = (number.as_u64().unwrap_or_default() | u64::from(*last) << 32).into();
                    }
                    None => fields.values_mut().for_each(|one| count(one, last)),
                },
                _ => {}
            }
        }
        SEEN.with_borrow_mut(HashSet::clear);
        let mut last = 0;
        count(value, &mut last);
        last as usize
    }
    pub(crate) fn places_seen() -> usize {
        SEEN.with_borrow(HashSet::len)
    }
    /// Only in an answer: whatever the core writes down for itself says everything.
    pub(super) fn number_of(place: *const ()) -> Option<u32> {
        if ANSWERING.get() { SHELF.with_borrow(|shelf| shelf.numbers.get(&place).copied()) } else { None }
    }
    /// Whether an answer is being written from now on. Gives back what it was before.
    pub(crate) fn answers(yes: bool) -> bool {
        ANSWERING.replace(yes && IN_USE.get())
    }
    pub(super) fn find<T: DeserializeOwned + 'static>(number: u64) -> Result<Arc<T>, String> {
        let (number, place) = (number as u32, (number >> 32) as u32);
        if place > 0 {
            SEEN.with_borrow_mut(|seen| seen.insert(place));
        }
        let known = SHELF.with_borrow(|shelf| {
            let kept = shelf.kept.get(&number).ok_or_else(|| format!("nothing is kept as {number}"))?;
            Ok::<_, String>(kept.read.iter().find_map(|read| read.shared.downcast_ref::<Arc<T>>()).cloned().ok_or_else(|| kept.value.clone()))
        })?;
        known.or_else(|value| {
            let read = Arc::new(T::deserialize(&value).map_err(|error| error.to_string())?);
            let place = Arc::as_ptr(&read).cast();
            SHELF.with_borrow_mut(|shelf| {
                shelf.numbers.insert(place, number);
                if let Some(kept) = shelf.kept.get_mut(&number) {
                    kept.read.push(Read { place, shared: Box::new(read.clone()) });
                }
            });
            Ok(read)
        })
    }
    /// The same with everything written out that nobody has looked up, for types that don't share what they are made of.
    pub(crate) fn written_out(value: Value) -> Value {
        if let Some(number) = number_in(&value) {
            if SEEN.with_borrow(|seen| seen.contains(&((number >> 32) as u32))) {
                return value;
            }
            return SHELF.with_borrow(|shelf| shelf.kept.get(&(number as u32)).map(|kept| kept.value.clone())).unwrap_or(value);
        }
        match value {
            Value::Array(all) => all.into_iter().map(written_out).collect(),
            Value::Object(fields) => fields.into_iter().map(|(name, value)| (name, written_out(value))).collect(),
            _ => value,
        }
    }
}
