use crate::{
    care::Care,
    looks::Looks,
    places::Problem,
    records::{CarRecord, CheckUp, Entry, Paper},
    same::Same,
    suggestions::Suggestion,
};
use serde::{Deserialize, Serialize};
/// How a car is today. The page, the picture, the report and the connector all take it from here.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CarNow {
    pub car: Same<CarRecord>,
    pub looks: Looks,
    /// Everything about it, newest first.
    pub entries: Vec<Entry>,
    /// Newest first.
    pub check_ups: Vec<Same<CheckUp>>,
    /// Receipts, invoices and other files about it, the last one that came in first.
    pub papers: Vec<Same<Paper>>,
    /// Those of them that nobody has made an entry from yet, or not from all of it, although the owner didn't say to just keep them.
    pub waiting: Vec<Same<Paper>>,
    /// Whether it makes sense to offer a check-up.
    pub takes_adapter: bool,
    /// What the newest check-up found, the most serious first.
    pub problems: Vec<Problem>,
    pub care: Care,
    /// What to do next, the most important first.
    pub suggestions: Vec<Suggestion>,
    /// What the owner put off.
    pub later: Vec<Suggestion>,
    pub verdict: Verdict,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Verdict {
    /// A few words.
    pub text: String,
    /// Something may be wrong.
    pub look: bool,
}
bridge! {}
