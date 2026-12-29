use crate::{
    care::{Care, Service},
    clues::Clues,
    format::Units,
    looks::Looks,
    places::Problem,
    records::{CheckUp, Entry, NoticedEntry, Todo},
    same::Same,
};
use serde::{Deserialize, Serialize};
/// What a good mechanic would say about this car today.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Suggestion {
    /// Another one when there is a new reason, so "Not now" only holds back what the owner has seen.
    pub id: String,
    pub about: About,
    /// What to do or what is wrong, in a few words.
    pub title: String,
    /// Why now, in one or two short sentences.
    pub why: String,
    /// Something may be wrong. Everything else is only time for it.
    pub look: bool,
    /// They light up in the car.
    pub places: Vec<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "is", rename_all = "kebab-case")]
pub enum About {
    Problem {
        problem: Box<Problem>,
        clues: Clues,
    },
    Noticed {
        entry: Same<NoticedEntry>,
    },
    Symptom {
        symptom: String,
    },
    Service {
        service: Service,
    },
    /// Jobs that nobody can date.
    CatchUp {
        jobs: Vec<String>,
    },
    Job {
        job: String,
    },
    #[serde(rename = "to-do")]
    Todo {
        todo: Same<Todo>,
    },
    /// The whole shopping list, because five parts are one trip to the store.
    Shopping {
        todos: Vec<Same<Todo>>,
    },
    CheckUp,
    Mileage,
    Setup,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Known {
    pub looks: Looks,
    /// Everything about the car, newest first.
    pub entries: Vec<Entry>,
    pub check_ups: Vec<Same<CheckUp>>,
    /// What the newest check-up found.
    pub problems: Vec<Problem>,
    pub care: Care,
    pub units: Units,
    pub takes_adapter: bool,
}
bridge! {}
