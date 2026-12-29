/// The part that a cause of a fault or of a noise is about, by its words in checks.ts and symptom-list.ts. Only where they
/// say that the part itself is bad. A loose connector, a chafed wire, dirt and a low level take no new part.
const ABOUT: &[(&str, &str)] = &[
    ("Sticking thermostat", "thermostat"),
    ("Thermostat stuck open", "thermostat"),
    ("Thermostat that sticks open", "thermostat"),
    ("Thermostat that sticks closed", "thermostat"),
    ("The thermostat itself", "thermostat"),
    ("Worn water pump", "water-pump"),
    ("Leaking radiator", "radiator"),
    ("Cracked coolant tank or loose cap", "coolant-tank"),
    ("The fan motor itself", "cooling-fan"),
    ("The temperature sensor itself", "coolant-sensor"),
    ("Temperature sensor that reads wrong", "coolant-sensor"),
    ("The oil pressure sensor itself", "oil-sensor"),
    ("Faulty oil pressure sensor", "oil-sensor"),
    ("The ignition coil itself", "ignition-coil"),
    ("Weak ignition coil", "ignition-coil"),
    ("The camshaft sensor itself", "cam-sensor"),
    ("Faulty crankshaft sensor", "crank-sensor"),
    ("Worn pulley or tensioner of the belt", "belt-tensioner"),
    ("Loose or cracked hose between air filter and engine", "intake-hose"),
    ("The throttle motor itself", "throttle-body"),
    ("The throttle sensor itself", "throttle-body"),
    ("The fuel pump itself", "fuel-pump"),
    ("The injector itself", "fuel-injector"),
    ("Clogged fuel injector", "fuel-injector"),
    ("Leaking fuel injector", "fuel-injector"),
    ("Loose or cracked fuel cap", "gas-cap"),
    ("Sticking purge valve", "purge-valve"),
    ("The purge valve itself", "purge-valve"),
    ("The oxygen sensor itself", "front-oxygen-sensor"),
    ("Aging oxygen sensor", "front-oxygen-sensor"),
    ("The front oxygen sensor itself", "front-oxygen-sensor"),
    ("The rear oxygen sensor itself", "rear-oxygen-sensor"),
    ("Worn catalytic converter", "catalytic-converter"),
    ("Clogged catalytic converter", "catalytic-converter"),
    ("Stolen catalytic converter", "catalytic-converter"),
    ("Broken core of the catalytic converter", "catalytic-converter"),
    ("Overheated or worn catalytic converter", "catalytic-converter"),
    ("Rusted muffler or pipe", "muffler"),
    ("The alternator itself", "alternator"),
    ("Voltage regulator of the alternator", "alternator"),
    ("Alternator that no longer charges", "alternator"),
    ("The starter itself", "starter"),
    ("Worn starter", "starter"),
    ("Uneven front brake discs", "front-rotors"),
    ("Uneven rear brake discs or drums", "rear-rotors"),
    ("Tire sensor with an empty battery", "tire-sensor"),
    ("Dirty or damaged sensor at a wheel", "wheel-speed-sensor"),
    ("Worn front wheel bearing", "wheel-bearing"),
    ("Worn rear wheel bearing", "wheel-bearing"),
    ("Worn joint of a drive shaft", "cv-axle"),
    ("Grease from a torn boot of a drive shaft", "cv-axle"),
    ("Worn sway bar link", "stabilizer-links"),
    ("Worn ball joint or rubber mount", "control-arm"),
    ("Worn shock absorber or strut", "rear-shocks"),
    ("Leaking shock absorber", "rear-shocks"),
];
/// Many faults only say 'The sensor itself'. Which one that is, the place tells.
const SENSORS: &[(&str, &str)] = &[
    ("crank-sensor", "crank-sensor"),
    ("cam-sensor", "cam-sensor"),
    ("knock-sensor", "knock-sensor"),
    ("coolant-sensor", "coolant-sensor"),
    ("air-flow-sensor", "air-flow-sensor"),
    ("pressure-sensor", "pressure-sensor"),
    ("front-oxygen", "front-oxygen-sensor"),
    ("rear-oxygen", "rear-oxygen-sensor"),
];
use super::supplies::{Supply, supplies_for};
use crate::{looks::Kind, symptoms::CauseFor};
pub static TOLD_BY_WORDS: std::sync::LazyLock<Vec<&str>> = std::sync::LazyLock::new(|| ABOUT.iter().map(|(k, _)| *k).collect());
/// None if there is none to look for, or if a job leads to it already.
pub fn part_behind(c: &CauseFor, car: &Kind) -> Option<&'static Supply> {
    if c.job.as_deref().is_some_and(|j| !j.is_empty()) {
        return None;
    }
    let (_, id) = ABOUT
        .iter()
        .find(|(text, _)| *text == c.text)
        .or_else(|| SENSORS.iter().find(|(p, _)| c.text == "The sensor itself" && Some(*p) == c.place.as_deref()))?;
    supplies_for(car).into_iter().find(|s| s.id == *id)
}
bridge! {
"TOLD_BY_WORDS"=>|g|say(&*TOLD_BY_WORDS),
"partBehind"=>|g|say(part_behind(&g.get(0)?,&g.get(1)?)),
}
