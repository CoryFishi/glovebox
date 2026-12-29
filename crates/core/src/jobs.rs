//! The work a car needs in its life, in words for owners who aren’t mechanics.
pub use crate::job_list::{Effort, Job, JobGroup, Step};
pub const JOB_GROUPS: &[(JobGroup, &str)] = &[
    (JobGroup::Checks, "Checks"),
    (JobGroup::Fluids, "Oil and fluids"),
    (JobGroup::Filters, "Filters"),
    (JobGroup::Engine, "Engine"),
    (JobGroup::Wheels, "Wheels and tires"),
    (JobGroup::Brakes, "Brakes"),
    (JobGroup::Electrical, "Battery and lights"),
    (JobGroup::Body, "Body and comfort"),
    (JobGroup::Papers, "Paperwork"),
];
/// For every hands-on job under the hood of such a car.
pub const HYBRID_CAREFUL: &str = "A silent hybrid can start its engine by itself. Switch the car off until READY goes out, and keep the key 20 feet (6 m) away. Don’t touch the orange cables, because they carry high voltage.";
pub const ELECTRIC_CAREFUL: &str = "An electric car makes no sound, even when it is ready to drive. Switch it off, and keep the key 20 feet (6 m) away. Don’t touch the orange cables, because they carry high voltage.";
/// Where a hybrid's engine or its high voltage is close to the hands.
pub const ENGINE_OR_VOLTAGE: &[&str] = &[
    "engine",
    "coils",
    "crank-sensor",
    "cam-sensor",
    "valve-timing",
    "knock-sensor",
    "oil-sensor",
    "oil",
    "oil-filter",
    "drive-belt",
    "air-filter",
    "air-flow-sensor",
    "intake-hose",
    "throttle",
    "intake-manifold",
    "pressure-sensor",
    "fuel-line",
    "injectors",
    "purge-valve",
    "vapor-lines",
    "exhaust-manifold",
    "front-oxygen",
    "catalyst",
    "rear-oxygen",
    "exhaust-pipe",
    "recirculation",
    "air-pump",
    "radiator",
    "fan",
    "coolant-hoses",
    "coolant-tank",
    "thermostat",
    "coolant-sensor",
    "battery",
    "alternator",
    "starter",
    "fuses",
    "ground",
    "wiring",
    "engine-computer",
    "transmission",
    "speed-sensor",
    "motor",
    "inverter",
    "hybrid-battery",
    "high-voltage-cables",
    "brake-fluid",
    "washer-fluid",
    "air-conditioning",
];
/// They say that something was done, but not what. "New" also goes with a noise, so it says less.
pub const DOING: &str = "put replace replaced replacing change changed changing install installed fixed repaired did done added swapped";
pub const NEW: &str = "new old";
use crate::{
    find::{rank, says_nothing},
    job_list::JOBS,
    js::Re,
    looks::{Drive, Kind, advice_for, drive_of},
    places::place_infos,
};
use serde::Deserialize;
use std::{borrow::Cow, collections::HashSet, sync::LazyLock};

