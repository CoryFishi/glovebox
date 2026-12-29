//! Cars whose manual somebody has gone through.

pub mod honda_civic_hybrid_2026;
pub mod model;
pub mod pontiac_torrent_2008;
pub mod value;

use crate::js::Num;
pub use model::*;
use serde::{Deserialize, Serialize};

/// Every car whose manual somebody has gone through. To add one, copy a file and check each line against the manual.
pub static MODELS: &[&Model] = &[&pontiac_torrent_2008::TORRENT, &honda_civic_hybrid_2026::CIVIC_HYBRID];
fn words_of(name: &str) -> Vec<&str> {
    re!(r"[^a-z0-9]+").split(name)
}

/// The model of a car, from its name alone.
pub fn model_of(name: &str) -> Option<&'static Model> {
    let name = name.to_lowercase();
    let words = words_of(&name);
    MODELS.iter().copied().find(|m| fits(m, &words) && m.years.iter().any(|y| words.contains(&Num(*y).to_string().as_str())))
}
/// A model that would fit if the name had its year.
pub fn nearly_model_of(name: &str) -> Option<&'static Model> {
    let name = name.to_lowercase();
    let words = words_of(&name);
    if words.iter().any(|w| re!(r"^(19|20)\d\d$").test(w)) {
        return None;
    }
    MODELS.iter().copied().find(|m| fits(m, &words))
}
fn fits(model: &Model, words: &[&str]) -> bool {
    model.words.iter().all(|w| words.contains(w))
}

impl<'de> Deserialize<'de> for &'static Model {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        struct Named {
            name: String,
        }
        let name = Named::deserialize(d)?.name;
        MODELS.iter().copied().find(|m| m.name == name).ok_or_else(|| serde::de::Error::custom(format!("Unknown model {name}")))
    }
}

#[serde_with::skip_serializing_none]
#[derive(Serialize)]
pub struct NamedFact {
    pub name: String,
    pub value: &'static str,
    pub engine: Option<&'static str>,
    pub drive: Option<Drive>,
    pub supply: Option<OneOrMany>,
    pub tells: Option<Tells>,
}
/// What to buy and what to set for a job. As long as the engine isn't known, both are named.
pub fn facts_of(model: Option<&Model>, job: &str, engine: Option<&str>) -> Vec<NamedFact> {
    let Some(model) = model else { return vec![] };
    let known = model.engines.iter().any(|e| Some(e.id) == engine);
    let facts = model.facts.iter().find(|(id, _)| *id == job).map_or(&[][..], |(_, facts)| *facts);
    facts
        .iter()
        .filter(|f| f.engine.is_none() || !known || f.engine == engine)
        .map(|f| {
            let mut name = vec![f.name];
            if f.drive.is_some() {
                name.push("all-wheel drive only")
            }
            if !known && let Some(e) = model.engines.iter().find(|e| Some(e.id) == f.engine) {
                name.push(e.name)
            }
            NamedFact { name: name.join(", "), value: f.value, engine: f.engine, drive: f.drive, supply: f.supply, tells: f.tells }
        })
        .collect()
}
/// How to set the car's own reminder back, for the jobs that it counts by themselves. What only comes along with the oil has none of its own.
pub fn reset_of(job: &str, model: Option<&Model>) -> Option<&'static [&'static str]> {
    let display = &model?.display;
    display.codes.iter().any(|c| c.jobs.contains(&job) && (job == "oil" || !c.jobs.contains(&"oil"))).then_some(display.reset)
}
#[test]
fn oil_companions_have_no_reset_of_their_own() {
    let torrent = model_of("2008 Pontiac Torrent");
    assert!(reset_of("oil", torrent).is_some());
    assert!(reset_of("tire-rotation", torrent).is_none());
    assert!(reset_of("tire-rotation", model_of("2026 Honda Civic Hybrid")).is_some());
}
bridge! {
"MODELS"=>|g|say(MODELS),
"modelOf"=>|g|say(model_of(&g.get::<String>(0)?)),
"nearlyModelOf"=>|g|say(nearly_model_of(&g.get::<String>(0)?)),
"factsOf"=>|g|say(facts_of(g.get(0)?,&g.get::<String>(1)?,g.get::<Option<String>>(2)?.as_deref())),
"resetOf"=>|g|say(reset_of(&g.get::<String>(0)?,g.get(1)?)),
}
