//! What Glovebox remembers. Every record is one small JSON file, readable by people and by other programs. Measurements
//! are always stored in metric units.

mod schema;

use crate::sort::InOrder;
use crate::{
    days::day_of_text,
    js::{Date, text},
    same::Same,
};
use indexmap::IndexMap;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::{Map, Value};
use serde_with::skip_serializing_none;
use std::{cmp::Ordering, collections::HashSet};

/// Fields a newer Glovebox has added. They stay in the file.
pub type Extra = Map<String, Value>;

/// `version: 1`
#[derive(Clone, Copy, Default, PartialEq, Debug)]
pub struct One;
impl Serialize for One {
    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        to.serialize_u8(1)
    }
}
impl<'de> Deserialize<'de> for One {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        serde::de::IgnoredAny::deserialize(from).map(|_| Self)
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Kind {
    Car,
    CheckUp,
    Note,
    Work,
    Noticed,
    Asked,
    Fuel,
    Mileage,
    ToDo,
    Plan,
    Paper,
}
impl Kind {
    /// 'check-up'
    pub const fn name(self) -> &'static str {
        match self {
            Self::Car => "car",
            Self::CheckUp => "check-up",
            Self::Note => "note",
            Self::Work => "work",
            Self::Noticed => "noticed",
            Self::Asked => "asked",
            Self::Fuel => "fuel",
            Self::Mileage => "mileage",
            Self::ToDo => "to-do",
            Self::Plan => "plan",
            Self::Paper => "paper",
        }
    }
}

/// The word for the kind in a record, which its type says already.
macro_rules! kinds {
    ($($mark:ident: $kind:ident),*) => {
        /// `kind` in the JSON of a record. There is nothing to fill in, it comes with `Default`.
        pub mod kind {
            use super::{Kind, Serialize, Deserialize, Serializer, Deserializer};
            $(
                #[derive(Clone, Copy, Default, PartialEq, Debug)]
                pub struct $mark;
                impl Serialize for $mark {
                    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
                        to.serialize_str(Kind::$kind.name())
                    }
                }
                impl<'de> Deserialize<'de> for $mark {
                    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
                        serde::de::IgnoredAny::deserialize(from).map(|_| Self)
                    }
                }
            )*
        }
    };
}
kinds! { IsCar: Car, IsCheckUp: CheckUp, IsNote: Note, IsWork: Work, IsNoticed: Noticed, IsAsked: Asked, IsFuel: Fuel, IsMileage: Mileage, IsToDo: ToDo, IsPlan: Plan, IsPaper: Paper }

#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct CodeRecord {
    pub code: String,
    /// The computer that reported it: '7E8', or '10' on cars with long addresses.
    pub computer: String,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Sampled {
    pub average: f64,
    pub low: f64,
    pub high: f64,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Money {
    pub amount: f64,
    pub currency: String,
    #[serde(flatten)]
    pub extra: Extra,
}
impl Money {
    pub fn new(amount: f64, currency: &str) -> Self {
        Self { amount, currency: currency.into(), extra: Extra::new() }
    }
}

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Writer {
    #[default]
    Owner,
    Claude,
}

/// Glovebox filled this in from a paper by itself, and the owner hasn't looked it over yet.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Auto {
    /// Names the fields that weren't clear on the paper.
    pub unsure: Option<Vec<String>>,
    /// The owner has had a hand in it, for example with an answer, so another photo of the paper doesn't make it anew.
    pub touched: Option<bool>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// How the owner has it drawn.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Drawn {
    pub body: String,
    pub engine: String,
    pub paint: String,
    pub electric: Option<bool>,
    pub power: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CarRecord {
    #[serde(default)]
    pub version: One,
    #[serde(default)]
    pub kind: kind::IsCar,
    pub id: String,
    pub at: String,
    pub name: String,
    /// What its owner calls it, such as 'Betsy'. `name` keeps saying what it is.
    pub nickname: Option<String>,
    /// The last four characters of the VIN, enough to notice a mix-up.
    #[serialize_always]
    pub vin_end: Option<String>,
    pub pretend: Option<bool>,
    pub looks: Option<Drawn>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// `None` means the car didn't answer the question, which is not the same as "no codes".
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Codes {
    pub stored: Option<Vec<CodeRecord>>,
    pub pending: Option<Vec<CodeRecord>>,
    pub permanent: Option<Vec<CodeRecord>>,
    #[serde(flatten)]
    pub extra: Extra,
}
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CodeList {
    Stored,
    Pending,
    Permanent,
}
impl Codes {
    pub fn list(&self, list: CodeList) -> Option<&[CodeRecord]> {
        match list {
            CodeList::Stored => self.stored.as_deref(),
            CodeList::Pending => self.pending.as_deref(),
            CodeList::Permanent => self.permanent.as_deref(),
        }
    }
}

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Standard {
    #[default]
    Classic,
    Newer,
}
#[derive(Clone, Copy, Default, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EngineState {
    Off,
    Idling,
    Running,
    Driving,
    #[serde(rename = "on and off")]
    OnAndOff,
    #[default]
    Unknown,
}
/// What the engine was doing when a code was stored.
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct FreezeFrame {
    pub code: String,
    pub readings: IndexMap<String, f64>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// Every `None` in here is written as `null`: the car didn't say.
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckUp {
    #[serde(default)]
    pub version: One,
    #[serde(default)]
    pub kind: kind::IsCheckUp,
    pub id: String,
    pub at: String,
    pub car: String,
    pub pretend: bool,
    pub vin_end: Option<String>,
    pub adapter: String,
    pub protocol: String,
    pub standard: Standard,
    /// Software numbers of the car's computers. They change when a shop updates one.
    pub software: Vec<String>,
    pub warning_light: Option<bool>,
    /// How many codes the car says it has stored, to catch any that got lost on the way.
    pub code_count: Option<f64>,
    pub codes: Codes,
    pub freeze_frame: Option<FreezeFrame>,
    /// The car's self-tests: true is finished, false still has to run.
    pub self_tests: Option<IndexMap<String, bool>>,
    pub engine: EngineState,
    pub warm: Option<bool>,
    pub readings: IndexMap<String, Sampled>,
    /// The conversation with the car, so a bug can be found later. The VIN is left out.
    pub log: Vec<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DoneBy {
    #[default]
    Owner,
    Shop,
}
#[derive(Clone, Copy, Default, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum HowOver {
    #[default]
    #[serde(rename = "fixed")]
    Fixed,
    #[serde(rename = "went away")]
    WentAway,
}
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Over {
    pub on: String,
    pub how: HowOver,
    pub text: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}
/// A day, a mileage or both. Whichever comes first.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Due {
    pub on: Option<String>,
    /// In kilometers.
    pub odometer: Option<f64>,
    #[serde(flatten)]
    pub extra: Extra,
}
/// It stands on the shopping list.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Buy {
    /// An id from `finder/supplies`.
    pub supply: Option<String>,
    /// What the store has to be asked for ('ACDelco PF47') and, once it is bought, what the receipt calls it.
    pub fits: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Every {
    pub km: Option<f64>,
    pub months: Option<f64>,
    #[serde(flatten)]
    pub extra: Extra,
}
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct JobPlan {
    /// This car doesn't need it.
    pub off: Option<bool>,
    /// Nobody knows when it was last done, so it is due until the log says otherwise.
    pub unknown: Option<bool>,
    pub every: Option<Every>,
    #[serde(flatten)]
    pub extra: Extra,
}
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct Checked {
    /// The last day something was added.
    pub on: String,
    pub fine: Vec<String>,
    #[serde(flatten)]
    pub extra: Extra,
}
#[derive(Clone, Copy, Default, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Use {
    #[default]
    Normal,
    /// What manuals call severe: short trips, towing, dust, mountains or heavy city traffic.
    Hard,
}

