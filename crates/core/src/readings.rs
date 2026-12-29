use indexmap::IndexMap;
use serde::{Deserialize, Serialize, Serializer};
use serde_with::skip_serializing_none;
use std::sync::LazyLock;
pub type Unit = &'static str;
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
pub enum Group {
    #[serde(rename = "Fuel mixture")]
    FuelMixture,
    Engine,
    #[serde(rename = "Air and fuel supply")]
    AirAndFuelSupply,
    Exhaust,
    Electrical,
    Counters,
}
/// How far the average has to move between two check-ups before it is worth
/// mentioning. Rules of thumb, chosen to stay quiet about normal scatter.
/// Readings without one are shown but never called out.
#[derive(Debug, Clone, Copy, Serialize)]
#[serde(untagged)]
pub enum Notable {
    By {
        by: f64,
    },
    Percent {
        percent: f64,
        #[serde(rename = "atLeast")]
        at_least: f64,
    },
}
type Decode = fn(f64, f64, f64, f64) -> f64;
fn decoder<S: Serializer>(_: &Decode, s: S) -> Result<S::Ok, S::Error> {
    serde_json::json!({"$fn":true}).serialize(s)
}
#[skip_serializing_none]
#[derive(Debug, Clone, Copy, Serialize)]
pub struct Reading {
    pub id: &'static str,
    pub pid: Option<u8>,
    /// How many bytes the car sends for it.
    pub bytes: Option<usize>,
    pub name: &'static str,
    pub unit: Unit,
    pub group: Group,
    #[serde(serialize_with = "optional_decoder")]
    pub decode: Option<Decode>,
    /// Doesn't move during a check-up, so one look is enough.
    pub once: Option<bool>,
    /// A sensor that swings all the time: its lowest and highest say more than its average.
    pub swings: Option<bool>,
    pub notable: Option<Notable>,
}
fn optional_decoder<S: Serializer>(f: &Option<Decode>, s: S) -> Result<S::Ok, S::Error> {
    match f {
        Some(d) => decoder(d, s),
        None => s.serialize_none(),
    }
}
fn word(a: f64, b: f64) -> f64 {
    a * 256. + b
}
/// The standard readings Glovebox asks for, in the order it shows them. The
/// numbers and formulas come from SAE J1979 and are the same on every car.
pub static READINGS: &[Reading] = &[
    Reading {
        id: "long_trim_1",
        pid: Some(0x07),
        bytes: Some(1),
        name: "Long-term fuel trim, bank 1",
        unit: "%",
        group: Group::FuelMixture,
        decode: Some(|a, _, _, _| ((a - 128.0) * 100.0) / 128.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 5.00 }),
    },
    Reading {
        id: "short_trim_1",
        pid: Some(0x06),
        bytes: Some(1),
        name: "Short-term fuel trim, bank 1",
        unit: "%",
        group: Group::FuelMixture,
        decode: Some(|a, _, _, _| ((a - 128.0) * 100.0) / 128.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 7.00 }),
    },
    Reading {
        id: "long_trim_2",
        pid: Some(0x09),
        bytes: Some(1),
        name: "Long-term fuel trim, bank 2",
        unit: "%",
        group: Group::FuelMixture,
        decode: Some(|a, _, _, _| ((a - 128.0) * 100.0) / 128.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 5.00 }),
    },
    Reading {
        id: "short_trim_2",
        pid: Some(0x08),
        bytes: Some(1),
        name: "Short-term fuel trim, bank 2",
        unit: "%",
        group: Group::FuelMixture,
        decode: Some(|a, _, _, _| ((a - 128.0) * 100.0) / 128.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 7.00 }),
    },
    Reading {
        id: "lambda_1",
        pid: Some(0x34),
        bytes: Some(4),
        name: "Measured mixture, bank 1",
        unit: "λ",
        group: Group::FuelMixture,
        decode: Some(|a, b, _, _| word(a, b) / 32768.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 0.05 }),
    },
    Reading {
        id: "lambda_1",
        pid: Some(0x24),
        bytes: Some(4),
        name: "Measured mixture, bank 1",
        unit: "λ",
        group: Group::FuelMixture,
        decode: Some(|a, b, _, _| word(a, b) / 32768.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 0.05 }),
    },
    Reading {
        id: "lambda_wanted",
        pid: Some(0x44),
        bytes: Some(2),
        name: "Wanted mixture",
        unit: "λ",
        group: Group::FuelMixture,
        decode: Some(|a, b, _, _| word(a, b) / 32768.0),
        once: None,
        swings: None,
        notable: None,
    },
    Reading {
        id: "rpm",
        pid: Some(0x0c),
        bytes: Some(2),
        name: "Engine speed",
        unit: "rpm",
        group: Group::Engine,
        decode: Some(|a, b, _, _| word(a, b) / 4.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 150.00 }),
    },
    Reading {
        id: "load",
        pid: Some(0x04),
        bytes: Some(1),
        name: "Engine load",
        unit: "%",
        group: Group::Engine,
        decode: Some(|a, _, _, _| (a * 100.0) / 255.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 10.00 }),
    },
    Reading {
        id: "coolant",
        pid: Some(0x05),
        bytes: Some(1),
        name: "Coolant temperature",
        unit: "°C",
        group: Group::Engine,
        decode: Some(|a, _, _, _| a - 40.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 10.00 }),
    },
    Reading {
        id: "oil_temperature",
        pid: Some(0x5c),
        bytes: Some(1),
        name: "Oil temperature",
        unit: "°C",
        group: Group::Engine,
        decode: Some(|a, _, _, _| a - 40.0),
        once: None,
        swings: None,
        notable: None,
    },
    Reading {
        id: "timing",
        pid: Some(0x0e),
        bytes: Some(1),
        name: "Ignition timing",
        unit: "°",
        group: Group::Engine,
        decode: Some(|a, _, _, _| a / 2.0 - 64.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 8.00 }),
    },
    Reading {
        id: "speed",
        pid: Some(0x0d),
        bytes: Some(1),
        name: "Vehicle speed",
        unit: "km/h",
        group: Group::Engine,
        decode: Some(|a, _, _, _| a),
        once: None,
        swings: None,
        notable: None,
    },
    Reading {
        id: "run_time",
        pid: Some(0x1f),
        bytes: Some(2),
        name: "Time since engine start",
        unit: "s",
        group: Group::Engine,
        decode: Some(|a, b, _, _| a * 256.0 + b),
        once: Some(true),
        swings: None,
        notable: None,
    },
    Reading {
        id: "air_flow",
        pid: Some(0x10),
        bytes: Some(2),
        name: "Air flow",
        unit: "g/s",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, b, _, _| word(a, b) / 100.0),
        once: None,
        swings: None,
        notable: Some(Notable::Percent { percent: 25., at_least: 0.8 }),
    },
    Reading {
        id: "manifold_pressure",
        pid: Some(0x0b),
        bytes: Some(1),
        name: "Intake manifold pressure",
        unit: "kPa",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, _, _, _| a),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 8.00 }),
    },
    Reading {
        id: "throttle",
        pid: Some(0x11),
        bytes: Some(1),
        name: "Throttle position",
        unit: "%",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, _, _, _| (a * 100.0) / 255.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 5.00 }),
    },
    Reading {
        id: "intake_temperature",
        pid: Some(0x0f),
        bytes: Some(1),
        name: "Intake air temperature",
        unit: "°C",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, _, _, _| a - 40.0),
        once: None,
        swings: None,
        notable: None,
    },
    Reading {
        id: "outside_temperature",
        pid: Some(0x46),
        bytes: Some(1),
        name: "Outside temperature",
        unit: "°C",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, _, _, _| a - 40.0),
        once: Some(true),
        swings: None,
        notable: None,
    },
    Reading {
        id: "outside_pressure",
        pid: Some(0x33),
        bytes: Some(1),
        name: "Outside air pressure",
        unit: "kPa",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, _, _, _| a),
        once: Some(true),
        swings: None,
        notable: None,
    },
    Reading {
        id: "fuel_pressure",
        pid: Some(0x0a),
        bytes: Some(1),
        name: "Fuel pressure",
        unit: "fuel kPa",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, _, _, _| a * 3.0),
        once: None,
        swings: None,
        notable: Some(Notable::Percent { percent: 15., at_least: 20.0 }),
    },
    Reading {
        id: "fuel_rail_pressure",
        pid: Some(0x23),
        bytes: Some(2),
        name: "Fuel rail pressure",
        unit: "fuel kPa",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, b, _, _| word(a, b) * 10.0),
        once: None,
        swings: None,
        notable: Some(Notable::Percent { percent: 20., at_least: 500.0 }),
    },
    Reading {
        id: "fuel_rail_pressure",
        pid: Some(0x59),
        bytes: Some(2),
        name: "Fuel rail pressure",
        unit: "fuel kPa",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, b, _, _| word(a, b) * 10.0),
        once: None,
        swings: None,
        notable: Some(Notable::Percent { percent: 20., at_least: 500.0 }),
    },
    Reading {
        id: "fuel_rate",
        pid: Some(0x5e),
        bytes: Some(2),
        name: "Fuel use",
        unit: "L/h",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, b, _, _| word(a, b) / 20.0),
        once: None,
        swings: None,
        notable: None,
    },
    Reading {
        id: "fuel_level",
        pid: Some(0x2f),
        bytes: Some(1),
        name: "Fuel level",
        unit: "%",
        group: Group::AirAndFuelSupply,
        decode: Some(|a, _, _, _| (a * 100.0) / 255.0),
        once: Some(true),
        swings: None,
        notable: None,
    },
    Reading {
        id: "front_oxygen_1",
        pid: Some(0x14),
        bytes: Some(2),
        name: "Front oxygen sensor, bank 1",
        unit: "V",
        group: Group::Exhaust,
        decode: Some(|a, _, _, _| a / 200.0),
        once: None,
        swings: Some(true),
        notable: None,
    },
    Reading {
        id: "rear_oxygen_1",
        pid: Some(0x15),
        bytes: Some(2),
        name: "Rear oxygen sensor, bank 1",
        unit: "V",
        group: Group::Exhaust,
        decode: Some(|a, _, _, _| a / 200.0),
        once: None,
        swings: Some(true),
        notable: None,
    },
    Reading {
        id: "front_oxygen_2",
        pid: Some(0x18),
        bytes: Some(2),
        name: "Front oxygen sensor, bank 2",
        unit: "V",
        group: Group::Exhaust,
        decode: Some(|a, _, _, _| a / 200.0),
        once: None,
        swings: Some(true),
        notable: None,
    },
    Reading {
        id: "rear_oxygen_2",
        pid: Some(0x19),
        bytes: Some(2),
        name: "Rear oxygen sensor, bank 2",
        unit: "V",
        group: Group::Exhaust,
        decode: Some(|a, _, _, _| a / 200.0),
        once: None,
        swings: Some(true),
        notable: None,
    },
    Reading {
        id: "catalyst_1",
        pid: Some(0x3c),
        bytes: Some(2),
        name: "Catalytic converter temperature, bank 1",
        unit: "°C",
        group: Group::Exhaust,
        decode: Some(|a, b, _, _| word(a, b) / 10.0 - 40.0),
        once: None,
        swings: None,
        notable: None,
    },
    Reading {
        id: "catalyst_2",
        pid: Some(0x3d),
        bytes: Some(2),
        name: "Catalytic converter temperature, bank 2",
        unit: "°C",
        group: Group::Exhaust,
        decode: Some(|a, b, _, _| word(a, b) / 10.0 - 40.0),
        once: None,
        swings: None,
        notable: None,
    },
    Reading {
        id: "recirculation",
        pid: Some(0x2c),
        bytes: Some(1),
        name: "Exhaust gas recirculation",
        unit: "%",
        group: Group::Exhaust,
        decode: Some(|a, _, _, _| (a * 100.0) / 255.0),
        once: None,
        swings: None,
        notable: None,
    },
    Reading {
        id: "purge",
        pid: Some(0x2e),
        bytes: Some(1),
        name: "Fuel vapor purge",
        unit: "%",
        group: Group::Exhaust,
        decode: Some(|a, _, _, _| (a * 100.0) / 255.0),
        once: None,
        swings: None,
        notable: None,
    },
    Reading {
        id: "voltage",
        pid: Some(0x42),
        bytes: Some(2),
        name: "12-volt system",
        unit: "V",
        group: Group::Electrical,
        decode: Some(|a, b, _, _| word(a, b) / 1000.0),
        once: None,
        swings: None,
        notable: Some(Notable::By { by: 0.60 }),
    },
    Reading {
        id: "hybrid_battery",
        pid: Some(0x5b),
        bytes: Some(1),
        name: "Hybrid battery, as the car reports it",
        unit: "%",
        group: Group::Electrical,
        decode: Some(|a, _, _, _| (a * 100.0) / 255.0),
        once: None,
        swings: None,
        notable: None,
    },
    Reading {
        id: "odometer",
        pid: Some(0xa6),
        bytes: Some(4),
        name: "Odometer",
        unit: "km",
        group: Group::Counters,
        decode: Some(|a, b, c, d| (word(a, b) * 65536.0 + word(c, d)) / 10.0),
        once: Some(true),
        swings: None,
        notable: None,
    },
    Reading {
        id: "distance_with_light",
        pid: Some(0x21),
        bytes: Some(2),
        name: "Driven with the warning light on",
        unit: "km",
        group: Group::Counters,
        decode: Some(|a, b, _, _| a * 256.0 + b),
        once: Some(true),
        swings: None,
        notable: None,
    },
    Reading {
        id: "distance_since_clear",
        pid: Some(0x31),
        bytes: Some(2),
        name: "Driven since codes were cleared",
        unit: "km",
        group: Group::Counters,
        decode: Some(|a, b, _, _| a * 256.0 + b),
        once: Some(true),
        swings: None,
        notable: None,
    },
    Reading {
        id: "warmups_since_clear",
        pid: Some(0x30),
        bytes: Some(1),
        name: "Warm-ups since codes were cleared",
        unit: "",
        group: Group::Counters,
        decode: Some(|a, _, _, _| a),
        once: Some(true),
        swings: None,
        notable: None,
    },
    Reading {
        id: "time_since_clear",
        pid: Some(0x4e),
        bytes: Some(2),
        name: "Running time since codes were cleared",
        unit: "min",
        group: Group::Counters,
        decode: Some(|a, b, _, _| a * 256.0 + b),
        once: Some(true),
        swings: None,
        notable: None,
    },
];
/// Measured by the adapter at the plug, so it exists even if the car reports no voltage.
pub static PLUG_VOLTAGE: Reading = Reading {
    id: "plug_voltage",
    name: "Voltage at the plug",
    unit: "V",
    group: Group::Electrical,
    pid: None,
    bytes: None,
    decode: None,
    once: None,
    swings: None,
    notable: None,
};
pub fn decode_reading(reading: &Reading, data: Option<&[u8]>) -> Option<f64> {
    let data = data?;
    if data.len() < reading.bytes? {
        return None;
    }
    let [a, b, c, d] = [0, 1, 2, 3].map(|i| f64::from(data.get(i).copied().unwrap_or_default()));
    Some((reading.decode?)(a, b, c, d))
}
/// Every reading once, in display order, including the adapter's own.
pub static SHOWN: LazyLock<Vec<&Reading>> = LazyLock::new(|| {
    let mut seen = std::collections::HashSet::new();
    let mut once: Vec<_> = READINGS.iter().filter(|r| seen.insert(r.id)).collect();
    let at = once.iter().rposition(|r| r.group == Group::Electrical).map_or(0, |i| i + 1);
    once.insert(at, &PLUG_VOLTAGE);
    once
});
#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Readiness {
    pub light: bool,
    pub count: f64,
    pub tests: IndexMap<String, bool>,
}
/// The self-tests a car runs while driving, from the four status bytes.
pub fn decode_readiness(data: &[u8]) -> Option<Readiness> {
    let &[a, b, c, d, ..] = data else { return None };
    let mut tests = IndexMap::new();
    for (bit, name) in ["Misfires", "Fuel system", "Components"].into_iter().enumerate() {
        if b >> bit & 1 != 0 {
            tests.insert(name.into(), b >> (bit + 4) & 1 == 0);
        }
    }
    let names = if b >> 3 & 1 != 0 {
        ["Hydrocarbon catalyst", "NOx treatment", "", "Boost pressure", "", "Exhaust sensors", "Particle filter", "Exhaust recirculation or valve timing"]
    } else {
        [
            "Catalytic converter",
            "Heated catalyst",
            "Fuel vapor system",
            "Secondary air",
            "Particle filter",
            "Oxygen sensors",
            "Oxygen sensor heaters",
            "Exhaust recirculation or valve timing",
        ]
    };
    for (bit, name) in names.into_iter().enumerate() {
        if !name.is_empty() && c >> bit & 1 != 0 {
            tests.insert(name.into(), d >> bit & 1 == 0);
        }
    }
    Some(Readiness { light: a & 0x80 != 0, count: f64::from(a & 0x7f), tests })
}
#[derive(Deserialize)]
struct Selected {
    pid: u8,
}
bridge! {
"READINGS"=>|_g|say(READINGS),"PLUG_VOLTAGE"=>|_g|say(PLUG_VOLTAGE),"SHOWN"=>|_g|say(&*SHOWN),
"decodeReading"=>|g|{let selected:Selected=g.get(0)?;let data:Option<Vec<u8>>=g.get(1)?;say(READINGS.iter().find(|r|r.pid==Some(selected.pid)).and_then(|r|decode_reading(r,data.as_deref())))},
"decodeReadiness"=>|g|say(decode_readiness(&g.get::<Vec<_>>(0)?)),
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn missing_or_short_is_not_zero() {
        for r in READINGS {
            assert_eq!(decode_reading(r, None), None);
            assert_eq!(decode_reading(r, Some(&[])), None);
            assert!(decode_reading(r, Some(&[0; 4])).is_some());
        }
        let odo = READINGS.iter().find(|r| r.id == "odometer").unwrap();
        assert_eq!(decode_reading(odo, Some(&[1, 2, 3])), None);
        assert_eq!(decode_reading(odo, Some(&[1, 2, 3, 4])), Some(1690906.0));
    }
}
