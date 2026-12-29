//! Where in the car a code or a reading points to, in words for owners who aren’t mechanics.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SystemId {
    Engine,
    Air,
    Fuel,
    Exhaust,
    Cooling,
    Electrical,
    Transmission,
    Hybrid,
    Wheels,
    Body,
}
/// Something an owner could point at under the hood.
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaceInfo {
    pub id: &'static str,
    pub system: SystemId,
    /// 'Catalytic converter'
    pub name: &'static str,
    /// One sentence: what it does.
    pub what: &'static str,
    /// What lights up in the 3D car. Never empty.
    pub parts: &'static [&'static str],
    /// Ids of the readings that say something about it. See SHOWN in readings.ts.
    pub readings: &'static [&'static str],
    /// The engine's computer doesn't watch it, so no check-up can say how it is.
    pub blind: Option<bool>,
}
/// Every place, with every part of the 3D cars in exactly one of them.
pub static PLACES: &[PlaceInfo] = &[
    PlaceInfo {
        id: "engine",
        system: SystemId::Engine,
        name: "Engine",
        what: "Burns fuel to drive the car.",
        parts: &["engine"],
        readings: &["rpm", "load", "oil_temperature", "timing"],
        blind: None,
    },
    PlaceInfo {
        id: "coils",
        system: SystemId::Engine,
        name: "Spark plugs and coils",
        what: "The coils make high voltage, and the plugs turn it into the spark that lights the fuel.",
        parts: &["coil-1", "coil-2", "coil-3", "coil-4", "coil-5", "coil-6", "coil-7", "coil-8"],
        readings: &["rpm", "load", "timing"],
        blind: None,
    },
    PlaceInfo {
        id: "crank-sensor",
        system: SystemId::Engine,
        name: "Crankshaft sensor",
        what: "Tells the computer how fast the engine turns.",
        parts: &["sensor-crank"],
        readings: &["rpm"],
        blind: None,
    },
    PlaceInfo {
        id: "cam-sensor",
        system: SystemId::Engine,
        name: "Camshaft sensor",
        what: "Tells the computer when the valves open.",
        parts: &["sensor-cam"],
        readings: &[],
        blind: None,
    },
    PlaceInfo {
        id: "valve-timing",
        system: SystemId::Engine,
        name: "Valve timing",
        what: "Lets the valves open earlier or later, for more power or less fuel.",
        parts: &["valve-timing"],
        readings: &["rpm", "load"],
        blind: None,
    },
    PlaceInfo {
        id: "knock-sensor",
        system: SystemId::Engine,
        name: "Knock sensor",
        what: "Listens for fuel that burns at the wrong moment.",
        parts: &["sensor-knock"],
        readings: &["timing"],
        blind: None,
    },
    PlaceInfo {
        id: "oil-sensor",
        system: SystemId::Engine,
        name: "Oil pressure sensor",
        what: "Warns when the oil that protects the engine loses its pressure.",
        parts: &["sensor-oil"],
        readings: &["oil_temperature"],
        blind: None,
    },
    PlaceInfo {
        id: "oil",
        system: SystemId::Engine,
        name: "Engine oil",
        what: "Keeps the moving parts of the engine from rubbing on each other.",
        parts: &["oil-cap"],
        readings: &["oil_temperature"],
        blind: Some(true),
    },
    PlaceInfo {
        id: "oil-filter",
        system: SystemId::Engine,
        name: "Oil filter",
        what: "Catches the dirt in the oil.",
        parts: &["oil-filter"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "drive-belt",
        system: SystemId::Engine,
        name: "Drive belt",
        what: "Lets the engine turn the alternator and other helpers.",
        parts: &["belt"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "air-filter",
        system: SystemId::Air,
        name: "Air filter",
        what: "Keeps dust out of the engine.",
        parts: &["airbox"],
        readings: &["air_flow"],
        blind: None,
    },
    PlaceInfo {
        id: "air-flow-sensor",
        system: SystemId::Air,
        name: "Air flow sensor",
        what: "Measures how much air the engine breathes in.",
        parts: &["sensor-airflow"],
        readings: &["air_flow", "intake_temperature"],
        blind: None,
    },
    PlaceInfo {
        id: "intake-hose",
        system: SystemId::Air,
        name: "Intake hose",
        what: "Carries clean air from the filter to the engine.",
        parts: &["intake-pipe"],
        readings: &["long_trim_1", "long_trim_2", "air_flow"],
        blind: None,
    },
    PlaceInfo {
        id: "throttle",
        system: SystemId::Air,
        name: "Throttle",
        what: "Opens when you press the gas pedal, so the engine gets more air.",
        parts: &["throttle"],
        readings: &["throttle", "rpm"],
        blind: None,
    },
    PlaceInfo {
        id: "intake-manifold",
        system: SystemId::Air,
        name: "Intake manifold",
        what: "Shares the air out among the cylinders.",
        parts: &["intake-manifold"],
        readings: &["manifold_pressure", "long_trim_1", "long_trim_2"],
        blind: None,
    },
    PlaceInfo {
        id: "pressure-sensor",
        system: SystemId::Air,
        name: "Manifold pressure sensor",
        what: "Measures the air pressure just before the cylinders.",
        parts: &["sensor-pressure"],
        readings: &["manifold_pressure", "outside_pressure"],
        blind: None,
    },
    PlaceInfo {
        id: "fuel-tank",
        system: SystemId::Fuel,
        name: "Fuel tank",
        what: "Holds the fuel and tells the gauge how much is left.",
        parts: &["fuel-tank"],
        readings: &["fuel_level"],
        blind: None,
    },
    PlaceInfo {
        id: "fuel-cap",
        system: SystemId::Fuel,
        name: "Fuel cap",
        what: "Seals the tank, so no fuel vapor gets out.",
        parts: &["fuel-cap"],
        readings: &[],
        blind: None,
    },
    PlaceInfo {
        id: "fuel-pump",
        system: SystemId::Fuel,
        name: "Fuel pump",
        what: "Pushes the fuel from the tank to the engine.",
        parts: &["fuel-pump"],
        readings: &["fuel_pressure", "fuel_rail_pressure"],
        blind: None,
    },
    PlaceInfo {
        id: "fuel-line",
        system: SystemId::Fuel,
        name: "Fuel line",
        what: "Brings the fuel to the engine, on some cars through a filter.",
        parts: &["fuel-line"],
        readings: &["fuel_pressure", "fuel_rail_pressure"],
        blind: None,
    },
    PlaceInfo {
        id: "injectors",
        system: SystemId::Fuel,
        name: "Fuel injectors",
        what: "Spray just the right amount of fuel into the engine.",
        parts: &["fuel-rail"],
        readings: &["long_trim_1", "long_trim_2", "fuel_rail_pressure", "fuel_rate"],
        blind: None,
    },
    PlaceInfo {
        id: "vapor-canister",
        system: SystemId::Fuel,
        name: "Charcoal canister",
        what: "Soaks up fuel vapor from the tank until the engine can burn it.",
        parts: &["vapor-canister"],
        readings: &["purge"],
        blind: None,
    },
    PlaceInfo {
        id: "vapor-lines",
        system: SystemId::Fuel,
        name: "Vapor lines",
        what: "Carry fuel vapor from the tank to the engine.",
        parts: &["vapor-line"],
        readings: &["purge"],
        blind: None,
    },
    PlaceInfo {
        id: "purge-valve",
        system: SystemId::Fuel,
        name: "Purge valve",
        what: "Opens to let the stored fuel vapor into the engine.",
        parts: &["valve-purge"],
        readings: &["purge"],
        blind: None,
    },
    PlaceInfo {
        id: "exhaust-manifold",
        system: SystemId::Exhaust,
        name: "Exhaust manifold",
        what: "Collects the exhaust from the cylinders.",
        parts: &["exhaust-manifold"],
        readings: &[],
        blind: None,
    },
    PlaceInfo {
        id: "front-oxygen",
        system: SystemId::Exhaust,
        name: "Front oxygen sensor",
        what: "Tells the computer whether the engine gets too much or too little fuel.",
        parts: &["o2-front-1", "o2-front-2"],
        readings: &["front_oxygen_1", "front_oxygen_2", "lambda_1", "lambda_wanted"],
        blind: None,
    },
    PlaceInfo {
        id: "catalyst",
        system: SystemId::Exhaust,
        name: "Catalytic converter",
        what: "Cleans the exhaust before it leaves the car.",
        parts: &["catalyst"],
        readings: &["catalyst_1", "catalyst_2", "rear_oxygen_1", "rear_oxygen_2"],
        blind: None,
    },
    PlaceInfo {
        id: "rear-oxygen",
        system: SystemId::Exhaust,
        name: "Rear oxygen sensor",
        what: "Checks how well the catalytic converter cleans.",
        parts: &["o2-rear-1", "o2-rear-2"],
        readings: &["rear_oxygen_1", "rear_oxygen_2"],
        blind: None,
    },
    PlaceInfo {
        id: "exhaust-pipe",
        system: SystemId::Exhaust,
        name: "Exhaust pipe and muffler",
        what: "Take the exhaust to the back of the car and keep it quiet.",
        parts: &["exhaust-pipe", "silencer"],
        readings: &[],
        blind: None,
    },
    PlaceInfo {
        id: "recirculation",
        system: SystemId::Exhaust,
        name: "Exhaust recirculation valve",
        what: "On cars that have one, it feeds a little exhaust back into the engine, so the fuel burns less hot.",
        parts: &["valve-recirculation"],
        readings: &["recirculation"],
        blind: None,
    },
    PlaceInfo {
        id: "air-pump",
        system: SystemId::Exhaust,
        name: "Secondary air pump",
        what: "On cars that have one, it blows fresh air into the exhaust after a cold start, to clean it sooner.",
        parts: &["air-pump"],
        readings: &[],
        blind: None,
    },
    PlaceInfo {
        id: "radiator",
        system: SystemId::Cooling,
        name: "Radiator",
        what: "Lets the heat of the engine out into the air.",
        parts: &["radiator"],
        readings: &["coolant"],
        blind: None,
    },
    PlaceInfo {
        id: "fan",
        system: SystemId::Cooling,
        name: "Cooling fan",
        what: "Pulls air through the radiator when the car is slow or standing.",
        parts: &["fan"],
        readings: &["coolant"],
        blind: None,
    },
    PlaceInfo {
        id: "coolant-hoses",
        system: SystemId::Cooling,
        name: "Coolant hoses",
        what: "Carry coolant between the engine and the radiator.",
        parts: &["coolant-hoses"],
        readings: &["coolant"],
        blind: None,
    },
    PlaceInfo {
        id: "coolant-tank",
        system: SystemId::Cooling,
        name: "Coolant tank",
        what: "Holds spare coolant and shows how much there is.",
        parts: &["expansion-tank"],
        readings: &["coolant"],
        blind: None,
    },
    PlaceInfo {
        id: "thermostat",
        system: SystemId::Cooling,
        name: "Thermostat",
        what: "Holds the coolant back until the engine is warm.",
        parts: &["thermostat"],
        readings: &["coolant"],
        blind: None,
    },
    PlaceInfo {
        id: "coolant-sensor",
        system: SystemId::Cooling,
        name: "Coolant temperature sensor",
        what: "Measures how hot the engine gets.",
        parts: &["sensor-coolant"],
        readings: &["coolant"],
        blind: None,
    },
    PlaceInfo {
        id: "battery",
        system: SystemId::Electrical,
        name: "12-volt battery",
        what: "Powers everything electric until the engine runs.",
        parts: &["battery"],
        readings: &["voltage", "plug_voltage"],
        blind: None,
    },
    PlaceInfo {
        id: "alternator",
        system: SystemId::Electrical,
        name: "Alternator",
        what: "Charges the battery while the engine runs.",
        parts: &["alternator"],
        readings: &["voltage", "plug_voltage"],
        blind: None,
    },
    PlaceInfo {
        id: "starter",
        system: SystemId::Electrical,
        name: "Starter",
        what: "Turns the engine until it runs by itself.",
        parts: &["starter"],
        readings: &["voltage", "plug_voltage"],
        blind: None,
    },
    PlaceInfo {
        id: "fuses",
        system: SystemId::Electrical,
        name: "Fuses and relays",
        what: "Fuses cut the power when too much flows, and relays switch it on and off.",
        parts: &["main-fuses", "fuse-box"],
        readings: &[],
        blind: None,
    },
    PlaceInfo {
        id: "ground",
        system: SystemId::Electrical,
        name: "Ground cable",
        what: "Ties the battery to the metal body of the car, which carries the current back.",
        parts: &["ground"],
        readings: &["voltage", "plug_voltage"],
        blind: None,
    },
    PlaceInfo {
        id: "wiring",
        system: SystemId::Electrical,
        name: "Wiring",
        what: "Connects the sensors with the computers.",
        parts: &["wiring"],
        readings: &[],
        blind: None,
    },
    PlaceInfo {
        id: "engine-computer",
        system: SystemId::Electrical,
        name: "Engine computer",
        what: "Runs the engine and stores the trouble codes.",
        parts: &["engine-computer"],
        readings: &[],
        blind: None,
    },
    PlaceInfo {
        id: "diagnostic-plug",
        system: SystemId::Electrical,
        name: "Diagnostic socket",
        what: "Where your adapter plugs in.",
        parts: &["diagnostic-plug"],
        readings: &["plug_voltage"],
        blind: None,
    },
    PlaceInfo {
        id: "transmission",
        system: SystemId::Transmission,
        name: "Transmission",
        what: "Passes the power of the engine on to the wheels in the right gear.",
        parts: &["gearbox"],
        readings: &["speed", "rpm"],
        blind: None,
    },
    PlaceInfo {
        id: "speed-sensor",
        system: SystemId::Transmission,
        name: "Speed sensor",
        what: "Tells the computer how fast the car is going.",
        parts: &["sensor-speed"],
        readings: &["speed"],
        blind: None,
    },
    PlaceInfo {
        id: "drive-shafts",
        system: SystemId::Transmission,
        name: "Drive shafts",
        what: "Carry the power from the transmission to the wheels.",
        parts: &["axle-shafts", "prop-shaft", "rear-axle"],
        readings: &["speed"],
        blind: None,
    },
    PlaceInfo {
        id: "motor",
        system: SystemId::Hybrid,
        name: "Electric motor",
        what: "Helps drive the car and charges the battery when you brake.",
        parts: &["motor"],
        readings: &["hybrid_battery"],
        blind: None,
    },
    PlaceInfo {
        id: "inverter",
        system: SystemId::Hybrid,
        name: "Inverter",
        what: "Turns the power of the hybrid battery into the kind the motor needs, and often charges the 12-volt battery too.",
        parts: &["inverter"],
        readings: &["hybrid_battery", "voltage"],
        blind: None,
    },
    PlaceInfo {
        id: "hybrid-battery",
        system: SystemId::Hybrid,
        name: "Hybrid battery",
        what: "Stores the power for the electric motor.",
        parts: &["hybrid-battery"],
        readings: &["hybrid_battery"],
        blind: None,
    },
    PlaceInfo {
        id: "high-voltage-cables",
        system: SystemId::Hybrid,
        name: "High-voltage cables",
        what: "The orange cables between battery, inverter, motor and air conditioning, which nobody but a trained shop should touch.",
        parts: &["hybrid-cable"],
        readings: &[],
        blind: None,
    },
    PlaceInfo {
        id: "tires",
        system: SystemId::Wheels,
        name: "Tires",
        what: "The only parts of the car that touch the road.",
        parts: &["tires"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "front-brakes",
        system: SystemId::Wheels,
        name: "Front brakes",
        what: "Do most of the work when the car slows down.",
        parts: &["brakes-front"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "rear-brakes",
        system: SystemId::Wheels,
        name: "Rear brakes",
        what: "Help the front brakes, and on most cars hold the parked car.",
        parts: &["brakes-rear"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "brake-fluid",
        system: SystemId::Wheels,
        name: "Brake fluid",
        what: "Carries the push of your foot to the brakes.",
        parts: &["brake-fluid"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "front-suspension",
        system: SystemId::Wheels,
        name: "Front suspension",
        what: "Springs, shock absorbers and arms that keep the front wheels on the road.",
        parts: &["suspension-front"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "rear-suspension",
        system: SystemId::Wheels,
        name: "Rear suspension",
        what: "Springs, shock absorbers and arms that keep the rear wheels on the road.",
        parts: &["suspension-rear"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "steering",
        system: SystemId::Wheels,
        name: "Steering",
        what: "Turns the front wheels.",
        parts: &["steering"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "headlights",
        system: SystemId::Body,
        name: "Headlights",
        what: "Light the road, and hold the front turn signals on most cars.",
        parts: &["headlights"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "taillights",
        system: SystemId::Body,
        name: "Taillights",
        what: "Show others where you are, when you brake and where you turn.",
        parts: &["taillights"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "wipers",
        system: SystemId::Body,
        name: "Wipers",
        what: "Keep the windshield clear.",
        parts: &["wipers"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "washer-fluid",
        system: SystemId::Body,
        name: "Washer fluid",
        what: "Sprays the windshield clean.",
        parts: &["washer-tank"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "cabin-filter",
        system: SystemId::Body,
        name: "Cabin air filter",
        what: "Keeps dust and pollen out of the air you breathe in the car.",
        parts: &["cabin-filter"],
        readings: &[],
        blind: Some(true),
    },
    PlaceInfo {
        id: "air-conditioning",
        system: SystemId::Body,
        name: "Air conditioning",
        what: "Cools and dries the air in the car.",
        parts: &["ac-compressor"],
        readings: &[],
        blind: Some(true),
    },
];
pub const SYSTEMS: &[(SystemId, &str)] = &[
    (SystemId::Engine, "Engine"),
    (SystemId::Air, "Air intake"),
    (SystemId::Fuel, "Fuel"),
    (SystemId::Exhaust, "Exhaust"),
    (SystemId::Cooling, "Cooling"),
    (SystemId::Electrical, "Electrical"),
    (SystemId::Transmission, "Transmission"),
    (SystemId::Hybrid, "Hybrid drive"),
    (SystemId::Wheels, "Wheels, brakes and steering"),
    (SystemId::Body, "Body and comfort"),
];
impl SystemId {
    pub fn as_str(self) -> &'static str {
        match self {
            SystemId::Engine => "engine",
            SystemId::Air => "air",
            SystemId::Fuel => "fuel",
            SystemId::Exhaust => "exhaust",
            SystemId::Cooling => "cooling",
            SystemId::Electrical => "electrical",
            SystemId::Transmission => "transmission",
            SystemId::Hybrid => "hybrid",
            SystemId::Wheels => "wheels",
            SystemId::Body => "body",
        }
    }
}
/// The self-tests that would find a fault. Until they have run, no code means nothing. The names are those in readings.ts.
pub const TESTS: &[(SystemId, &[&str])] = &[
    (SystemId::Engine, &["Misfires", "Components"]),
    (SystemId::Air, &["Components", "Boost pressure"]),
    (SystemId::Fuel, &["Fuel system", "Fuel vapor system"]),
    (
        SystemId::Exhaust,
        &[
            "Catalytic converter",
            "Heated catalyst",
            "Secondary air",
            "Oxygen sensors",
            "Oxygen sensor heaters",
            "Exhaust recirculation or valve timing",
            "Particle filter",
            "Hydrocarbon catalyst",
            "NOx treatment",
            "Exhaust sensors",
        ],
    ),
    (SystemId::Cooling, &["Components"]),
];
/// Readings without which nothing can be said about a system. One of them is enough.
pub const NEEDED: &[(SystemId, &[&str])] = &[(SystemId::Cooling, &["coolant"]), (SystemId::Electrical, &["voltage", "plug_voltage"])];
/// What is not the same without an engine.
fn electric(p: &mut Place) {
    match p.id.as_str() {
        "motor" => {
            p.what = "Drives the car and charges the battery when you brake.".into();
        }
        "inverter" => {
            p.what = "Turns the power of the drive battery into the kind the motor needs.".into();
        }
        "hybrid-battery" => {
            p.name = "Drive battery".into();
        }
        _ => {}
    }
}
use crate::sort::InOrder;
use crate::{
    checks::CHECKS,
    codes::{bank_in, cylinder_in, names_coil},
    compare::{CodeNow, Noticed, codes_now, rules_of_thumb},
    format::Units,
    js::Num,
    looks::{Engine, Kind, Looks, advice_for},
    parts::parts_of,
    records::{CheckUp, CodeList, EngineState},
    same::Same,
    stories::{Advice, STORIES, Story, rule_id, story_of, story_of_rule},
    words::listed,
};
use indexmap::{IndexMap, IndexSet};
use serde::{Deserialize, Serialize};

#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Place {
    pub id: String,
    pub system: SystemId,
    pub name: String,
    pub what: String,
    pub parts: Vec<String>,
    pub readings: Vec<String>,
    pub blind: Option<bool>,
}
/// A common cause, never a verdict.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Suspect {
    /// 'Cracked hose after the air flow sensor'
    pub text: String,
    /// None if the 3D car has no such part.
    #[serialize_always]
    pub place: Option<Place>,
    /// How the owner can tell without special tools. Missing if that takes a shop.
    pub check: Option<String>,
    /// What usually fixes it, if jobs.ts has it.
    pub job: Option<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Driving {
    pub advice: Advice,
    pub text: String,
}
/// One thing that needs a look. Codes that tell the same story, such as P0171 and P0174, are one problem.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Problem {
    /// The first code, or a fixed name such as 'overheating'.
    pub id: String,
    /// Empty if a reading gave it away and not a code.
    pub codes: Vec<CodeNow>,
    /// A few everyday words: 'Engine runs lean'.
    pub title: String,
    /// What that means, in one or two sentences.
    pub means: String,
    /// Ids of the readings that belong to the story, the most telling one first.
    pub readings: Vec<String>,
    /// Where the car itself points. None if the 3D car has no such part.
    pub main: Option<Place>,
    /// The usual suspects that are left, the easiest and cheapest to check first.
    pub suspects: Vec<Suspect>,
    /// Those the owner has checked and found fine.
    pub ruled_out: Vec<String>,
    /// Only where it is well established.
    pub driving: Option<Driving>,
    /// What the picture can't know, such as which side is bank 1.
    pub note: Option<String>,
}
#[derive(Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum State {
    Look,
    Quiet,
    NoAnswer,
}
#[derive(Serialize)]
pub struct SystemNow {
    pub id: SystemId,
    pub name: &'static str,
    /// No answer means the car didn't say. That is not good news.
    pub state: State,
    /// The state in a few words.
    pub text: String,
    pub places: Vec<Place>,
}
pub fn system_name(id: SystemId, electric: bool) -> &'static str {
    if electric && id == SystemId::Hybrid { "Electric drive" } else { SYSTEMS.iter().find(|(k, _)| *k == id).map_or(id.as_str(), |(_, v)| v) }
}
pub fn is_place_id(id: &str) -> bool {
    system_of(id).is_some()
        || matches!(
            id,
            "constructor"
                | "__proto__"
                | "toString"
                | "valueOf"
                | "hasOwnProperty"
                | "toLocaleString"
                | "isPrototypeOf"
                | "propertyIsEnumerable"
                | "__defineGetter__"
                | "__defineSetter__"
                | "__lookupGetter__"
                | "__lookupSetter__"
        )
}
pub fn system_of(id: &str) -> Option<SystemId> {
    PLACES.iter().find(|p| p.id == id).map(|p| p.system)
}
/// Every place this car's model has.
pub fn place_infos(car: &Kind) -> Vec<&'static PlaceInfo> {
    let has = parts_of(car);
    PLACES.iter().filter(|p| p.parts.iter().any(|id| has.contains(id))).collect()
}
pub fn places_of(car: &Kind) -> Vec<Place> {
    let has = parts_of(car);
    PLACES
        .iter()
        .filter_map(|p| {
            let parts: Vec<_> = p.parts.iter().filter(|id| has.contains(**id)).map(|s| s.to_string()).collect();
            if parts.is_empty() {
                return None;
            }
            let mut place = Place {
                id: p.id.into(),
                system: p.system,
                name: p.name.into(),
                what: p.what.into(),
                parts,
                readings: p.readings.iter().map(|s| s.to_string()).collect(),
                blind: p.blind,
            };
            if car.electric == Some(true) {
                electric(&mut place)
            }
            Some(place)
        })
        .collect()
}
/// The place a clicked part belongs to.
pub fn place_at(part: &str, looks: &Looks) -> Option<Place> {
    places_of(looks).into_iter().find(|p| p.parts.iter().any(|s| s == part))
}
const MOST_SUSPECTS: usize = 5;
const MOST_NOTES: usize = 2;
const LISTS: [CodeList; 3] = [CodeList::Stored, CodeList::Pending, CodeList::Permanent];
/// One code or one finding, and the story it belongs to.
struct Clue {
    story: &'static Story,
    code: Option<CodeNow>,
    noticed: Option<Noticed>,
}
struct Found {
    problem: Problem,
    /// Several if the code could belong to any of them.
    systems: Vec<SystemId>,
    /// The lower, the more serious.
    rank: usize,
}
/// What needs a look, most serious first. The earlier check-ups are newest first.
pub fn problems_of(check_up: &CheckUp, earlier: &[Same<CheckUp>], units: Units, looks: &Looks) -> Vec<Problem> {
    find(check_up, earlier, units, looks).into_iter().map(|f| f.problem).collect()
}
fn find(check_up: &CheckUp, earlier: &[Same<CheckUp>], units: Units, looks: &Looks) -> Vec<Found> {
    let mut clues: Vec<_> = codes_now(check_up, earlier)
        .into_iter()
        .map(|code| Clue { story: story_of(&code.code), code: Some(code), noticed: None })
        .chain(rules_of_thumb(check_up, units).into_iter().map(|n| Clue { story: story_of_rule(n.rule), code: None, noticed: Some(n) }))
        .collect();
    clues.order_by_key(|c| STORIES.iter().position(|s| std::ptr::eq(s, c.story)));
    let mut groups = IndexMap::new();
    for clue in clues {
        groups.entry(clue.story.group.unwrap_or(clue.story.title)).or_insert_with(Vec::new).push(clue)
    }
    let mut found: Vec<_> = groups.values().filter_map(|group| tell(group, check_up, looks)).collect();
    found.order_by_key(|f| f.rank);
    found
}
/// Turns the clues of one group into one problem, in the words of the story that comes first in STORIES.
fn tell(clues: &[Clue], check_up: &CheckUp, looks: &Looks) -> Option<Found> {
    // A code that is only permanent waits for the car to see that the fault is gone. It has a say only if nothing newer does.
    let (mut told, mut permanent): (Vec<_>, Vec<_>) = clues.iter().partition(|c| c.code.as_ref().is_none_or(|code| code.state != CodeList::Permanent));
    let fresh = !told.is_empty();
    if !fresh {
        std::mem::swap(&mut told, &mut permanent)
    }
    let codes: Vec<_> = told.iter().chain(&permanent).filter_map(|c| c.code.clone()).collect();
    let noticed: Vec<_> = told.iter().filter_map(|c| c.noticed.as_ref()).collect();
    let mut stories: Vec<&Story> = vec![];
    for clue in &told {
        if !stories.iter().any(|&s| std::ptr::eq::<Story>(s, clue.story)) {
            stories.push(clue.story)
        }
    }
    let story = *stories.first()?;
    let meanings: Vec<_> = told.iter().filter_map(|c| c.code.as_ref().map(|code| code.meaning.as_str())).collect();
    let cylinders = ascending(meanings.iter().filter_map(|m| cylinder_in(m)));
    let banks = ascending(meanings.iter().filter_map(|m| bank_in(m)).chain(noticed.iter().filter_map(|n| n.bank)));
    let mut places = places_of(looks);
    let mut drawn = 0;
    if let Some(coils) = places.iter_mut().find(|p| p.id == "coils") {
        let parts: Vec<_> =
            coils.parts.iter().filter(|p| p.strip_prefix("coil-").is_some_and(|n| cylinders.contains(&crate::js::num::number(n)))).cloned().collect();
        drawn = parts.len();
        if drawn > 0 && drawn == cylinders.len() && !has_two_banks(looks) {
            coils.parts = parts
        }
    }
    let place_of = |id: &str| places.iter().find(|p| p.id == id).cloned();
    let main = story.place.as_ref().and_then(|ids| ids.list().iter().find_map(|id| place_of(id)));
    let mut suspects = IndexMap::new();
    // The easiest of every story first, then the second easiest and so on.
    let mut usual: Vec<_> = stories.iter().flat_map(|s| s.suspects.unwrap_or_default().iter().enumerate()).collect();
    usual.order_by_key(|(position, _)| *position);
    for (_, &(text, id)) in usual {
        if suspects.len() >= MOST_SUSPECTS {
            break;
        }
        let place = id.and_then(place_of);
        if id.is_some() && place.is_none() {
            continue;
        }
        let check = CHECKS.iter().find(|(k, _)| *k == text).map(|(_, v)| v);
        suspects.insert(
            text,
            Suspect {
                text: text.into(),
                place,
                check: check.and_then(|c| c.check).map(|s| advice_for(s, looks)),
                job: check.and_then(|c| c.job).map(Into::into),
            },
        );
    }
    let urgent: Vec<_> = stories.iter().filter_map(|s| s.driving.filter(|_| fresh)).collect();
    let driving = urgent.iter().find(|d| d.advice == Advice::Stop).or(urgent.first()).map(|d| Driving { advice: d.advice, text: d.text.into() });
    let state = told.iter().map(|c| c.code.as_ref().and_then(|v| LISTS.iter().position(|s| *s == v.state)).unwrap_or(0)).min().unwrap_or(0);
    let notes: IndexSet<String> = cylinder_notes(&cylinders, drawn, &meanings, looks)
        .into_iter()
        .chain(bank_notes(&banks, check_up, looks))
        .chain(stories.iter().filter_map(|s| s.note.map(String::from)))
        .collect();
    let note = notes.into_iter().take(MOST_NOTES).collect::<Vec<_>>().join(" ");
    let systems = if let Some(p) = &main {
        vec![p.system]
    } else {
        let ids = story.system.as_ref().map(|s| s.list()).unwrap_or_default();
        if ids == ["any"] {
            SYSTEMS.iter().map(|(k, _)| *k).collect()
        } else {
            ids.iter().filter_map(|s| SYSTEMS.iter().find(|(k, _)| k.as_str() == *s).map(|(k, _)| *k)).collect()
        }
    };
    let rank = match driving.as_ref().map(|d| d.advice) {
        Some(Advice::Stop) => 0,
        Some(Advice::Soon) => 1,
        None => 2 + state,
    };
    Some(Found {
        problem: Problem {
            id: codes.first().map(|c| c.code.as_str()).or_else(|| noticed.first().map(|n| rule_id(n.rule))).unwrap_or(story.title).into(),
            codes,
            title: match (cylinders.as_slice(), story.cylinder) {
                ([c], Some(title)) => title.replacen('#', &Num(*c).to_string(), 1),
                _ => story.title.into(),
            },
            means: std::iter::once(story.means.to_owned()).chain(stories.iter().filter_map(|s| measured_by(s, &noticed))).collect::<Vec<_>>().join(" "),
            readings: readings_of(&stories, &banks).into_iter().filter(|id| check_up.readings.contains_key(id)).collect(),
            main,
            suspects: suspects.into_values().collect(),
            ruled_out: vec![],
            driving,
            note: (!note.is_empty()).then_some(note),
        },
        systems,
        rank,
    })
}
/// Every number once.
fn ascending(numbers: impl Iterator<Item = f64>) -> Vec<f64> {
    let mut v: Vec<_> = numbers.collect();
    v.order_by(f64::total_cmp);
    v.dedup();
    v
}
fn has_two_banks(looks: &Looks) -> bool {
    matches!(looks.engine, Engine::Six | Engine::Eight)
}
/// 'The coolant is at 244 °F.'
fn measured_by(story: &Story, noticed: &[&Noticed]) -> Option<String> {
    let measured = story.measured?;
    let values: Vec<_> = noticed.iter().filter(|n| Some(n.rule) == story.rule).map(|n| re!(r"^[+−]").replace(&n.value, "")).collect();
    (!values.is_empty()).then(|| measured.replacen("{}", &values.join(" and "), 1))
}
fn readings_of(stories: &[&Story], banks: &[f64]) -> IndexSet<String> {
    let sides = if banks.is_empty() { &[1., 2.][..] } else { banks };
    let mut ids = IndexSet::new();
    for id in stories.iter().flat_map(|s| s.readings.unwrap_or_default()) {
        if id.contains('#') {
            for b in sides {
                ids.insert(id.replacen('#', &Num(*b).to_string(), 1));
            }
        } else {
            ids.insert(id.to_string());
        }
    }
    ids
}
/// How to find the cylinders in the real engine. One sentence each.
fn cylinder_notes(cylinders: &[f64], drawn: usize, meanings: &[&str], looks: &Looks) -> Vec<String> {
    if cylinders.is_empty() {
        return vec![];
    }
    let mut notes = vec![];
    if meanings.iter().any(|m| names_coil(m)) {
        notes.push("Coil letters usually follow the cylinders, so A is cylinder 1 and B is cylinder 2.".into());
    }
    let wanted =
        format!("{} {}", if cylinders.len() > 1 { "numbers" } else { "number" }, listed(&cylinders.iter().map(|n| Num(*n).to_string()).collect::<Vec<_>>()));
    notes.push(if drawn < cylinders.len() {
        format!("The picture has fewer cylinders than your car, so look up the order of your engine to find {wanted}.")
    } else if has_two_banks(looks) {
        format!("Makers count the cylinders of a V engine differently, so look up the order of yours to find {wanted}.")
    } else {
        "Cylinder 1 is usually at the belt end, away from the transmission, but boxer engines such as Subaru’s count differently.".into()
    });
    notes
}
/// What bank 1 and 2 are. One sentence each.
fn bank_notes(banks: &[f64], c: &CheckUp, looks: &Looks) -> Vec<String> {
    let Some(&bank) = banks.first() else { return vec![] };
    if !has_two_banks(looks) {
        return if banks.contains(&2.) {
            vec!["Bank 2 is the half of the engine without cylinder 1, and this picture has only one row of cylinders.".into()]
        } else {
            vec![]
        };
    }
    if banks.len() > 1 {
        return vec!["Banks 1 and 2 are the two sides of the engine, so this is about both.".into()];
    }
    let mut notes = vec![format!(
        "Bank {} is the side of the engine {} cylinder 1, and which side that is differs from engine to engine.",
        Num(bank),
        if bank == 1. { "with" } else { "without" }
    )];
    let reports = |s: &str| c.readings.keys().any(|id| id.ends_with(s));
    // Some V engines have a single sensor for both sides.
    if bank == 1. && reports("_1") && !reports("_2") {
        notes.push("Your car only reports bank 1, so here it may mean the whole engine.".into())
    }
    notes
}
/// Where standard codes and readings show only a small part of what can go wrong.
const HARDLY_VISIBLE: &[SystemId] = &[SystemId::Transmission, SystemId::Hybrid];
/// All systems a check-up can say something about, in a fixed order.
pub fn systems_now(c: &CheckUp, earlier: &[Same<CheckUp>], units: Units, looks: &Looks) -> Vec<SystemNow> {
    let found = find(c, earlier, units, looks);
    let places = places_of(looks);
    SYSTEMS
        .iter()
        .filter_map(|&(id, name)| {
            let own: Vec<_> = places.iter().filter(|p| p.blind != Some(true) && p.system == id).cloned().collect();
            if own.is_empty() {
                return None;
            }
            let mine: Vec<_> = found.iter().filter(|f| f.systems.contains(&id)).collect();
            let mut titles = mine.iter().filter(|f| f.systems.len() == 1).map(|f| &f.problem.title);
            let (state, text) = if let Some(first) = titles.next() {
                let count = titles.count();
                (State::Look, if count > 0 { format!("{first}, and {count} more") } else { first.clone() })
            } else if let Some(text) = why_unsure(id, c, mine.iter().map(|f| f.problem.codes.len()).sum()) {
                (State::NoAnswer, text)
            } else {
                (State::Quiet, if HARDLY_VISIBLE.contains(&id) { "No codes, but few faults show up here" } else { "Nothing stands out" }.into())
            };
            Some(SystemNow { id, name, state, text, places: own })
        })
        .collect()
}
/// Why no code isn't good news for a system, or None if it is. The page goes on
/// with "…, so this check-up can’t tell how it is." Strays are codes that could
/// be about this system or about another one.
fn why_unsure(id: SystemId, c: &CheckUp, strays: usize) -> Option<String> {
    let Some(stored) = &c.codes.stored else { return Some("The car didn’t answer".into()) };
    if strays > 0 {
        return Some(if strays == 1 { "One code could belong here".into() } else { format!("{strays} codes could belong here") });
    }
    if c.code_count.is_some_and(|n| n > stored.len() as f64) {
        return Some("Not all codes arrived".into());
    }
    if c.warning_light == Some(true) && stored.is_empty() {
        return Some("Warning light on, but no code says why".into());
    }
    if c.codes.pending.is_none() {
        return Some("No answer about pending codes".into());
    }
    if let Some((_, needed)) = NEEDED.iter().find(|(k, _)| *k == id)
        && !needed.iter().any(|r| c.readings.contains_key(*r))
    {
        return Some("No reading from the car".into());
    }
    if id == SystemId::Electrical && c.engine == EngineState::Unknown {
        return Some("The car didn’t report its engine speed".into());
    }
    let (_, tests) = TESTS.iter().find(|(k, _)| *k == id)?;
    let Some(done) = &c.self_tests else { return Some("The car didn’t say if its self-tests are done".into()) };
    tests.iter().any(|t| done.get(*t) == Some(&false)).then(|| "Self-test not finished yet".into())
}
#[test]
fn electric_drive_has_its_own_name() {
    assert_eq!(system_name(SystemId::Hybrid, true), "Electric drive");
}
#[derive(Deserialize)]
struct Electric {
    electric: Option<bool>,
}
bridge! {
"TESTS"=>|g|say(TESTS.iter().copied().collect::<IndexMap<_,_>>()),
"systemName"=>|g|say(system_name(g.get(0)?,g.get::<Electric>(1)?.electric==Some(true))),
"isPlaceId"=>|g|say(is_place_id(&g.get::<String>(0)?)),
"systemOf"=>|g|or_undefined(system_of(&g.get::<String>(0)?)),
"placesOf"=>|g|say(places_of(&g.get(0)?)),
"placeAt"=>|g|say(place_at(&g.get::<String>(0)?,&g.get(1)?)),
"problemsOf"=>|g|say(problems_of(&g.get(0)?,&g.get::<Vec<_>>(1)?,g.get(2)?,&g.get(3)?)),
"systemsNow"=>|g|say(systems_now(&g.get(0)?,&g.get::<Vec<_>>(1)?,g.get(2)?,&g.get(3)?)),
}
