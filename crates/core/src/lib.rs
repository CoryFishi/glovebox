//! Everything Glovebox knows about cars, logs and papers. It runs in the page, the app and the connector, so it touches
//! neither files nor windows.

#[macro_use]
pub mod js;
#[macro_use]
pub mod bridge;

pub mod days;
pub mod format;
pub mod guard;
pub mod name;
pub mod papers;
pub mod records;
pub mod same;
pub mod versions;
pub mod vin;
pub mod words;
