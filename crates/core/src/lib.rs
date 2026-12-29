//! Everything Glovebox knows about cars, logs and papers. It runs in the page, the app and the connector, so it touches
//! neither files nor windows.

#[macro_use]
pub mod js;
#[macro_use]
pub mod bridge;

pub mod car;
pub mod care;
pub mod checks;
pub mod checkup;
pub mod clues;
pub mod codes;
pub mod compare;
pub mod copy;
pub mod costs;
pub mod days;
pub mod demo;
pub mod demo_logs;
pub mod elm;
pub mod find;
pub mod finder;
pub mod fixes;
pub mod for_claude;
pub mod format;
pub mod frames;
pub mod fuel;
pub mod guard;
pub mod job_list;
pub mod jobs;
pub mod logbook;
pub mod looks;
pub mod makes;
pub mod mileage;
pub mod models;
pub mod name;
pub mod now;
pub mod papers;
pub mod parts;
pub mod places;
pub mod pretend;
pub mod qr;
pub mod readings;
pub mod records;
pub mod report;
pub mod same;
pub mod sort;
pub mod stories;
pub mod suggestions;
pub mod symptom_list;
pub mod symptoms;
pub mod versions;
pub mod vin;
pub mod words;
pub mod zip;
