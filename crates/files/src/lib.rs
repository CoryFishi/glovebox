//! The Glovebox folder: one folder for each car, one file for each record, and the file of a paper next to its record. The
//! app, the connector and a sync program may read or write in there at the same moment.

pub mod files;
pub mod folder;
pub mod inbox;
pub mod papers;
pub mod records;
mod trouble;

pub use trouble::{Done, Trouble};
