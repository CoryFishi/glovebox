//! Which car each part of a spreadsheet is about. Its name stands above a table or between the lines, and sometimes only the mileage shows that another car begins.
use super::table_cars::{Called, Rank::*, is_any_car, is_same_car};
use crate::{days::days_between, js::text::len, name::read_name};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
/// Which car each part of a spreadsheet is about. Its name stands above a table or between the lines, and sometimes only the mileage shows that another car begins.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reading {
    /// '2024-03-14', or only '2024-03'
    pub on: String,
    pub km: f64,
}
/// The lines below a name, or below a table's headings.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Part {
    pub called: Option<Called>,
    pub readings: Vec<Reading>,
    /// It has a name, but nothing stands below it.
    pub is_empty: bool,
}

/// The car of each part, in the order of the file. `above` is what the lines in front of all tables call it. If those name several, nobody knows which one is meant.
pub fn cars_of(parts: &[Part], above: &[Called]) -> Vec<Option<String>> {
    let certain = above.iter().any(|c| c.is != Maybe);
    let mut choices = above.iter().filter(|c| !certain || c.is != Maybe);
    let called = choices.next().filter(|first| choices.all(|other| is_alike(first, other))).cloned();
    let mut cars = vec![Part { called, is_empty: true, readings: vec![] }];
    let among = above.iter().chain(parts.iter().filter_map(|p| p.called.as_ref())).filter(|c| c.is != Maybe).map(|c| &c.name).collect::<HashSet<_>>().len() > 1;
    let mut car = 0;
    let mut own = vec![];
    for part in parts {
        car = car_for(part, car, &mut cars, among);
        cars[car].readings.extend_from_slice(&part.readings);
        cars[car].is_empty &= part.is_empty;
        own.push(car)
    }
    // A name above the second table can also be that of the first one.
    let known: Vec<_> = cars.iter().filter(|p| p.called.as_ref().is_some_and(|c| c.is == Car)).collect();
    // 'Truck' tells two cars apart. If there is only one, the log knows it better.
    let alone = cars.iter().filter(|p| p.called.is_some() || !p.is_empty).count() == 1;
    own.into_iter()
        .map(|i| {
            let one = &cars[i];
            let nameless = one.called.as_ref().is_none_or(|c| c.is == Maybe);
            let named = if nameless && known.len() == 1 && can_be_one(&one.readings, &known[0].readings) == Some(true) { known[0] } else { one };
            let c = named.called.as_ref()?;
            (!alone || c.is == Car).then(|| c.name.clone())
        })
        .collect()
}
fn car_for(part: &Part, now: usize, cars: &mut Vec<Part>, among: bool) -> usize {
    let current = &cars[now];
    let one = can_be_one(&part.readings, &current.readings);
    let new_car = |another: bool, cars: &mut Vec<Part>| {
        if another && let Some(i) = cars.iter().enumerate().position(|(i, c)| i != now && can_be_one(&part.readings, &c.readings) == Some(true)) {
            return i;
        }
        cars.push(Part { called: part.called.clone(), readings: vec![], is_empty: true });
        cars.len() - 1
    };
    let rank = current.called.as_ref().map(|c| c.is);
    // 'My car' below '2012 Honda Civic' is that one.
    let Some(called) = part.called.as_ref().filter(|c| !(is_any_car(&c.name) && rank == Some(Car))) else {
        return if one == Some(false) { new_car(true, cars) } else { now };
    };
    if let Some(i) = cars.iter().position(|p| p.called.as_ref().is_some_and(|c| is_alike(c, called))) {
        return i;
    }
    // Nothing has been said about the car above so far: 'Maintenance' and '2015 Ford F-150', or that and 'Truck'.
    if current.is_empty && (matches!(rank, None | Some(Maybe)) || (rank == Some(Car)) != (called.is == Car)) {
        if rank != Some(Car) {
            cars[now].called = Some(called.clone())
        }
        return now;
    }
    let new = match called.is {
        Car | Kind => true,
        Make => one != Some(true),
        Maybe => one == Some(false) || (one.is_none() && among),
    };
    if new {
        return new_car(called.is == Maybe && one == Some(false), cars);
    }
    cars[now].called.get_or_insert_with(|| called.clone());
    now
}
/// 'Civic' and '2012 Honda Civic', or 'Honda' and 'Honda Civic'
fn is_alike(one: &Called, other: &Called) -> bool {
    if one.is == Car && other.is == Car {
        return is_same_car(&one.name, &other.name);
    }
    let (make, car) = if one.is == Make { (one, other) } else { (other, one) };
    if make.is == Make && car.is == Car {
        return read_name(&car.name).make.is_some_and(|s| s.to_lowercase() == make.name.to_lowercase());
    }
    one.name.to_lowercase() == other.name.to_lowercase()
}
/// A few hundred miles are a slip of the pen, and hardly anybody drives more than 300 of them every day.
const SLIP: f64 = 800.;
const TRIP: f64 = 2400.;
const A_DAY: f64 = 480.;
/// So many readings are enough to compare.
const ENOUGH: usize = 40;
/// Whether one odometer can have said all of it. `undefined` if there is nothing to compare.
pub fn can_be_one(some: &[Reading], others: &[Reading]) -> Option<bool> {
    if some.is_empty() || others.is_empty() {
        return None;
    }
    let few = some.iter().step_by(some.len().div_ceil(ENOUGH));
    let n = few.len();
    let odd = few
        .filter(|one| {
            let mut before: Option<&Reading> = None;
            let mut after: Option<&Reading> = None;
            for other in others {
                if other.on <= one.on && before.is_none_or(|b| other.on > b.on) {
                    before = Some(other)
                }
                if other.on >= one.on && after.is_none_or(|a| other.on < a.on) {
                    after = Some(other)
                }
            }
            before.is_some_and(|b| !can_follow(b, one)) || after.is_some_and(|a| !can_follow(one, a))
        })
        .count();
    Some(odd * 2 <= n)
}
fn can_follow(before: &Reading, after: &Reading) -> bool {
    // Only the month is known.
    let loose = [before, after].iter().filter(|r| len(&r.on) < 10).count() as f64 * 15.;
    let [from, to] = [before, after].map(|r| if len(&r.on) < 10 { format!("{}-15", r.on) } else { r.on.clone() });
    let driven = after.km - before.km;
    driven >= -SLIP - loose * A_DAY && driven <= TRIP + ((days_between(&from, &to)).abs() + loose) * A_DAY
}
bridge! {
    "carsOf" => |given| say(cars_of(&given.get::<Vec<Part>>(0)?, &given.get::<Vec<Called>>(1)?).into_iter().map(or_undefined).collect::<Result<Vec<_>, _>>()?),
    "canBeOne" => |given| or_undefined(can_be_one(&given.get::<Vec<Reading>>(0)?, &given.get::<Vec<Reading>>(1)?)),
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_month_leaves_room_for_more_miles() {
        let before = [Reading { on: "2020-01-01".into(), km: 7000. }];
        let read = |s: &str| Reading { on: s.into(), km: 5000. };
        assert_eq!(can_be_one(&[], &before), None);
        assert_eq!(can_be_one(&[read("2020-01")], &before), Some(true));
        assert_eq!(can_be_one(&[read("2020-01-02")], &before), Some(false));
    }
}
