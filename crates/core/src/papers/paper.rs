//! What a paper says, before anybody compares it with the log.

use crate::{
    format::Units,
    records::{Entry, Kind, Money, Piece, filled_in, from_filled},
    same::Same,
};
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::{Map, Value};
use serde_with::skip_serializing_none;

/// One line of a paper, with its pieces from left to right.
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct RowOnPaper {
    pub page: f64,
    /// All of its text, with a tab wherever a new column begins.
    pub text: String,
    pub pieces: Vec<Piece>,
}
/// Copies are cheap, and `==` is `===`.
pub type Row = Same<RowOnPaper>;

/// Something that was read on a paper.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Said<T> {
    pub value: T,
    /// Where it stands on the paper.
    pub from: Vec<Piece>,
    /// False if it was hard to read, if something on the paper contradicts it, or if it was only concluded.
    pub sure: bool,
    /// What else it could be, the likeliest first.
    pub or: Option<Vec<T>>,
}
impl<T> Said<T> {
    pub fn new(value: T, from: Vec<Piece>, sure: bool) -> Self {
        Self { value, from, sure, or: None }
    }
}

/// What has to be known to read a paper.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct About {
    pub today: String,
    /// What a distance or a volume is in, where the paper doesn't tell.
    pub units: Units,
    /// What a price is in, where the paper doesn't tell.
    pub currency: String,
    /// Whether '3/4' is the third of April, where the paper doesn't tell.
    pub day_first: Option<bool>,
    /// The shops from the log. One of them may stand here in worse print.
    pub shops: Option<Vec<String>>,
}

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum VisitKind {
    /// Something was done to the car.
    Work,
    /// Something was bought, and nobody knows if it is in the car yet.
    Parts,
    /// A fill-up.
    Fuel,
    /// An offer, so nothing was done.
    Estimate,
    /// About something else, or it couldn't be read.
    #[default]
    Other,
}

/// What the shop wants to do next or found to be worn. It wasn't done.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Advice {
    pub text: String,
    pub job: Option<String>,
    pub from: Vec<Piece>,
}
/// The car as the paper has it.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct CarOnPaper {
    pub year: Option<String>,
    pub make: Option<String>,
    pub model: Option<String>,
    pub from: Vec<Piece>,
}

/// What a receipt, an invoice or a work order says.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Visit {
    /// Which pages it is on, counted from 0.
    pub pages: Vec<f64>,
    pub is: VisitKind,
    /// The day of the work, as '2026-12-27'.
    pub on: Option<Said<String>>,
    /// In kilometers, when the car came in.
    pub odometer: Option<Said<f64>>,
    pub shop: Option<Said<String>>,
    /// All of it, with tax.
    pub cost: Option<Said<Money>>,
    /// Ids from `jobs`.
    pub jobs: Vec<Said<String>>,
    /// Work that no job stands for, in the words of the paper.
    pub others: Vec<Said<String>>,
    /// Brands, numbers and amounts: 'Mobil 1 0W-20, 5 qt'.
    pub parts: Vec<Said<String>>,
    pub advice: Vec<Advice>,
    /// What the bought parts are for, or what the estimate offers. Nobody knows yet if it was done, so it isn't in `jobs`.
    pub meant: Option<Vec<String>>,
    /// The last four characters of the VIN.
    pub vin_end: Option<Said<String>>,
    pub car: Option<CarOnPaper>,
    /// The number of the invoice, to know another photo of it.
    pub number: Option<Said<String>>,
    pub liters: Option<Said<f64>>,
}

/// An entry as a history or a spreadsheet has it. Only work, fuel, mileage, notes, to-dos and noticed come up.
#[derive(Clone, PartialEq, Debug)]
pub struct Listed {
    /// What it says. Id, time, car, writer, papers and `auto` aren't filled in yet.
    pub filled: Entry,
    /// Which line of the file or row of the paper it is from, counted from 0. `None` in the steps before that is known.
    pub line: Option<f64>,
    /// What the file calls the car, if it says so.
    pub car: Option<String>,
    /// Fields that weren't clear.
    pub unsure: Option<Vec<String>>,
    pub written: Option<Written>,
}
impl Listed {
    pub fn new(filled: impl Into<Entry>, line: Option<f64>) -> Self {
        Self { filled: filled.into(), line, car: None, unsure: None, written: None }
    }
    pub const fn kind(&self) -> Kind {
        self.filled.kind()
    }
}

/// A line as it stands in the file, so that its owner finds it there. Only the rows of a spreadsheet have numbers.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Written {
    pub text: String,
    pub row: Option<f64>,
    /// Which one, if the file has several.
    pub sheet: Option<String>,
}

/// `Listed` as its JSON has it
#[skip_serializing_none]
#[derive(Serialize, Deserialize)]
struct ListedJson {
    kind: Kind,
    filled: Map<String, Value>,
    line: Option<f64>,
    car: Option<String>,
    unsure: Option<Vec<String>>,
    written: Option<Written>,
}
impl Serialize for Listed {
    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        let mut filled = if let Value::Object(filled) = filled_in(&self.filled) { filled } else { Map::new() };
        filled.shift_remove("by");
        let Self { line, car, unsure, written, .. } = self.clone();
        ListedJson { kind: self.kind(), filled, line, car, unsure, written }.serialize(to)
    }
}
impl<'de> Deserialize<'de> for Listed {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        let ListedJson { kind, filled, line, car, unsure, written } = ListedJson::deserialize(from)?;
        Ok(Self { filled: from_filled(kind, filled.into()).map_err(serde::de::Error::custom)?, line, car, unsure, written })
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OpenQuestion {
    Units,
    Days,
}

/// What a file says that is about many days.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Listing {
    /// The app or the service that wrote it, if it gives itself away: 'Fuelio'.
    pub from: Option<String>,
    pub entries: Vec<Listed>,
    /// Lines that say something nobody could make sense of.
    pub left: Vec<f64>,
    /// What the file doesn't tell although all of its numbers depend on it. They are read as `About` has it.
    pub open: Option<Vec<OpenQuestion>>,
}
