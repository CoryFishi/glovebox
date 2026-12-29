//! Things that many hands hold at once, as objects in JavaScript.

use serde::{Deserialize, Deserializer, Serialize, Serializer};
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
impl<T: Serialize> Serialize for Same<T> {
    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        self.0.serialize(to)
    }
}
impl<'de, T: Deserialize<'de>> Deserialize<'de> for Same<T> {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        T::deserialize(from).map(Self::new)
    }
}