/// A record about one car. `logged` adds what all entries of the logbook share.
macro_rules! record {
    ($(#[$about:meta])* $name:ident is $kind:ident { $($(#[$note:meta])* pub $field:ident: $type:ty,)* }) => {
        #[skip_serializing_none]
        #[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
        #[serde(rename_all = "camelCase")]
        $(#[$about])*
        pub struct $name {
            #[serde(default)]
            pub version: One,
            #[serde(default)]
            pub kind: kind::$kind,
            pub id: String,
            /// When it was last changed.
            pub at: String,
            pub car: String,
            $($(#[$note])* pub $field: $type,)*
            #[serde(flatten)]
            pub extra: Extra,
        }
    };
    (logged $(#[$about:meta])* $name:ident is $kind:ident { $($(#[$note:meta])* pub $field:ident: $type:ty,)* }) => {
        record! { $(#[$about])* $name is $kind {
            pub by: Writer,
            /// The day it happened: '2026-12-27', or only '2026-12' or '2026'.
            pub on: String,
            $($(#[$note])* pub $field: $type,)*
            /// Ids of the papers behind it: the receipt, the invoice, a photo.
            pub papers: Option<Vec<String>>,
            pub auto: Option<Auto>,
        } }
    };
}

record! {
    Note is IsNote {
        pub by: Writer,
        pub text: String,
        /// Only in a note that was changed later or came from a paper. Without it, `at` says it.
        pub on: Option<String>,
        pub papers: Option<Vec<String>>,
        pub auto: Option<Auto>,
    }
}
record! {
    logged
    /// Something that was done to the car.
    Work is IsWork {
        pub odometer: Option<f64>,
        /// Ids from `jobs`. Unknown ones are kept, because a newer version may have added them.
        pub jobs: Vec<String>,
        /// In the owner's words, for what no job stands for or to say it more exactly.
        pub title: Option<String>,
        /// Ids from `places`, for what no job stands for.
        pub places: Option<Vec<String>>,
        pub done_by: Option<DoneBy>,
        pub shop: Option<String>,
        pub cost: Option<Money>,
        /// 'Mobil 1 5W-30, filter PF47'
        pub parts: Option<String>,
        pub text: Option<String>,
        /// Ids of the `noticed` entries it took care of.
        pub fixes: Option<Vec<String>>,
    }
}
record! {
    logged
    /// Something the owner heard, saw, smelled or felt.
    NoticedEntry is IsNoticed {
        pub odometer: Option<f64>,
        /// Id from `symptoms`.
        pub symptom: Option<String>,
        pub places: Option<Vec<String>>,
        pub text: Option<String>,
        /// Causes that were checked and are not it, in the words of `symptoms`.
        pub ruled_out: Option<Vec<String>>,
        /// Missing for as long as it goes on.
        pub over: Option<Over>,
    }
}
record! {
    logged
    /// The car's own display asked for service.
    Asked is IsAsked {
        pub odometer: Option<f64>,
        /// What it showed, in the codes of the car's model: 'A' and '1', or 'oil'.
        pub codes: Vec<String>,
        /// The owner says it is taken care of. Without it, the work in the log decides.
        pub over: Option<String>,
    }
}
record! {
    logged
    Fuel is IsFuel {
        pub odometer: Option<f64>,
        pub liters: f64,
        /// Up to the top. Only from one full tank to the next can the fuel economy be told.
        pub full: bool,
        pub cost: Option<Money>,
        pub text: Option<String>,
    }
}
record! {
    logged
    Mileage is IsMileage {
        /// In kilometers.
        pub odometer: f64,
    }
}
record! {
    Todo is IsToDo {
        pub by: Writer,
        pub text: String,
        /// Id from `jobs`.
        pub job: Option<String>,
        pub due: Option<Due>,
        pub done: Option<String>,
        pub buy: Option<Buy>,
        pub papers: Option<Vec<String>>,
        pub auto: Option<Auto>,
    }
}
record! {
    /// What the owner told about the car and its care. One per car.
    Plan is IsPlan {
        /// Id of an engine in the car's model, for models that came with several.
        pub engine: Option<String>,
        #[serde(rename = "use")]
        pub use_: Option<Use>,
        /// Since when the car is on the road. Its model year counts if this is missing.
        pub since: Option<String>,
        /// By id from `jobs`.
        pub jobs: Option<IndexMap<String, JobPlan>>,
        /// Suggestions the owner doesn't want to see for now, by their id.
        pub later: Option<IndexMap<String, Due>>,
        /// What was checked and is not the cause of a fault the car reports, by the id of the problem.
        pub checked: Option<IndexMap<String, Checked>>,
    }
}
record! {
    /// A receipt, an invoice or another file about the car. The file itself lies next to this record, see `paper_path`.
    /// What it says about the car is in entries of their own, which name it in `papers`.
    Paper is IsPaper {
        pub by: Writer,
        /// What the file was called before.
        pub name: Option<String>,
        /// 'image/webp', 'application/pdf' or 'text/csv'. Any words are let through, for what a later version may keep.
        #[serde(rename = "type")]
        pub type_: String,
        /// The start of the SHA-256 of the file as it came in, to know it again. A photo is kept smaller than it came.
        pub hash: String,
        pub pages: Option<f64>,
        /// How far each page has to be turned clockwise to stand upright: 0, 90, 180 or 270. Missing if they all do.
        pub turned: Option<Vec<f64>>,
        /// Missing if nobody has tried to read it, and empty if nothing could be read. One line for each piece, see `papers/pieces`.
        pub read: Option<Vec<String>>,
        /// Its first page very small, as a data address.
        pub preview: Option<String>,
        /// The owner wants it kept although no entry belongs to it.
        pub kept: Option<bool>,
        /// Id of the paper with the first page, if every page of an invoice has a photo of its own, or if one page has several.
        pub with: Option<String>,
        /// Its owner has taken it apart from another one, so the number on it doesn't tell its entry.
        pub apart: Option<bool>,
        /// Only for a file with several receipts in it. Where those begin that nobody has made an entry from yet: the page,
        /// counted from 0, and after the point how many others come before it on that page. `[0, 0.1, 2]` are two on the
        /// first page and one on the third. Other entries can name the paper already.
        pub open: Option<Vec<f64>>,
    }
}

/// `None` in place of `undefined` is left out, and so are the words of a type the JSON has no room for.
fn of_kind<E: serde::de::Error>(value: &Value) -> Result<Kind, E> {
    Kind::deserialize(value.get("kind").unwrap_or(&Value::Null)).map_err(E::custom)
}

/// Everything that happened to a car or is planned for it. Copies are cheap.
#[derive(Clone, PartialEq, Debug, Serialize)]
#[serde(untagged)]
pub enum Entry {
    CheckUp(Same<CheckUp>),
    Note(Same<Note>),
    Work(Same<Work>),
    Noticed(Same<NoticedEntry>),
    Asked(Same<Asked>),
    Fuel(Same<Fuel>),
    Mileage(Same<Mileage>),
    Todo(Same<Todo>),
    Plan(Same<Plan>),
}

/// Any record. Copies are cheap.
#[derive(Clone, PartialEq, Debug, Serialize)]
#[serde(untagged)]
pub enum GloveboxRecord {
    Car(Same<CarRecord>),
    Paper(Same<Paper>),
    Entry(Entry),
}

impl<'de> Deserialize<'de> for Entry {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        use serde::de::Error;
        // Always from a reference, as in `bridge.rs`.
        let value = &Value::deserialize(from)?;
        match of_kind(value)? {
            Kind::CheckUp => Same::deserialize(value).map(Self::CheckUp),
            Kind::Note => Same::deserialize(value).map(Self::Note),
            Kind::Work => Same::deserialize(value).map(Self::Work),
            Kind::Noticed => Same::deserialize(value).map(Self::Noticed),
            Kind::Asked => Same::deserialize(value).map(Self::Asked),
            Kind::Fuel => Same::deserialize(value).map(Self::Fuel),
            Kind::Mileage => Same::deserialize(value).map(Self::Mileage),
            Kind::ToDo => Same::deserialize(value).map(Self::Todo),
            Kind::Plan => Same::deserialize(value).map(Self::Plan),
            Kind::Car | Kind::Paper => return Err(D::Error::custom("this is no entry")),
        }
        .map_err(D::Error::custom)
    }
}
impl<'de> Deserialize<'de> for GloveboxRecord {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        use serde::de::Error;
        let value = &Value::deserialize(from)?;
        match of_kind(value)? {
            Kind::Car => Same::deserialize(value).map(Self::Car),
            Kind::Paper => Same::deserialize(value).map(Self::Paper),
            _ => Entry::deserialize(value).map(Self::Entry),
        }
        .map_err(D::Error::custom)
    }
}

/// Does the same with whatever kind of entry it is.
macro_rules! with_entry {
    ($entry:expr, $one:ident => $what:expr) => {
        match $entry {
            Entry::CheckUp($one) => $what,
            Entry::Note($one) => $what,
            Entry::Work($one) => $what,
            Entry::Noticed($one) => $what,
            Entry::Asked($one) => $what,
            Entry::Fuel($one) => $what,
            Entry::Mileage($one) => $what,
            Entry::Todo($one) => $what,
            Entry::Plan($one) => $what,
        }
    };
}

impl Entry {
    pub const fn kind(&self) -> Kind {
        match self {
            Self::CheckUp(_) => Kind::CheckUp,
            Self::Note(_) => Kind::Note,
            Self::Work(_) => Kind::Work,
            Self::Noticed(_) => Kind::Noticed,
            Self::Asked(_) => Kind::Asked,
            Self::Fuel(_) => Kind::Fuel,
            Self::Mileage(_) => Kind::Mileage,
            Self::Todo(_) => Kind::ToDo,
            Self::Plan(_) => Kind::Plan,
        }
    }
    pub fn id(&self) -> &str {
        with_entry!(self, one => &one.id)
    }
    pub fn at(&self) -> &str {
        with_entry!(self, one => &one.at)
    }
    pub fn car(&self) -> &str {
        with_entry!(self, one => &one.car)
    }
    /// Check-ups and plans have none.
    pub fn by(&self) -> Option<Writer> {
        match self {
            Self::CheckUp(_) | Self::Plan(_) => None,
            Self::Note(one) => Some(one.by),
            Self::Work(one) => Some(one.by),
            Self::Noticed(one) => Some(one.by),
            Self::Asked(one) => Some(one.by),
            Self::Fuel(one) => Some(one.by),
            Self::Mileage(one) => Some(one.by),
            Self::Todo(one) => Some(one.by),
        }
    }
    /// The field `on` as it is. `happened_on` says the day of every entry.
    pub fn on(&self) -> Option<&str> {
        match self {
            Self::Note(one) => one.on.as_deref(),
            Self::Work(one) => Some(&one.on),
            Self::Noticed(one) => Some(&one.on),
            Self::Asked(one) => Some(&one.on),
            Self::Fuel(one) => Some(&one.on),
            Self::Mileage(one) => Some(&one.on),
            Self::CheckUp(_) | Self::Todo(_) | Self::Plan(_) => None,
        }
    }
    /// In kilometers.
    pub fn odometer(&self) -> Option<f64> {
        match self {
            Self::Work(one) => one.odometer,
            Self::Noticed(one) => one.odometer,
            Self::Asked(one) => one.odometer,
            Self::Fuel(one) => one.odometer,
            Self::Mileage(one) => Some(one.odometer),
            Self::CheckUp(_) | Self::Note(_) | Self::Todo(_) | Self::Plan(_) => None,
        }
    }
    pub fn text(&self) -> Option<&str> {
        match self {
            Self::Note(one) => Some(&one.text),
            Self::Todo(one) => Some(&one.text),
            Self::Work(one) => one.text.as_deref(),
            Self::Noticed(one) => one.text.as_deref(),
            Self::Fuel(one) => one.text.as_deref(),
            Self::CheckUp(_) | Self::Asked(_) | Self::Mileage(_) | Self::Plan(_) => None,
        }
    }
    pub fn cost(&self) -> Option<&Money> {
        match self {
            Self::Work(one) => one.cost.as_ref(),
            Self::Fuel(one) => one.cost.as_ref(),
            _ => None,
        }
    }
    /// The field `papers` as it is. `papers_in` is empty where this is missing.
    pub fn papers(&self) -> Option<&[String]> {
        match self {
            Self::Note(one) => one.papers.as_deref(),
            Self::Work(one) => one.papers.as_deref(),
            Self::Noticed(one) => one.papers.as_deref(),
            Self::Asked(one) => one.papers.as_deref(),
            Self::Fuel(one) => one.papers.as_deref(),
            Self::Mileage(one) => one.papers.as_deref(),
            Self::Todo(one) => one.papers.as_deref(),
            Self::CheckUp(_) | Self::Plan(_) => None,
        }
    }
    pub fn auto(&self) -> Option<&Auto> {
        match self {
            Self::Note(one) => one.auto.as_ref(),
            Self::Work(one) => one.auto.as_ref(),
            Self::Noticed(one) => one.auto.as_ref(),
            Self::Asked(one) => one.auto.as_ref(),
            Self::Fuel(one) => one.auto.as_ref(),
            Self::Mileage(one) => one.auto.as_ref(),
            Self::Todo(one) => one.auto.as_ref(),
            Self::CheckUp(_) | Self::Plan(_) => None,
        }
    }
    /// The same with other papers. Check-ups and plans have none and stay as they are.
    #[must_use]
    pub fn with_papers(&self, papers: Option<Vec<String>>) -> Self {
        match self {
            Self::Note(one) => Self::Note(one.with(|one| one.papers = papers)),
            Self::Work(one) => Self::Work(one.with(|one| one.papers = papers)),
            Self::Noticed(one) => Self::Noticed(one.with(|one| one.papers = papers)),
            Self::Asked(one) => Self::Asked(one.with(|one| one.papers = papers)),
            Self::Fuel(one) => Self::Fuel(one.with(|one| one.papers = papers)),
            Self::Mileage(one) => Self::Mileage(one.with(|one| one.papers = papers)),
            Self::Todo(one) => Self::Todo(one.with(|one| one.papers = papers)),
            Self::CheckUp(_) | Self::Plan(_) => self.clone(),
        }
    }
    #[must_use]
    pub fn with_auto(&self, auto: Option<Auto>) -> Self {
        match self {
            Self::Note(one) => Self::Note(one.with(|one| one.auto = auto)),
            Self::Work(one) => Self::Work(one.with(|one| one.auto = auto)),
            Self::Noticed(one) => Self::Noticed(one.with(|one| one.auto = auto)),
            Self::Asked(one) => Self::Asked(one.with(|one| one.auto = auto)),
            Self::Fuel(one) => Self::Fuel(one.with(|one| one.auto = auto)),
            Self::Mileage(one) => Self::Mileage(one.with(|one| one.auto = auto)),
            Self::Todo(one) => Self::Todo(one.with(|one| one.auto = auto)),
            Self::CheckUp(_) | Self::Plan(_) => self.clone(),
        }
    }
    /// The same under another id, time or car.
    #[must_use]
    pub fn stamped(&self, id: &str, at: &str, car: &str) -> Self {
        macro_rules! stamped {
            ($($kind:ident),*) => {
                match self {
                    $(Self::$kind(one) => Self::$kind(one.with(|one| (one.id, one.at, one.car) = (id.into(), at.into(), car.into()))),)*
                }
            };
        }
        stamped!(CheckUp, Note, Work, Noticed, Asked, Fuel, Mileage, Todo, Plan)
    }
}

impl GloveboxRecord {
    pub const fn kind(&self) -> Kind {
        match self {
            Self::Car(_) => Kind::Car,
            Self::Paper(_) => Kind::Paper,
            Self::Entry(entry) => entry.kind(),
        }
    }
    pub fn id(&self) -> &str {
        match self {
            Self::Car(one) => &one.id,
            Self::Paper(one) => &one.id,
            Self::Entry(entry) => entry.id(),
        }
    }
    pub fn at(&self) -> &str {
        match self {
            Self::Car(one) => &one.at,
            Self::Paper(one) => &one.at,
            Self::Entry(entry) => entry.at(),
        }
    }
    /// The car it is about. The record of a car itself has none.
    pub fn car(&self) -> Option<&str> {
        match self {
            Self::Car(_) => None,
            Self::Paper(one) => Some(&one.car),
            Self::Entry(entry) => Some(entry.car()),
        }
    }
    pub fn entry(&self) -> Option<&Entry> {
        if let Self::Entry(entry) = self { Some(entry) } else { None }
    }
}

/// What every kind of record can be asked for, so that `only`, `changed` and `new_entry` work with all of them.
pub trait Kept: Clone + Serialize {
    const KIND: Kind;
    fn from_record(record: &GloveboxRecord) -> Option<&Same<Self>>;
    fn from_entry(entry: &Entry) -> Option<&Same<Self>>;
    fn into_record(self) -> GloveboxRecord;
    fn id(&self) -> &str;
    fn at(&self) -> &str;
    fn stamp(&mut self, id: String, at: String, car: &str);
    fn set_at(&mut self, at: String);
}
macro_rules! kept {
    ($($type:ident in $variant:ident is $kind:ident),*) => {
        $(
            impl Kept for $type {
                const KIND: Kind = Kind::$kind;
                fn from_record(record: &GloveboxRecord) -> Option<&Same<Self>> {
                    record.entry().and_then(Self::from_entry)
                }
                fn from_entry(entry: &Entry) -> Option<&Same<Self>> {
                    if let Entry::$variant(one) = entry { Some(one) } else { None }
                }
                fn into_record(self) -> GloveboxRecord {
                    GloveboxRecord::Entry(Entry::$variant(self.into()))
                }
                fn id(&self) -> &str { &self.id }
                fn at(&self) -> &str { &self.at }
                fn stamp(&mut self, id: String, at: String, car: &str) {
                    (self.id, self.at, self.car) = (id, at, car.into());
                }
                fn set_at(&mut self, at: String) { self.at = at; }
            }
            impl From<$type> for Entry {
                fn from(one: $type) -> Self { Self::$variant(one.into()) }
            }
            impl From<Same<$type>> for Entry {
                fn from(one: Same<$type>) -> Self { Self::$variant(one) }
            }
            impl From<$type> for GloveboxRecord {
                fn from(one: $type) -> Self { Self::Entry(one.into()) }
            }
            impl From<Same<$type>> for GloveboxRecord {
                fn from(one: Same<$type>) -> Self { Self::Entry(one.into()) }
            }
        )*
    };
}
kept!(CheckUp in CheckUp is CheckUp, Note in Note is Note, Work in Work is Work, NoticedEntry in Noticed is Noticed, Asked in Asked is Asked, Fuel in Fuel is Fuel, Mileage in Mileage is Mileage, Todo in Todo is ToDo, Plan in Plan is Plan);
impl Kept for CarRecord {
    const KIND: Kind = Kind::Car;
    fn from_record(record: &GloveboxRecord) -> Option<&Same<Self>> {
        if let GloveboxRecord::Car(one) = record { Some(one) } else { None }
    }
    fn from_entry(_: &Entry) -> Option<&Same<Self>> {
        None
    }
    fn into_record(self) -> GloveboxRecord {
        GloveboxRecord::Car(self.into())
    }
    fn id(&self) -> &str {
        &self.id
    }
    fn at(&self) -> &str {
        &self.at
    }
    fn stamp(&mut self, id: String, at: String, _: &str) {
        (self.id, self.at) = (id, at);
    }
    fn set_at(&mut self, at: String) {
        self.at = at;
    }
}
impl Kept for Paper {
    const KIND: Kind = Kind::Paper;
    fn from_record(record: &GloveboxRecord) -> Option<&Same<Self>> {
        if let GloveboxRecord::Paper(one) = record { Some(one) } else { None }
    }
    fn from_entry(_: &Entry) -> Option<&Same<Self>> {
        None
    }
    fn into_record(self) -> GloveboxRecord {
        GloveboxRecord::Paper(self.into())
    }
    fn id(&self) -> &str {
        &self.id
    }
    fn at(&self) -> &str {
        &self.at
    }
    fn stamp(&mut self, id: String, at: String, car: &str) {
        (self.id, self.at, self.car) = (id, at, car.into());
    }
    fn set_at(&mut self, at: String) {
        self.at = at;
    }
}
impl From<Same<CarRecord>> for GloveboxRecord {
    fn from(one: Same<CarRecord>) -> Self {
        Self::Car(one)
    }
}
impl From<Same<Paper>> for GloveboxRecord {
    fn from(one: Same<Paper>) -> Self {
        Self::Paper(one)
    }
}
impl From<Entry> for GloveboxRecord {
    fn from(one: Entry) -> Self {
        Self::Entry(one)
    }
}

/// Some words that stand together on a paper. Their box is in shares of the upright page, from its top left corner.
#[skip_serializing_none]
#[derive(Clone, Default, PartialEq, Debug, Serialize, Deserialize)]
pub struct PieceOnPaper {
    pub text: String,
    /// Counted from 0.
    pub page: f64,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    /// How sure the text recognition was, from 0 to 1. Missing where the words were in the file.
    pub sure: Option<f64>,
}
/// Copies are cheap, and `==` is `===`.
pub type Piece = Same<PieceOnPaper>;

/// '2008 Pontiac Torrent' becomes '2008-pontiac-torrent', the same on every device.
pub fn car_id(name: &str) -> String {
    let id = re!("[^a-z0-9]+", "g").replace(&text::without_accents_or_forms(name).to_lowercase(), "-").trim_matches('-').to_owned();
    let id = text::slice(&id, 0, Some(60));
    if is_inbox(id) {
        format!("{id}-car")
    } else if id.is_empty() {
        "car".into()
    } else {
        id.into()
    }
}

fn stamp(at: Date) -> String {
    re!("[-:]", "g").replace(&re!(r"\.\d+").replace(&at.iso(), ""), "").into()
}

pub fn new_car(name: &str, at: Option<Date>) -> CarRecord {
    CarRecord { id: car_id(name), at: at.unwrap_or_else(Date::now).iso(), name: text::trim(name).into(), ..CarRecord::default() }
}
pub fn new_note(car: &str, text: &str, by: Writer, at: Option<Date>) -> Note {
    new_entry(car, Note { text: text::trim(text).into(), by, ..Note::default() }, at)
}

/// Fills in what follows from the car and the moment. Two entries of one kind need different seconds, or they would share an
/// id. `free_moment` finds one. It makes papers too.
pub fn new_entry<K: Kept>(car: &str, mut filled: K, at: Option<Date>) -> K {
    let at = at.unwrap_or_else(Date::now);
    filled.stamp(record_id(car, K::KIND, at), at.iso(), car);
    filled
}
/// The same for an entry of any kind.
pub fn new_entry_of(car: &str, filled: &Entry, at: Option<Date>) -> Entry {
    let at = at.unwrap_or_else(Date::now);
    filled.stamped(&record_id(car, filled.kind(), at), &at.iso(), car)
}

/// The first moment from `at` on, in steps of so many seconds, that no record of this kind has taken yet.
pub fn free_moment<'a>(ids: impl IntoIterator<Item = &'a str>, kind: Kind, car: &str, at: Option<Date>, step: i64) -> Date {
    let mut free = at.unwrap_or_else(Date::now);
    if kind == Kind::Plan {
        return free;
    }
    let taken: HashSet<&str> = ids.into_iter().collect();
    while taken.contains(record_id(car, kind, free).as_str()) {
        free.0 += step * 1000;
    }
    free
}

/// The moment of a change. It always counts as newer than what was there, even if a clock runs behind.
fn moment_after(was: &str, at: Option<Date>) -> Date {
    let at = at.unwrap_or_else(Date::now);
    Date::parse(was).map_or(at, |was| Date(at.0.max(was.0 + 1)))
}
/// The same record with other content.
pub fn changed<R: Kept>(record: &R, change: impl FnOnce(&mut R), at: Option<Date>) -> R {
    let mut one = record.clone();
    let at = moment_after(record.at(), at);
    change(&mut one);
    one.set_at(at.iso());
    one
}
/// The same for an entry of any kind, whose content `change` has replaced.
pub fn changed_entry(entry: &Entry, change: impl FnOnce(Entry) -> Entry, at: Option<Date>) -> Entry {
    let at = moment_after(entry.at(), at).iso();
    change(entry.clone()).stamped(entry.id(), &at, entry.car())
}

/// When it came in. `at` moves on with every change.
pub fn came_in(id: &str) -> Option<Date> {
    Date::parse(&re!(r"^.*\/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z-.*$").replace(id, "$1-$2-$3T$4:$5:$6Z"))
}

pub fn record_id(car: &str, kind: Kind, at: Date) -> String {
    if kind == Kind::Plan { format!("{car}/plan") } else { format!("{car}/{}-{}", stamp(at), kind.name()) }
}

/// Papers go in here, next to the cars, until Glovebox has filed them. Scanners and phones may put them there by themselves.
pub const INBOX: &str = "Inbox";
/// Files of papers that were deleted, so that it can be taken back. The desktop app empties it into the Recycle Bin.
pub const REMOVED: &str = ".removed";
/// Windows takes 'inbox' and 'Inbox' for the same folder.
pub fn is_inbox(name: &str) -> bool {
    name.to_lowercase() == "inbox"
}
/// What other programs put down for a moment, and what Windows hides.
pub fn is_passing(name: &str) -> bool {
    re!(r"^(\.|~|thumbs\.db$|desktop\.ini$)|\.(tmp|part|partial|crdownload|download|lnk)$", "i").test(name)
}
/// Whether a folder next to the cars can be one of them.
pub fn is_car_folder(name: &str) -> bool {
    !name.starts_with('.') && !is_inbox(name)
}

/// Where a record lives inside the Glovebox folder.
pub fn file_path(id: &str) -> (String, String) {
    let mut parts = id.split('/');
    let folder = safe(parts.next().unwrap_or("car"));
    (folder, format!("{}.json", safe(parts.next().unwrap_or("car"))))
}

const ENDINGS: &[(&str, &str)] = &[
    ("image/jpeg", "jpg"),
    ("image/png", "png"),
    ("image/webp", "webp"),
    ("application/pdf", "pdf"),
    ("text/csv", "csv"),
    ("text/plain", "txt"),
    ("text/html", "html"),
    ("message/rfc822", "eml"),
    ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"),
];

/// Where the file of a paper lives inside the Glovebox folder: next to its record.
pub fn paper_path(id: &str, type_: &str) -> (String, String) {
    let (folder, file) = file_path(id);
    let file = besides(&file, type_);
    (folder, file)
}
/// The file of a paper whose record is in this one.
pub fn besides(record: &str, type_: &str) -> String {
    let ending = ENDINGS.iter().find(|(known, _)| *known == type_).map_or("bin", |(_, ending)| ending);
    record.strip_suffix("json").map_or_else(|| record.to_owned(), |front| format!("{front}{ending}"))
}

/// Whether a file is one of Glovebox's own, or what a sync program made of one: 'plan (conflicted copy).json'.
pub fn is_record_file(name: &str) -> bool {
    re!(r"^(car|plan|\d{8}T\d{6}Z-[a-z-]+)\b.*\.json$").test(name)
}

fn safe(part: &str) -> String {
    if part.is_empty() {
        return "car".into();
    }
    part.encode_utf16().take(80).map(|unit| u8::try_from(unit).ok().filter(u8::is_ascii_alphanumeric).map_or('-', char::from)).collect()
}

#[test]
fn file_names_keep_one_dash_per_unit() {
    assert_eq!(file_path("🚗/😀x"), ("--".into(), "--x.json".into()));
    assert_eq!(safe(&format!("{}😀", "a".repeat(79))), format!("{}-", "a".repeat(79)));
}

#[test]
fn changing_a_record_with_a_bad_time_fails() {
    let mut args = crate::bridge::Given::new(vec![serde_json::json!({"at":"bad"}), serde_json::json!({}), serde_json::json!({"$date":0})]);
    assert_eq!(call("changed", &mut args), Some(Err("Invalid time value".into())));
}

#[test]
fn inherited_names_do_not_count_as_new_fields() {
    let car = serde_json::json!({"id":"blue","at":"2026-01-01T00:00:00.000Z","version":1,"kind":"car","name":"Blue","vinEnd":null,"constructor":1,"toString":2,"future":null});
    assert_eq!(serde_json::to_value(parse_record(car.clone())).ok(), Some(car.clone()));
    let mut args = crate::bridge::Given::new(vec![car]);
    assert_eq!(call("unknownIn", &mut args), Some(Ok(serde_json::json!({"future":null}))));
}

#[test]
fn a_number_on_its_own_can_also_be_a_date() {
    assert_eq!(came_in("0"), Date::parse("2000-01-01T00:00"));
    assert_eq!(came_in("1"), Date::parse("2001-01-01T00:00"));
    assert_eq!(came_in("13"), None);
    assert_eq!(came_in("99"), Date::parse("1999-01-01T00:00"));
}

/// `None` if it isn't a record. What a newer Glovebox has added to one stays in it, because the next change here would take it
/// out of the file.
pub fn parse_record(json: Value) -> Option<GloveboxRecord> {
    if schema::is_record(&json) { GloveboxRecord::deserialize(&json).ok() } else { None }
}

/// What a newer Glovebox has added to a record. Whoever puts the record together anew has to take it along.
pub fn unknown_in(record: &GloveboxRecord) -> &Extra {
    match record {
        GloveboxRecord::Car(one) => &one.extra,
        GloveboxRecord::Paper(one) => &one.extra,
        GloveboxRecord::Entry(entry) => with_entry!(entry, one => &one.extra),
    }
}

/// Adds records to others. The same record from two devices counts once. If the two differ, the newer one wins.
pub fn merge(mine: Vec<GloveboxRecord>, theirs: Vec<GloveboxRecord>) -> Vec<GloveboxRecord> {
    let mut all: IndexMap<String, GloveboxRecord> = mine.into_iter().map(|record| (record.id().to_owned(), record)).collect();
    for record in theirs {
        if all.get(record.id()).is_none_or(|known| record.at() > known.at()) {
            all.insert(record.id().to_owned(), record);
        }
    }
    all.into_values().collect()
}

pub fn is_real(record: &GloveboxRecord) -> bool {
    match record {
        GloveboxRecord::Car(car) => car.pretend != Some(true),
        GloveboxRecord::Entry(Entry::CheckUp(check_up)) => !check_up.pretend,
        _ => true,
    }
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Owner {
    pub fits: bool,
    pub other: Option<Same<CarRecord>>,
}
/// Whether a check-up fits the car it was started for. It is easy to be on the wrong car's page, and the end of the VIN gives
/// that away.
pub fn owner_of(vin_end: Option<&str>, car: &CarRecord, cars: &[Same<CarRecord>]) -> Owner {
    let Some(vin_end) = vin_end else { return Owner { fits: true, other: None } };
    let other = cars.iter().find(|one| one.id != car.id && one.vin_end.as_deref() == Some(vin_end)).cloned();
    Owner { fits: other.is_none() && car.vin_end.as_deref().is_none_or(|known| known == vin_end), other }
}

/// The day an entry is about: '2026-12-27', or less if the owner knew no more.
pub fn happened_on(entry: &Entry) -> String {
    let said = match entry {
        Entry::Todo(todo) => todo.done.as_deref(),
        _ => entry.on(),
    };
    said.filter(|day| !day.is_empty()).map_or_else(|| day_of_text(entry.at()), str::to_owned)
}

/// Of two entries from one day, the one that was made later comes first.
fn newest_first((day, a): &(String, Entry), (other, b): &(String, Entry)) -> Ordering {
    text::locale_compare(other, day).then_with(|| text::locale_compare(b.id(), a.id()))
}

pub fn cars_in(records: &[GloveboxRecord]) -> Vec<Same<CarRecord>> {
    let mut cars = only::<CarRecord>(records);
    cars.order_by(|a, b| text::locale_compare(&a.name, &b.name));
    cars
}
/// Everything about one car, newest first.
pub fn entries_of(records: &[GloveboxRecord], car: &str) -> Vec<Entry> {
    let mut entries: Vec<(String, Entry)> =
        records.iter().filter_map(GloveboxRecord::entry).filter(|entry| entry.car() == car).map(|entry| (happened_on(entry), entry.clone())).collect();
    entries.order_by(newest_first);
    entries.into_iter().map(|(_, entry)| entry).collect()
}
/// The papers of one car, the last one that came in first.
pub fn papers_of(records: &[GloveboxRecord], car: &str) -> Vec<Same<Paper>> {
    let mut papers: Vec<_> = only::<Paper>(records).into_iter().filter(|paper| paper.car == car).collect();
    papers.order_by(|a, b| text::locale_compare(&b.id, &a.id));
    papers
}
/// Ids of the papers an entry came from.
pub fn papers_in(entry: &Entry) -> &[String] {
    entry.papers().unwrap_or_default()
}

/// Where `only` can look: in records and in entries.
pub trait Holds {
    fn get<K: Kept>(&self) -> Option<&Same<K>>;
}
impl Holds for GloveboxRecord {
    fn get<K: Kept>(&self) -> Option<&Same<K>> {
        K::from_record(self)
    }
}
impl Holds for Entry {
    fn get<K: Kept>(&self) -> Option<&Same<K>> {
        K::from_entry(self)
    }
}
/// The records of one kind, in the order they came in: `only::<Work>(&entries)`
pub fn only<K: Kept>(records: &[impl Holds]) -> Vec<Same<K>> {
    records.iter().filter_map(Holds::get).cloned().collect()
}
pub fn check_ups_of(records: &[GloveboxRecord], car: &str) -> Vec<Same<CheckUp>> {
    only(&entries_of(records, car))
}
pub fn notes_of(records: &[GloveboxRecord], car: &str) -> Vec<Same<Note>> {
    only(&entries_of(records, car))
}

/// The JSON of an entry with nothing in it but what somebody filled in, as `Filled` in TypeScript.
pub fn filled_in(entry: &Entry) -> Value {
    let mut value = serde_json::to_value(entry).unwrap_or_default();
    if let Value::Object(fields) = &mut value {
        for name in ["version", "kind", "id", "at", "car"] {
            fields.shift_remove(name);
        }
    }
    value
}
/// The way back: an entry of this kind, which `new_entry_of` can give an id. Where it has no `by`, it is the owner's.
pub fn from_filled(kind: Kind, filled: Value) -> Result<Entry, serde_json::Error> {
    let mut value = filled;
    if let Value::Object(fields) = &mut value {
        for (name, start) in [("kind", kind.name()), ("id", ""), ("at", ""), ("car", "")] {
            fields.insert(name.into(), start.into());
        }
        if !matches!(kind, Kind::Plan | Kind::CheckUp) && !fields.contains_key("by") {
            fields.insert("by".into(), "owner".into());
        }
    }
    Entry::deserialize(&value)
}

/// Only what has an id counts for these.
#[derive(Deserialize)]
struct WithId {
    id: String,
    #[serde(rename = "type", default)]
    type_: String,
}

bridge! {
    "INBOX" => |given| say(INBOX),
    "REMOVED" => |given| say(REMOVED),
    "carId" => |given| say(car_id(&given.get::<String>(0)?)),
    "newCar" => |given| say(new_car(&given.get::<String>(0)?, given.get(1)?)),
    "newNote" => |given| say(new_note(&given.get::<String>(0)?, &given.get::<String>(1)?, given.get(2)?, given.get(3)?)),
    "newEntry" => |given| {
        let filled = from_filled(given.get(0)?, given.get(2)?).map_err(|error| error.to_string())?;
        say(new_entry_of(&given.get::<String>(1)?, &filled, given.get(3)?))
    },
    "newPaper" => |given| {
        let car: String = given.get(0)?;
        let mut filled: Map<String, Value> = given.get(1)?;
        filled.insert("id".into(), "".into());
        filled.insert("at".into(), "".into());
        filled.insert("car".into(), "".into());
        let paper = Paper::deserialize(&Value::Object(filled)).map_err(|error| error.to_string())?;
        say(new_entry(&car, paper, given.get(2)?))
    },
    "freeMoment" => |given| {
        let records: Vec<WithId> = given.get(0)?;
        say(free_moment(records.iter().map(|record| record.id.as_str()), given.get(1)?, &given.get::<String>(2)?, given.get(3)?, given.get::<Option<i64>>(4)?.unwrap_or(1)))
    },
    "changed" => |given| {
        let mut record: Map<String, Value> = given.get(0)?;
        let changes: Map<String, Value> = given.get(1)?;
        let was = record.get("at").and_then(Value::as_str).unwrap_or_default().to_owned();
        for (name, value) in changes {
            if value.get("$undef").is_some() { record.shift_remove(&name); } else { record.insert(name, value); }
        }
        let previous = Date::parse(&was).ok_or("Invalid time value")?;
        let now = given.get::<Option<Date>>(2)?.unwrap_or_else(Date::now);
        record.insert("at".into(), Date(now.0.max(previous.0 + 1)).iso().into());
        say(record)
    },
    "cameIn" => |given| say_number(came_in(&given.get::<WithId>(0)?.id).map_or(f64::NAN, |at| at.0 as f64)),
    "recordId" => |given| say(record_id(&given.get::<String>(0)?, given.get(1)?, given.get(2)?)),
    "isInbox" => |given| say(is_inbox(&given.get::<String>(0)?)),
    "isPassing" => |given| say(is_passing(&given.get::<String>(0)?)),
    "isCarFolder" => |given| say(is_car_folder(&given.get::<String>(0)?)),
    "filePath" => |given| say(file_path(&given.get::<WithId>(0)?.id)),
    "paperPath" => |given| { let WithId { id, type_ } = given.get(0)?; say(paper_path(&id, &type_)) },
    "besides" => |given| say(besides(&given.get::<String>(0)?, &given.get::<String>(1)?)),
    "isRecordFile" => |given| say(is_record_file(&given.get::<String>(0)?)),
    "parseRecord" => |given| say(parse_record(given.get(0)?)),
    "unknownIn" => |given| {
        // The page asks whether a name is known, including inherited names. The record itself keeps every field.
        let mut fields = unknown_in(&given.get(0)?).clone();
        fields.retain(|name, _| !matches!(name.as_str(), "constructor" | "toString" | "toLocaleString" | "valueOf" | "isPrototypeOf" |
            "propertyIsEnumerable" | "hasOwnProperty" | "__proto__" | "__defineGetter__" | "__defineSetter__" | "__lookupGetter__" | "__lookupSetter__"));
        say(fields)
    },
    "merge" => |given| say(merge(given.get(0)?, given.get(1)?)),
    "isReal" => |given| say(is_real(&given.get(0)?)),
    "ownerOf" => |given| say(owner_of(given.get::<Option<String>>(0)?.as_deref(), &given.get(1)?, &given.get::<Vec<_>>(2)?)),
    "happenedOn" => |given| say(happened_on(&given.get(0)?)),
    "carsIn" => |given| say(cars_in(&given.get::<Vec<_>>(0)?)),
    "entriesOf" => |given| say(entries_of(&given.get::<Vec<_>>(0)?, &given.get::<String>(1)?)),
    "papersOf" => |given| say(papers_of(&given.get::<Vec<_>>(0)?, &given.get::<String>(1)?)),
    "papersIn" => |given| say(given.get::<GloveboxRecord>(0)?.entry().map(papers_in).unwrap_or_default()),
    "only" => |given| {
        let (records, kind): (Vec<GloveboxRecord>, Kind) = (given.get(0)?, given.get(1)?);
        say(records.into_iter().filter(|record| record.kind() == kind).collect::<Vec<_>>())
    },
    "checkUpsOf" => |given| say(check_ups_of(&given.get::<Vec<_>>(0)?, &given.get::<String>(1)?)),
    "notesOf" => |given| say(notes_of(&given.get::<Vec<_>>(0)?, &given.get::<String>(1)?)),
}
