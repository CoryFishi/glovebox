use crate::{
    js::num::number,
    looks::{Body, Drive, Engine, Kind, drive_of},
};
use indexmap::IndexSet;
/// What an electric car has none of, although the picture has.
const OF_THE_ENGINE: &[&str] = &[
    // Engine
    "engine",
    "coil-1",
    "coil-2",
    "coil-3",
    "coil-4",
    "coil-5",
    "coil-6",
    "coil-7",
    "coil-8",
    "sensor-crank",
    "sensor-cam",
    "sensor-knock",
    "sensor-oil",
    "valve-timing",
    "oil-cap",
    "oil-filter",
    "belt",
    // Air
    "airbox",
    "sensor-airflow",
    "intake-pipe",
    "throttle",
    "intake-manifold",
    "sensor-pressure",
    // Fuel
    "fuel-tank",
    "fuel-pump",
    "fuel-cap",
    "fuel-line",
    "fuel-rail",
    "vapor-canister",
    "vapor-line",
    "valve-purge",
    // Exhaust
    "exhaust-manifold",
    "o2-front-1",
    "o2-front-2",
    "catalyst",
    "o2-rear-1",
    "o2-rear-2",
    "exhaust-pipe",
    "silencer",
    "valve-recirculation",
    "air-pump",
    // Cooling
    "radiator",
    "fan",
    "coolant-hoses",
    "expansion-tank",
    "thermostat",
    "sensor-coolant",
];
/// Everything in the 3D cars that can light up on its own. tools/cars writes the models with these names.
pub static PARTS: std::sync::LazyLock<Vec<&str>> = std::sync::LazyLock::new(|| {
    let mut parts = OF_THE_ENGINE.to_vec();
    parts.extend([
        // Electrical
        "battery",
        "alternator",
        "starter",
        "main-fuses",
        "fuse-box",
        "ground",
        "wiring",
        "engine-computer",
        "diagnostic-plug",
        // Transmission
        "gearbox",
        "sensor-speed",
        "axle-shafts",
        "prop-shaft",
        "rear-axle",
        // Hybrid
        "motor",
        "inverter",
        "hybrid-battery",
        "hybrid-cable",
        // Wheels and brakes
        "tires",
        "brakes-front",
        "brakes-rear",
        "brake-fluid",
        "suspension-front",
        "suspension-rear",
        "steering",
        // Body
        "headlights",
        "taillights",
        "wipers",
        "washer-tank",
        "cabin-filter",
        "ac-compressor",
    ]);
    parts
});
pub type Part = String;
/// The parts of this car that the picture can show.
pub fn parts_of(car: &Kind) -> IndexSet<&'static str> {
    let drive = drive_of(car);
    let electric = car.electric == Some(true);
    let two_banks = matches!(car.engine, Engine::Six | Engine::Eight);
    let cylinders = match car.engine {
        Engine::Four | Engine::Hybrid => 4.,
        Engine::Six => 6.,
        Engine::Eight => 8.,
    };
    PARTS
        .iter()
        .copied()
        .filter(|&part| {
            if electric && OF_THE_ENGINE.contains(&part) {
                return false;
            }
            // A diesel lights its fuel without sparks, and its fuel hardly gives off any vapor.
            if drive == Drive::Diesel && re!(r"^(?:coil-|vapor-|valve-purge$)").test(part) {
                return false;
            }
            if let Some(coil) = part.strip_prefix("coil-") {
                return number(coil) <= cylinders;
            }
            if part == "motor" || part == "inverter" || part.starts_with("hybrid-") {
                return car.engine == Engine::Hybrid;
            }
            match part {
                "o2-front-2" | "o2-rear-2" => two_banks,
                "alternator" | "starter" => drive != Drive::Hybrid && !electric,
                "belt" => drive != Drive::Hybrid,
                "engine-computer" | "gearbox" => !electric,
                "axle-shafts" => car.body != Body::Pickup,
                "prop-shaft" | "rear-axle" => car.body == Body::Pickup && !electric,
                _ => true,
            }
        })
        .collect()
}
bridge! {"PARTS"=>|_g|say(&*PARTS),"partsOf"=>|g|say_set(parts_of(&g.get(0)?)),}
