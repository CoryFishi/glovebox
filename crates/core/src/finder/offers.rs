use super::{
    fits::{Fit, From, Known, clear_fit, fits_of, values_of},
    list::Wanted,
    naming::numbers_for,
    stores::{STORES, Store, Wanted as Search},
    supplies::Supply,
};
use crate::{
    format::Units,
    models::value::fact_parts,
    name::{read_name, without_end},
    records::CarRecord,
    words::lower,
};
use serde::{Deserialize, Serialize};
/// Where to get a part: the stores that have it for this car, each with the address of its own search.
#[derive(Serialize)]
pub struct Offer {
    pub store: &'static Store,
    pub link: String,
}
/// How a store asks for a car. None where the owner hasn't said it.
#[derive(Serialize)]
pub struct StoreCar {
    pub year: Option<String>,
    pub make: Option<String>,
    pub model: Option<String>,
    /// '3.4-liter V6'. Missing if there is nothing to choose.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub engine: Option<Option<&'static str>>,
}
pub fn store_car(car: &CarRecord, care: &Known) -> StoreCar {
    let name = read_name(&care.model.map_or_else(|| without_end(&car.name), |m| m.name.into()));
    let engines = care.model.map_or(&[][..], |m| m.engines);
    let engine = engines.iter().find(|e| Some(e.id) == care.plan.as_ref().and_then(|p| p.engine.as_deref())).map(|e| e.name);
    StoreCar {
        year: name.year,
        model: name.make.as_ref().map(|_| name.model),
        make: name.make,
        engine: (care.model.is_none() || engines.len() > 1).then_some(engine),
    }
}
/// A part, or what the owner typed.
pub fn stores_for(wanted: &Wanted, car: &CarRecord, care: &Known) -> Vec<Offer> {
    let StoreCar { year, make, model, engine } = store_car(car, care);
    let (fits, other) = number_for(wanted, care);
    let (part, supply) = match wanted {
        Wanted::Words(w) => (w.as_str(), None),
        Wanted::Supply(s) => (s.name, Some(s.id)),
    };
    let mut asked = Search { year: year.as_deref(), make: make.as_deref(), model: model.as_deref(), engine: engine.flatten(), part, supply, fits: None };
    STORES
        .iter()
        .filter(|s| s.makes.is_none_or(|makes| make.as_ref().is_some_and(|m| makes.contains(&m.to_lowercase().as_str()))))
        .filter_map(|s| {
            // Both find a number of any brand better than the name of the part.
            asked.fits = fits.as_deref().filter(|_| !other || matches!(s.id, "amazon" | "ebay"));
            (s.link)(&asked).map(|link| Offer { store: s, link })
        })
        .collect()
}
/// What to type into the search of a store by hand: 'ACDelco PF47', or 'oil filter' if no number says it all.
pub fn words_for(wanted: &Wanted, care: &Known) -> String {
    let (fits, other) = number_for(wanted, care);
    fits.filter(|_| !other).unwrap_or_else(|| match wanted {
        Wanted::Words(w) => w.clone(),
        Wanted::Supply(s) => lower(s.name),
    })
}
fn number_for(wanted: &Wanted, care: &Known) -> (Option<String>, bool) {
    let Wanted::Supply(s) = wanted else { return (None, false) };
    let known = fits_of(s, care, None);
    (asked_for(s, &known, care), known.iter().any(is_other_brand))
}
/// By a number of the carmaker, every store finds what fits. By one of another brand, a catalog sorted by car would only
/// show that brand, and a dealer nothing at all.
fn is_other_brand(f: &Fit) -> bool {
    f.source.is == From::Catalog && !re!(r"^(?:ACDelco|GM|Honda) ").test(&f.value)
}
/// 'ACDelco PF47' finds the filter by itself. '194' needs words next to it: '194 side marker bulb'.
fn asked_for(s: &Supply, known: &[Fit], care: &Known) -> Option<String> {
    let clear = clear_fit(s, known)?;
    // Two lengths of wiper blades are two searches.
    if !values_of(s, care.model).contains(&clear) {
        return None;
    }
    let parts = fact_parts(&clear, Units::Us);
    let mut value = if parts.head.is_empty() { clear } else { parts.head };
    if !parts.unit.is_empty() {
        value.push(' ');
        value.push_str(&parts.unit)
    }
    if re!(r"^\p{L}+ ", "u").test(&value) && numbers_for(care.model).iter().any(|n| n.supply == s.id && n.is.test(&value)) {
        return Some(value);
    }
    let lower = value.to_lowercase();
    for word in s.name.to_lowercase().split(' ').filter(|w| !lower.contains(w)) {
        value.push(' ');
        value.push_str(word)
    }
    Some(value)
}
#[derive(Deserialize)]
struct ForCar {
    car: CarRecord,
    care: Known,
}

#[test]
fn stores_for_a_filter_when_the_engine_is_unknown() {
    use crate::{finder::supplies::supply_of, js::Date, models::model_of, records::new_car};
    let car = new_car("2008 Pontiac Torrent", Some(Date(0)));
    let care = Known { model: model_of(&car.name), plan: None };
    let wanted = Wanted::Supply(supply_of("oil-filter").expect("oil filter"));
    let offers = stores_for(&wanted, &car, &care);
    assert_eq!(offers.iter().map(|o| o.store.id).collect::<Vec<_>>(), ["rockauto", "autozone", "oreilly", "napa", "amazon", "ebay", "gm-parts"]);
    assert_eq!(offers[0].link, "https://www.rockauto.com/en/catalog/pontiac,2008,torrent");
    assert_eq!(offers[6].link, "https://parts.gmparts.com/search?query=Oil%20filter");
}

bridge! {
"storeCar"=>|g|{let n=g.get::<ForCar>(0)?;say(store_car(&n.car,&n.care))},
"storesFor"=>|g|{let n=g.get::<ForCar>(1)?;say(stores_for(&g.get(0)?,&n.car,&n.care))},
"wordsFor"=>|g|say(words_for(&g.get(0)?,&g.get::<ForCar>(1)?.care)),
}
