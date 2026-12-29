pub use super::supply_list::{SUPPLIES as ALL_SUPPLIES, Supply};
use crate::{
    find::rank,
    jobs::{jobs_for, thing_in},
    looks::Kind,
    places::place_infos,
};
use serde::Deserialize;
use std::collections::HashSet;
/// None for one that a newer version added, and for words that an owner typed.
pub fn supply_of(id: &str) -> Option<&'static Supply> {
    ALL_SUPPLIES.iter().find(|s| s.id == id)
}
impl<'de> Deserialize<'de> for &'static Supply {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        struct ById {
            id: String,
        }
        let id = ById::deserialize(d)?.id;
        supply_of(&id).ok_or_else(|| serde::de::Error::custom(format!("Unknown supply {id}")))
    }
}
pub fn tell_of(s: &Supply) -> &'static str {
    s.tell.unwrap_or("The store finds it by year, model and engine.")
}
/// Every job that takes it, always or sometimes.
pub fn jobs_taking(s: &Supply) -> Vec<&'static str> {
    s.jobs.iter().copied().chain(s.maybe.unwrap_or_default().iter().map(|(k, _)| *k)).collect()
}
/// What a car like this can need. A hybrid has no drive belt, and a sedan no rear wiper.
pub fn supplies_for(car: &Kind) -> Vec<&'static Supply> {
    let jobs: HashSet<_> = jobs_for(car).iter().map(|j| j.id).collect();
    let places: HashSet<_> = place_infos(car).iter().map(|p| p.id).collect();
    ALL_SUPPLIES
        .iter()
        .filter(|s| {
            if s.bodies.is_some_and(|b| !b.contains(&car.body.as_str())) {
                return false;
            }
            let taking = jobs_taking(s);
            if !taking.is_empty() {
                return taking.iter().any(|id| jobs.contains(id));
            }
            s.places.is_empty() || s.places.iter().any(|id| places.contains(id))
        })
        .collect()
}
/// What an owner may mean by 'new wipers' or 'PF47', best first. The numbers are the ones that fit this car.
pub fn find_supplies(text: &str, car: &Kind, numbers: impl Fn(&'static Supply) -> Vec<String>) -> Vec<&'static Supply> {
    let supplies: Vec<_> = supplies_for(car).into_iter().map(|s| (s, numbers(s).join(" "))).collect();
    rank(&thing_in(text), &supplies, |(s, nums)| {
        let mut parts = vec![(s.name, 4.), (nums.as_str(), 3.)];
        parts.extend(s.words.unwrap_or_default().iter().map(|w| (*w, 3.)));
        parts
    })
    .into_iter()
    .map(|(s, _)| s)
    .collect()
}
#[test]
fn part_number_search() {
    let car = crate::looks::guess_looks("2008 Pontiac Torrent");
    let found = find_supplies("PF47", &car, |s| if s.id == "oil-filter" { vec!["ACDelco PF47".into()] } else { vec![] });
    assert_eq!(found.first().map(|s| s.id), Some("oil-filter"));
}
bridge! {
"ALL_SUPPLIES"=>|g|say(ALL_SUPPLIES),
"supplyOf"=>|g|say(supply_of(&g.get::<String>(0)?)),
"tellOf"=>|g|say(tell_of(g.get(0)?)),
"jobsTaking"=>|g|say(jobs_taking(g.get(0)?)),
// With the numbers of every supply that `suppliesFor` gives back.
"suppliesNamed"=>|g|{
    let (car, numbers) = (g.get(1)?, g.get::<Vec<Vec<String>>>(2)?);
    let all = supplies_for(&car);
    say(find_supplies(&g.get::<String>(0)?, &car, |supply| all.iter().position(|one| one.id == supply.id).and_then(|at| numbers.get(at).cloned()).unwrap_or_default()))
},
"suppliesFor"=>|g|say(supplies_for(&g.get(0)?)),
}
