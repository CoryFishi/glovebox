use crate::{
    days::days_between,
    records::{Entry, happened_on},
};
use serde::{Deserialize, Serialize};

/// Where the odometer stood on a day, read by the owner or told by the car.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Stand {
    pub on: String,
    pub km: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MileageNow {
    #[serde(flatten)]
    pub driving: Driving,
    pub last: Option<Stand>,
    /// What it should be today. None if nobody ever told.
    pub now: Option<f64>,
}
impl std::ops::Deref for MileageNow {
    type Target = Driving;
    fn deref(&self) -> &Driving {
        &self.driving
    }
}

/// 12,000 miles a year, the usual rule of thumb.
const USUAL_PACE: f64 = 52.9;
/// Readings closer together than this say more about one trip than about the owner.
const APART: f64 = 14.;
/// How far back the driving still says something about the coming months.
const RECENT: f64 = 400.;
/// Nobody drives more than this day after day, so it must be a slip of the keys.
const TOO_FAST: f64 = 1500.;

/// What readings say about a car: those that can all be true, and what comes between them.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Driving {
    /// Newest first.
    pub stands: Vec<Stand>,
    /// Kilometers a day.
    pub pace: f64,
    /// Too little is known for a pace of its own, so it is what people usually drive.
    pub assumed: bool,
}

/// `entries` are one car's, newest first.
pub fn mileage_of(entries: &[Entry], today: &str) -> MileageNow {
    let driving = driving_of(&entries.iter().filter_map(stand_of).collect::<Vec<_>>());
    let last = driving.stands.first().cloned();
    let now = last.as_ref().map(|s| s.km + driving.pace * days_between(&s.on, today).max(0.));
    MileageNow { driving, last, now }
}
fn stand_of(entry: &Entry) -> Option<Stand> {
    let km = match entry {
        Entry::CheckUp(c) => c.readings.get("odometer").map(|r| r.average),
        _ => entry.odometer(),
    }?;
    Some(Stand { on: happened_on(entry), km })
}
/// `all` are one car's readings, newest first.
pub fn driving_of(all: &[Stand]) -> Driving {
    let mut stands: Vec<Stand> = vec![];
    // An odometer never runs backwards. Of two that can't both be true, the newer one is more likely to be right.
    for stand in all {
        if stand.km <= stands.last().map_or(f64::INFINITY, |s| s.km) {
            stands.push(stand.clone())
        }
    }
    let pace = stands.first().and_then(|last| {
        let mut apart = stands.iter().map(|s| (s, days_between(&s.on, &last.on))).filter(|(_, days)| *days >= APART);
        let (from, days) = apart.clone().rfind(|(_, days)| *days <= RECENT).or_else(|| apart.next())?;
        Some((last.km - from.km) / days)
    });
    Driving { stands, pace: pace.unwrap_or(USUAL_PACE), assumed: pace.is_none() }
}
/// Where it stood on a day, worked out from the readings around it.
pub fn km_on(driving: &Driving, day: &str) -> Option<f64> {
    let after = driving.stands.iter().rfind(|s| s.on.as_str() >= day);
    let before = driving.stands.iter().find(|s| s.on.as_str() <= day);
    match (before, after) {
        (Some(b), Some(a)) => {
            let days = days_between(&b.on, &a.on);
            Some(if days == 0. { b.km } else { b.km + (a.km - b.km) * days_between(&b.on, day) / days })
        }
        (Some(b), _) => Some(b.km + driving.pace * days_between(&b.on, day)),
        (_, a) => a.map(|a| (a.km - driving.pace * days_between(day, &a.on)).max(0.)),
    }
}
/// The reading that makes a new one unlikely, or None if it fits.
pub fn contradicts<'a>(stands: &'a [Stand], stand: &Stand) -> Option<&'a Stand> {
    if let Some(before) = stands.iter().find(|s| s.on <= stand.on)
        && (stand.km < before.km || stand.km - before.km > TOO_FAST * (days_between(&before.on, &stand.on) + 1.))
    {
        return Some(before);
    }
    stands.iter().rfind(|s| s.on > stand.on).filter(|a| stand.km > a.km)
}
#[derive(Deserialize)]
struct Readings {
    stands: Vec<Stand>,
}
bridge! {
"mileageOf"=>|g|say(mileage_of(&g.get::<Vec<_>>(0)?,&g.get::<String>(1)?)),
"drivingOf"=>|g|say(driving_of(&g.get::<Vec<_>>(0)?)),
"kmOn"=>|g|say(km_on(&g.get(0)?,&g.get::<String>(1)?)),
"contradicts"=>|g|say(contradicts(&g.get::<Readings>(0)?.stands,&g.get(1)?)),
}
