//! What JavaScript does in its own way, so that everything built on it gives the same answers as the page always did.

#[macro_use]
pub mod re;
pub mod date;
mod host;
pub mod json;
pub mod num;
pub mod text;

pub use date::Date;
pub use num::Num;
pub use re::{Caps, Re};