/// Whether this work means that the job is done for now.
pub fn is_done_with(job: &str, jobs: &[String]) -> bool {
    // New tires don't have to be rotated or balanced for a while, whenever that was last done.
    let started_over = match job {
        "tire-rotation" | "wheel-balance" => Some("new-tires"),
        "battery-check" => Some("battery"),
        "belt-check" => Some("drive-belt"),
        _ => None,
    };
    jobs.iter().any(|one| one == job || Some(one.as_str()) == started_over)
}
/// None for a job a newer version added.
pub fn job_of(id: &str) -> Option<&'static Job> {
    JOBS.iter().find(|j| j.id == id)
}
impl<'de> Deserialize<'de> for Job {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        struct GivenStep {
            text: String,
            place: Option<String>,
        }
        #[derive(Deserialize)]
        struct ById {
            id: String,
            places: Option<Vec<String>>,
            steps: Option<Vec<GivenStep>>,
            careful: Option<Vec<String>>,
            signs: Option<Vec<String>>,
        }
        let given = ById::deserialize(d)?;
        let mut job = job_of(&given.id).cloned().ok_or_else(|| serde::de::Error::custom(format!("Unknown job {}", given.id)))?;
        // A care plan already has the steps and warnings for this particular car.
        if let Some(own) = given.places {
            job.places.to_mut().retain(|p| own.iter().any(|v| v == p));
        }
        if let Some(own) = given.signs {
            job.signs.to_mut().retain(|p| own.iter().any(|v| v == p));
        }
        if let Some(own) = given.careful {
            job.careful = Cow::Owned(own.into_iter().map(Cow::Owned).collect());
        }
        if let Some(own) = given.steps {
            job.steps = Cow::Owned(
                own.into_iter()
                    .map(|s| Step { text: Cow::Owned(s.text), place: job.steps.iter().filter_map(|s| s.place).find(|p| Some(*p) == s.place.as_deref()) })
                    .collect(),
            );
        }
        Ok(job)
    }
}
fn applies(job: &Job, car: &Kind) -> bool {
    job.drives.is_none_or(|ds| ds.contains(&drive_of(car))) && job.bodies.is_none_or(|bs| bs.contains(&car.body))
}
/// Every job that a car like this can need.
pub fn jobs_for(car: &Kind) -> Vec<Job> {
    let has = place_infos(car).into_iter().map(|p| p.id).collect();
    JOBS.iter().filter(|j| applies(j, car)).filter_map(|job| drawn_in(job, car, &has)).collect()
}
/// A job as this car needs it, or as others do if it needs none of it.
pub fn job_for(id: &str, car: &Kind) -> Option<Job> {
    let job = job_of(id)?;
    if applies(job, car)
        && let Some(one) = drawn_in(job, car, &place_infos(car).into_iter().map(|p| p.id).collect())
    {
        return Some(one);
    }
    Some(job.clone())
}
/// Its places and steps, without pointing to what the picture of this car doesn't have.
fn drawn_in(job: &Job, car: &Kind, has: &HashSet<&str>) -> Option<Job> {
    let mut one = job.clone();
    one.places.to_mut().retain(|p| has.contains(*p));
    if car.electric == Some(true) {
        // What is left of a job for a car without an engine, if anything is.
        if !job.places.is_empty() && one.places.is_empty() {
            return None;
        }
        one.steps.to_mut().retain(|s| s.place.is_none_or(|p| has.contains(p)));
        one.signs.to_mut().retain(|s| !re!(r"\bengine\b", "i").test(s));
    } else {
        for step in one.steps.to_mut() {
            step.place = step.place.filter(|p| has.contains(p));
            if step.text.to_ascii_lowercase().contains("hybrid") {
                step.text = Cow::Owned(advice_for(&step.text, car))
            }
        }
        one.careful.to_mut().retain_mut(|text| {
            if text.to_ascii_lowercase().contains("hybrid") {
                *text = Cow::Owned(advice_for(text, car))
            }
            !text.is_empty()
        });
    }
    Some(one)
}
/// What to know before anybody touches these places in a car like this.
pub fn careful_at(places: &[impl AsRef<str>], car: &Kind) -> Option<&'static str> {
    let text = match drive_of(car) {
        Drive::Electric => ELECTRIC_CAREFUL,
        Drive::Hybrid => HYBRID_CAREFUL,
        _ => return None,
    };
    places.iter().any(|p| ENGINE_OR_VOLTAGE.contains(&p.as_ref())).then_some(text)
}
/// What to know before the job is done on a car like this.
pub fn careful_of<'a>(job: &'a Job, car: &Kind) -> Vec<&'a str> {
    let first = if job.effort == Effort::Shop {
        None
    } else {
        careful_at(&job.places.iter().copied().chain(job.steps.iter().filter_map(|s| s.place)).collect::<Vec<_>>(), car)
    };
    first.into_iter().chain(job.careful.iter().map(|s| s.as_ref())).collect()
}
static DOING_WORDS: LazyLock<Re> = LazyLock::new(|| Re::new(format!(r"\b(?:{})\b", format!("{DOING} {NEW}").replace(' ', "|")), "gi"));
/// What it is about: 'wipers' for 'put on new wipers'.
pub fn thing_in(text: &str) -> String {
    let thing = DOING_WORDS.replace(text, " ");
    if says_nothing(&thing) { text.into() } else { thing.into_owned() }
}
fn texts_of(job: &Job) -> Vec<(&str, f64)> {
    let mut parts = vec![(job.name, 4.), (job.short, 4.), (job.done, 3.)];
    parts.extend(job.words.iter().map(|s| (*s, 3.)));
    if let Some((_, name)) = JOB_GROUPS.iter().find(|(g, _)| *g == job.group) {
        parts.push((*name, 1.))
    }
    parts
}
/// What an owner may mean by 'new wipers', best first. All of them for an empty text.
pub fn find_jobs(text: &str, car: &Kind) -> Vec<Job> {
    // Whichever of these an owner takes for putting in a new one, the job may be called by another.
    let renewed = re!(r"\b(?:put|replac\w+|chang\w+|install\w*|swap\w*|new)\b", "i").test(text);
    // Otherwise the word "new" alone would bring up the new tires as well.
    let first = rank(&thing_in(text), &jobs_for(car), texts_of);
    rank(&if renewed { format!("{text} new replaced changed") } else { text.into() }, &first, texts_of)
}
#[derive(Deserialize)]
struct Done {
    jobs: Vec<String>,
}
bridge! {
"JOB_GROUPS"=>|g|say(JOB_GROUPS),
"HYBRID_CAREFUL"=>|g|say(HYBRID_CAREFUL),
"ELECTRIC_CAREFUL"=>|g|say(ELECTRIC_CAREFUL),
"DOING"=>|g|say(DOING),
"NEW"=>|g|say(NEW),
"isDoneWith"=>|g|say(is_done_with(&g.get::<String>(0)?,&g.get::<Done>(1)?.jobs)),
"jobOf"=>|g|say(job_of(&g.get::<String>(0)?)),
"jobsFor"=>|g|say(jobs_for(&g.get(0)?)),
"jobFor"=>|g|say(job_for(&g.get::<String>(0)?,&g.get(1)?)),
"carefulAt"=>|g|say(careful_at(&g.get::<Vec<String>>(0)?,&g.get(1)?)),
"carefulOf"=>|g|say(careful_of(&g.get(0)?,&g.get(1)?)),
"thingIn"=>|g|say(thing_in(&g.get::<String>(0)?)),
"findJobs"=>|g|say(find_jobs(&g.get::<String>(0)?,&g.get(1)?)),
}
