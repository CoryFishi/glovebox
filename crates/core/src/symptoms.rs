//! What owners hear, feel, smell and see, and what is usually behind it. A common cause, never a verdict.
pub use crate::symptom_list::{Cause, CheckUp, Symptom, SymptomGroup};
pub const SYMPTOM_GROUPS: &[(SymptomGroup, &str)] = &[
    (SymptomGroup::Noise, "A noise"),
    (SymptomGroup::Feel, "It drives differently"),
    (SymptomGroup::Start, "It won’t start or stalls"),
    (SymptomGroup::Light, "A warning light"),
    (SymptomGroup::Leak, "A leak or smoke"),
    (SymptomGroup::Smell, "A smell"),
    (SymptomGroup::Climate, "Heat or air conditioning"),
    (SymptomGroup::Electric, "Lights, windows, electronics"),
];
use crate::{
    find::rank,
    looks::{Drive, Kind, advice_for, drive_of},
    places::{SystemId, place_infos, system_of},
    symptom_list::SYMPTOMS,
};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
/// None for a symptom a newer version added.
pub fn symptom_of(id: &str) -> Option<&'static Symptom> {
    SYMPTOMS.iter().find(|s| s.id == id)
}
impl<'de> Deserialize<'de> for &'static Symptom {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        struct ById {
            id: String,
        }
        let id = ById::deserialize(d)?.id;
        symptom_of(&id).ok_or_else(|| serde::de::Error::custom(format!("Unknown symptom {id}")))
    }
}
/// With one suspect left, a symptom is about something that an electric car doesn't have.
pub fn symptoms_for(car: &Kind) -> Vec<&'static Symptom> {
    SYMPTOMS.iter().filter(|s| s.drives.is_none_or(|ds| ds.contains(&drive_of(car))) && (car.electric != Some(true) || causes_for(s, car).len() > 1)).collect()
}
#[serde_with::skip_serializing_none]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CauseFor {
    pub text: String,
    #[serialize_always]
    pub place: Option<String>,
    pub check: Option<String>,
    pub job: Option<String>,
}
/// What can be behind it in this car.
pub fn causes_for(symptom: &Symptom, car: &Kind) -> Vec<CauseFor> {
    filter_causes(symptom.causes.iter().map(|c| (c.text, c.place, c.check, c.job, c.drives)), car)
}
type Fields<'a> = (&'a str, Option<&'a str>, Option<&'a str>, Option<&'a str>, Option<&'a [Drive]>);
fn filter_causes<'a>(causes: impl Iterator<Item = Fields<'a>>, car: &Kind) -> Vec<CauseFor> {
    let places: HashSet<_> = place_infos(car).into_iter().map(|p| p.id).collect();
    let drive = drive_of(car);
    // A hybrid pickup has a hybrid battery, but there is no picture of it.
    let undrawn = |p: &str| drive == Drive::Hybrid && !places.contains(p) && system_of(p) == Some(SystemId::Hybrid);
    causes
        .filter(|(_, place, _, _, drives)| place.is_none_or(|p| places.contains(p) || undrawn(p)) && drives.is_none_or(|ds| ds.contains(&drive)))
        .map(|(text, place, check, job, _)| CauseFor {
            text: text.into(),
            place: place.filter(|p| !undrawn(p)).map(Into::into),
            check: check.map(|t| advice_for(t, car)),
            job: job.map(Into::into),
        })
        .collect()
}
/// Their advice is to turn the car off and leave it off, and a check-up would tempt somebody to start it again.
const CAR_OFF: &[&str] = &["oil-light", "temperature-light", "smoke-white", "steam", "smell-fuel"];
/// Whether a check-up can tell more about it now. Standing means with the ignition on and the engine off. The car has
/// stored why the light flashes, and every minute it runs like that does damage.
pub fn check_up_for(s: &Symptom) -> &'static str {
    if s.check_up == CheckUp::Blind {
        "blind"
    } else if CAR_OFF.contains(&s.id) {
        "later"
    } else if s.id == "check-engine-flashing" {
        "standing"
    } else {
        "yes"
    }
}
/// What an owner may mean by 'squeeking brakes', best first. All of them for an empty text.
pub fn find_symptoms(text: &str, car: &Kind) -> Vec<&'static Symptom> {
    rank(text, &symptoms_for(car), |s| {
        let mut parts = vec![(s.name, 4.)];
        parts.extend(s.words.iter().map(|w| (*w, 3.)));
        if let Some((_, name)) = SYMPTOM_GROUPS.iter().find(|(g, _)| *g == s.group) {
            parts.push((*name, 1.))
        }
        parts.extend(s.causes.iter().map(|c| (c.text, 1.)));
        parts
    })
}
#[test]
fn a_flashing_light_calls_for_the_engine_to_stay_off() {
    assert_eq!(symptom_of("check-engine-flashing").map(check_up_for), Some("standing"));
    assert_eq!(symptom_of("oil-light").map(check_up_for), Some("later"));
}
#[derive(Deserialize)]
struct GivenCause {
    #[serde(flatten)]
    cause: CauseFor,
    drives: Option<Vec<Drive>>,
}
#[derive(Deserialize)]
struct GivenSymptom {
    id: Option<String>,
    causes: Option<Vec<GivenCause>>,
}
bridge! {
"SYMPTOM_GROUPS"=>|g|say(SYMPTOM_GROUPS),
"symptomOf"=>|g|say(symptom_of(&g.get::<String>(0)?)),
"symptomsFor"=>|g|say(symptoms_for(&g.get(0)?)),
"causesFor"=>|g|{
let s=g.get::<GivenSymptom>(0)?;let car=g.get(1)?;
if let Some(one)=s.id.as_deref().and_then(symptom_of){return say(causes_for(one,&car))}
say(filter_causes(s.causes.iter().flatten().map(|c|{let a=&c.cause;(a.text.as_str(),a.place.as_deref(),a.check.as_deref(),a.job.as_deref(),c.drives.as_deref())}),&car))
},
"checkUpFor"=>|g|say(check_up_for(g.get(0)?)),
"findSymptoms"=>|g|say(find_symptoms(&g.get::<String>(0)?,&g.get(1)?)),
}
