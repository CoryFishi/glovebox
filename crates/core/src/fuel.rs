use crate::{
    records::{Entry, Fuel, entries_of, only},
    same::Same,
};
use serde::{Deserialize, Serialize};

/// From one full tank to the next.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Leg {
    /// The day of the fill-up that ended it.
    pub on: String,
    pub km: f64,
    pub liters: f64,
    /// Liters per kilometer.
    pub r#use: f64,
}
/// Shorter legs say more about how full the tank got than about the car.
const SHORTEST: f64 = 80.;
/// Beyond this, a fill-up is missing from the log.
const PLAUSIBLE: std::ops::RangeInclusive<f64> = 0.02..=0.5;
/// Oldest first. `entries` are one car's, newest first.
pub fn legs_of(entries: &[Entry]) -> Vec<Leg> {
    legs_of_fills(&only::<Fuel>(entries))
}
fn legs_of_fills(fills: &[Same<Fuel>]) -> Vec<Leg> {
    let mut legs = vec![];
    let mut start = None;
    let mut liters = 0.;
    for fill in fills.iter().rev() {
        if start.is_some() {
            liters += fill.liters
        }
        let Some(odometer) = fill.odometer.filter(|_| fill.full) else { continue };
        let km = start.map_or(0., |s: f64| odometer - s);
        if km > 0. && km < SHORTEST {
            continue;
        }
        let used = liters / km;
        if km > 0. && PLAUSIBLE.contains(&used) {
            legs.push(Leg { on: fill.on.clone(), km, liters, r#use: used });
        }
        start = Some(odometer);
        liters = 0.;
    }
    legs
}
/// Liters per kilometer over several legs, or None without any.
pub fn average_use(legs: &[Leg]) -> Option<f64> {
    let km = legs.iter().map(|l| l.km).sum::<f64>();
    (km > 0.).then(|| legs.iter().map(|l| l.liters).sum::<f64>() / km)
}
const NEWEST: usize = 3;
const ENOUGH: usize = 4;
/// How much more the last tanks took than the ones before: 0.18 is 18% more. None as long as there are too few.
pub fn trend_of(legs: &[Leg]) -> Option<f64> {
    if legs.len() < NEWEST + ENOUGH {
        return None;
    }
    let (before, now) = legs.split_at(legs.len() - NEWEST);
    let before = average_use(before)?;
    let now = average_use(now)?;
    (before != 0. && now != 0.).then_some(now / before - 1.)
}
/// What a fill-up says about the fuel economy, before it is saved.
#[derive(Serialize)]
#[serde(tag = "is", rename_all = "kebab-case", rename_all_fields = "camelCase")]
pub enum Economy {
    /// `before` is the average of the tanks until then, if there were any. `is_far` if it is so far from it that a number may be wrong.
    Told { leg: Leg, before: Option<f64>, is_far: bool },
    /// Not filled to the top, so nobody knows how much is missing.
    NotFull,
    /// No full tank before it to count from.
    First,
    /// So soon after the last full tank that it says more about the pump than about the car.
    Short { km: f64 },
    /// No car does that, so another fill-up must be missing, or a number is wrong.
    Odd { r#use: f64 },
    /// The mileage is lower than at the last full tank.
    Backwards,
}
/// Towing, frost and short trips together can make this much of a difference.
const FAR: f64 = 1.6;
/// The leg that the first of these fill-ups ended. They are one car's until then, newest first. Its day alone doesn't tell, because there can be two on one.
pub fn leg_of(fills: &[Same<Fuel>]) -> Option<Leg> {
    let mut legs = legs_of_fills(fills);
    if legs.len() > legs_of_fills(fills.get(1..)?).len() { legs.pop() } else { None }
}
/// `entries` are the car's without this fill-up, newest first. It needs a mileage.
pub fn economy_of(entries: &[Entry], fill: &Same<Fuel>) -> Economy {
    if !fill.full {
        return Economy::NotFull;
    }
    let mut records: Vec<_> = entries.iter().cloned().map(Into::into).collect();
    records.push(fill.clone().into());
    let all = entries_of(&records, &fill.car);
    let at = all.iter().position(|e| matches!(e, Entry::Fuel(f) if f.is(fill))).map_or(0, |at| at + 1);
    let earlier = only::<Fuel>(&all[at..]);
    let Some((start, last)) = earlier.iter().enumerate().find_map(|(i, f)| f.odometer.filter(|_| f.full).map(|km| (i, km))) else { return Economy::First };
    let fills = std::iter::once(fill.clone()).chain(earlier.iter().cloned()).collect::<Vec<_>>();
    if let Some(leg) = leg_of(&fills) {
        let before = average_use(&legs_of_fills(&earlier));
        let is_far = before.is_some_and(|b| (leg.r#use / b).max(b / leg.r#use) > FAR);
        return Economy::Told { leg, before, is_far };
    }
    let km = fill.odometer.unwrap_or(f64::NAN) - last;
    if km <= 0. {
        return Economy::Backwards;
    }
    let liters = fills[..=start].iter().map(|f| f.liters).sum::<f64>();
    if km < SHORTEST { Economy::Short { km } } else { Economy::Odd { r#use: liters / km } }
}
#[test]
fn partial_fill_between_full_ones() {
    let fill = |day: &str, liters, odometer, full| Same::new(Fuel { on: day.into(), liters, odometer: Some(odometer), full, ..Default::default() });
    let last = fill("2026-01-01", 10., 100., true);
    let middle = fill("2026-01-02", 5., 150., false);
    let end = fill("2026-01-03", 7., 200., true);
    assert!(leg_of(&[middle.clone(), last.clone()]).is_none());
    assert!(matches!(economy_of(&[middle.into(), last.into()], &end), Economy::Told { leg: Leg { liters: 12., km: 100., .. }, before: None, is_far: false }));
}

bridge! {
"legsOf"=>|g|say(legs_of(&g.get::<Vec<_>>(0)?)),
"averageUse"=>|g|say(average_use(&g.get::<Vec<_>>(0)?)),
"trendOf"=>|g|say(trend_of(&g.get::<Vec<_>>(0)?)),
"legOf"=>|g|say(leg_of(&g.get::<Vec<_>>(0)?)),
"economyOf"=>|g|say(economy_of(&g.get::<Vec<_>>(0)?,&g.get(1)?)),
}
