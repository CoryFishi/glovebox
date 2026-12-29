//! Trouble codes in plain words. Only standard codes are named here, because
//! the same maker-specific code means different things on different cars.
use crate::js::{num::number, text};
use indexmap::IndexMap;
use std::sync::LazyLock;
/// Two bytes from the car as a code: 0x0171 is P0171.
pub fn to_code(high: u8, low: u8) -> String {
    let letter = b"PCBU"[(high >> 6) as usize] as char;
    format!("{letter}{:04X}", u16::from_be_bytes([high & 0x3f, low]))
}
fn side(bank: f64) -> &'static str {
    if bank == 1. { "the side with cylinder 1" } else { "the side opposite cylinder 1" }
}
pub static CODE_NAMES: LazyLock<IndexMap<&str, &str>> = LazyLock::new(|| {
    IndexMap::from([
        ("P0008", "Crankshaft and both camshafts don’t line up, bank 1"),
        ("P0009", "Crankshaft and both camshafts don’t line up, bank 2"),
        ("P0010", "Variable valve timing control circuit, intake side, bank 1"),
        ("P0011", "Intake valve timing too far advanced, bank 1"),
        ("P0012", "Intake valve timing too far retarded, bank 1"),
        ("P0013", "Variable valve timing control circuit, exhaust side, bank 1"),
        ("P0014", "Exhaust valve timing too far advanced, bank 1"),
        ("P0015", "Exhaust valve timing too far retarded, bank 1"),
        ("P0016", "Crankshaft and camshaft sensors don’t line up, bank 1"),
        ("P0017", "Crankshaft and exhaust camshaft sensors don’t line up, bank 1"),
        ("P0018", "Crankshaft and camshaft sensors don’t line up, bank 2"),
        ("P0019", "Crankshaft and exhaust camshaft sensors don’t line up, bank 2"),
        ("P0020", "Variable valve timing control circuit, intake side, bank 2"),
        ("P0021", "Intake valve timing too far advanced, bank 2"),
        ("P0022", "Intake valve timing too far retarded, bank 2"),
        ("P0023", "Variable valve timing control circuit, exhaust side, bank 2"),
        ("P0024", "Exhaust valve timing too far advanced, bank 2"),
        ("P0025", "Exhaust valve timing too far retarded, bank 2"),
        ("P0030", "Heater circuit of the front oxygen sensor, bank 1"),
        ("P0031", "Heater of the front oxygen sensor, voltage too low, bank 1"),
        ("P0032", "Heater of the front oxygen sensor, voltage too high, bank 1"),
        ("P0036", "Heater circuit of the rear oxygen sensor, bank 1"),
        ("P0037", "Heater of the rear oxygen sensor, voltage too low, bank 1"),
        ("P0038", "Heater of the rear oxygen sensor, voltage too high, bank 1"),
        ("P0050", "Heater circuit of the front oxygen sensor, bank 2"),
        ("P0051", "Heater of the front oxygen sensor, voltage too low, bank 2"),
        ("P0052", "Heater of the front oxygen sensor, voltage too high, bank 2"),
        ("P0053", "Heater of the front oxygen sensor has the wrong resistance, bank 1"),
        ("P0054", "Heater of the rear oxygen sensor has the wrong resistance, bank 1"),
        ("P0056", "Heater circuit of the rear oxygen sensor, bank 2"),
        ("P0057", "Heater of the rear oxygen sensor, voltage too low, bank 2"),
        ("P0058", "Heater of the rear oxygen sensor, voltage too high, bank 2"),
        ("P0059", "Heater of the front oxygen sensor has the wrong resistance, bank 2"),
        ("P0060", "Heater of the rear oxygen sensor has the wrong resistance, bank 2"),
        ("P0068", "Air readings and throttle position don’t fit together"),
        ("P0087", "Fuel pressure too low"),
        ("P0088", "Fuel pressure too high"),
        ("P0089", "Fuel pressure regulator not working as expected"),
        ("P0100", "Air flow sensor circuit"),
        ("P0101", "Air flow sensor reading doesn’t fit the other sensors"),
        ("P0102", "Air flow sensor signal too low"),
        ("P0103", "Air flow sensor signal too high"),
        ("P0104", "Air flow sensor signal comes and goes"),
        ("P0105", "Manifold pressure sensor circuit"),
        ("P0106", "Manifold pressure sensor reading doesn’t fit the other sensors"),
        ("P0107", "Manifold pressure sensor signal too low"),
        ("P0108", "Manifold pressure sensor signal too high"),
        ("P0109", "Manifold pressure sensor signal comes and goes"),
        ("P0110", "Intake air temperature sensor circuit"),
        ("P0111", "Intake air temperature reading doesn’t make sense"),
        ("P0112", "Intake air temperature sensor signal too low"),
        ("P0113", "Intake air temperature sensor signal too high"),
        ("P0114", "Intake air temperature sensor signal comes and goes"),
        ("P0115", "Coolant temperature sensor circuit"),
        ("P0116", "Coolant temperature reading doesn’t make sense"),
        ("P0117", "Coolant temperature sensor signal too low"),
        ("P0118", "Coolant temperature sensor signal too high"),
        ("P0119", "Coolant temperature sensor signal comes and goes"),
        ("P0120", "Throttle position sensor circuit"),
        ("P0121", "Throttle position reading doesn’t fit the other sensors"),
        ("P0122", "Throttle position sensor signal too low"),
        ("P0123", "Throttle position sensor signal too high"),
        ("P0124", "Throttle position sensor signal comes and goes"),
        ("P0125", "Engine takes too long to warm up for normal fuel control"),
        ("P0126", "Engine stays too cool to run steadily"),
        ("P0128", "Engine runs too cool, often a thermostat stuck open"),
        ("P0130", "Front oxygen sensor circuit, bank 1"),
        ("P0131", "Front oxygen sensor signal too low, bank 1"),
        ("P0132", "Front oxygen sensor signal too high, bank 1"),
        ("P0133", "Front oxygen sensor reacts too slowly, bank 1"),
        ("P0134", "No signal from the front oxygen sensor, bank 1"),
        ("P0135", "Front oxygen sensor heater, bank 1"),
        ("P0136", "Rear oxygen sensor circuit, bank 1"),
        ("P0137", "Rear oxygen sensor signal too low, bank 1"),
        ("P0138", "Rear oxygen sensor signal too high, bank 1"),
        ("P0139", "Rear oxygen sensor reacts too slowly, bank 1"),
        ("P0140", "No signal from the rear oxygen sensor, bank 1"),
        ("P0141", "Rear oxygen sensor heater, bank 1"),
        ("P0147", "Heater of the third oxygen sensor, bank 1"),
        ("P0150", "Front oxygen sensor circuit, bank 2"),
        ("P0151", "Front oxygen sensor signal too low, bank 2"),
        ("P0152", "Front oxygen sensor signal too high, bank 2"),
        ("P0153", "Front oxygen sensor reacts too slowly, bank 2"),
        ("P0154", "No signal from the front oxygen sensor, bank 2"),
        ("P0155", "Front oxygen sensor heater, bank 2"),
        ("P0156", "Rear oxygen sensor circuit, bank 2"),
        ("P0157", "Rear oxygen sensor signal too low, bank 2"),
        ("P0158", "Rear oxygen sensor signal too high, bank 2"),
        ("P0159", "Rear oxygen sensor reacts too slowly, bank 2"),
        ("P0160", "No signal from the rear oxygen sensor, bank 2"),
        ("P0161", "Rear oxygen sensor heater, bank 2"),
        ("P0170", "Fuel trim, the correction of the mixture, bank 1"),
        ("P0171", "Engine runs lean (too much air or too little fuel), bank 1"),
        ("P0172", "Engine runs rich (too much fuel or too little air), bank 1"),
        ("P0173", "Fuel trim, the correction of the mixture, bank 2"),
        ("P0174", "Engine runs lean (too much air or too little fuel), bank 2"),
        ("P0175", "Engine runs rich (too much fuel or too little air), bank 2"),
        ("P0180", "Fuel temperature sensor circuit"),
        ("P0181", "Fuel temperature reading doesn’t make sense"),
        ("P0182", "Fuel temperature sensor signal too low"),
        ("P0183", "Fuel temperature sensor signal too high"),
        ("P0190", "Fuel pressure sensor circuit"),
        ("P0191", "Fuel pressure sensor reading doesn’t make sense"),
        ("P0192", "Fuel pressure sensor signal too low"),
        ("P0193", "Fuel pressure sensor signal too high"),
        ("P0195", "Oil temperature sensor circuit"),
        ("P0196", "Oil temperature reading doesn’t make sense"),
        ("P0197", "Oil temperature sensor signal too low"),
        ("P0198", "Oil temperature sensor signal too high"),
        ("P0217", "Engine overheating"),
        ("P0218", "Transmission fluid too hot"),
        ("P0219", "Engine was revved too high"),
        ("P0220", "Second throttle position sensor circuit"),
        ("P0221", "Second throttle position reading doesn’t fit the other sensors"),
        ("P0222", "Second throttle position signal too low"),
        ("P0223", "Second throttle position signal too high"),
        ("P0230", "Fuel pump circuit"),
        ("P0231", "Fuel pump circuit, voltage too low"),
        ("P0232", "Fuel pump circuit, voltage too high"),
        ("P0234", "Turbo or supercharger pressure too high"),
        ("P0235", "Boost pressure sensor circuit"),
        ("P0236", "Boost pressure reading doesn’t make sense"),
        ("P0237", "Boost pressure sensor signal too low"),
        ("P0238", "Boost pressure sensor signal too high"),
        ("P0243", "Boost control valve circuit"),
        ("P0299", "Turbo or supercharger pressure too low"),
        ("P0300", "Misfires on several cylinders or moving between them"),
        ("P0315", "Engine computer hasn’t learned the crankshaft signal yet"),
        ("P0316", "Misfires right after the engine starts"),
        ("P0324", "Fault in the knock control"),
        ("P0325", "Knock sensor circuit, bank 1"),
        ("P0326", "Knock sensor signal doesn’t make sense, bank 1"),
        ("P0327", "Knock sensor signal too low, bank 1"),
        ("P0328", "Knock sensor signal too high, bank 1"),
        ("P0330", "Knock sensor circuit, bank 2"),
        ("P0331", "Knock sensor signal doesn’t make sense, bank 2"),
        ("P0332", "Knock sensor signal too low, bank 2"),
        ("P0333", "Knock sensor signal too high, bank 2"),
        ("P0335", "Crankshaft position sensor circuit"),
        ("P0336", "Crankshaft position sensor signal doesn’t make sense"),
        ("P0337", "Crankshaft position sensor signal too low"),
        ("P0338", "Crankshaft position sensor signal too high"),
        ("P0339", "Crankshaft position sensor signal comes and goes"),
        ("P0340", "Camshaft position sensor circuit, bank 1"),
        ("P0341", "Camshaft position sensor signal doesn’t make sense, bank 1"),
        ("P0342", "Camshaft position sensor signal too low, bank 1"),
        ("P0343", "Camshaft position sensor signal too high, bank 1"),
        ("P0344", "Camshaft position sensor signal comes and goes, bank 1"),
        ("P0345", "Camshaft position sensor circuit, bank 2"),
        ("P0346", "Camshaft position sensor signal doesn’t make sense, bank 2"),
        ("P0347", "Camshaft position sensor signal too low, bank 2"),
        ("P0348", "Camshaft position sensor signal too high, bank 2"),
        ("P0365", "Exhaust camshaft position sensor circuit, bank 1"),
        ("P0366", "Exhaust camshaft position sensor signal doesn’t make sense, bank 1"),
        ("P0367", "Exhaust camshaft position sensor signal too low, bank 1"),
        ("P0368", "Exhaust camshaft position sensor signal too high, bank 1"),
        ("P0385", "Second crankshaft position sensor circuit"),
        ("P0390", "Exhaust camshaft position sensor circuit, bank 2"),
        ("P0391", "Exhaust camshaft position sensor signal doesn’t make sense, bank 2"),
        ("P0400", "Exhaust gas recirculation flow"),
        ("P0401", "Too little exhaust gas recirculation"),
        ("P0402", "Too much exhaust gas recirculation"),
        ("P0403", "Exhaust gas recirculation valve circuit"),
        ("P0404", "Exhaust gas recirculation valve doesn’t move as expected"),
        ("P0405", "Exhaust gas recirculation sensor signal too low"),
        ("P0406", "Exhaust gas recirculation sensor signal too high"),
        ("P0410", "Secondary air injection system"),
        ("P0411", "Wrong flow in the secondary air injection system"),
        ("P0412", "Valve circuit of the secondary air injection system"),
        ("P0418", "Pump circuit of the secondary air injection system"),
        ("P0420", "Catalytic converter works less well than it should, bank 1"),
        ("P0421", "Warm-up catalytic converter works less well than it should, bank 1"),
        ("P0430", "Catalytic converter works less well than it should, bank 2"),
        ("P0431", "Warm-up catalytic converter works less well than it should, bank 2"),
        ("P0440", "Fuel vapor system"),
        ("P0441", "Wrong flow in the fuel vapor system"),
        ("P0442", "Small leak in the fuel vapor system"),
        ("P0443", "Purge valve circuit of the fuel vapor system"),
        ("P0444", "Purge valve circuit of the fuel vapor system is interrupted"),
        ("P0445", "Purge valve circuit of the fuel vapor system has a short"),
        ("P0446", "Vent control of the fuel vapor system"),
        ("P0447", "Vent valve circuit of the fuel vapor system is interrupted"),
        ("P0448", "Vent valve circuit of the fuel vapor system has a short"),
        ("P0449", "Vent valve circuit of the fuel vapor system"),
        ("P0450", "Fuel tank pressure sensor circuit"),
        ("P0451", "Fuel tank pressure sensor reading doesn’t make sense"),
        ("P0452", "Fuel tank pressure sensor signal too low"),
        ("P0453", "Fuel tank pressure sensor signal too high"),
        ("P0454", "Fuel tank pressure sensor signal comes and goes"),
        ("P0455", "Large leak in the fuel vapor system"),
        ("P0456", "Very small leak in the fuel vapor system"),
        ("P0457", "Leak in the fuel vapor system, often a loose fuel cap"),
        ("P0458", "Purge valve of the fuel vapor system, voltage too low"),
        ("P0459", "Purge valve of the fuel vapor system, voltage too high"),
        ("P0460", "Fuel level sensor circuit"),
        ("P0461", "Fuel level sensor reading doesn’t make sense"),
        ("P0462", "Fuel level sensor signal too low"),
        ("P0463", "Fuel level sensor signal too high"),
        ("P0464", "Fuel level sensor signal comes and goes"),
        ("P0480", "Cooling fan 1 circuit"),
        ("P0481", "Cooling fan 2 circuit"),
        ("P0482", "Cooling fan 3 circuit"),
        ("P0483", "Cooling fans don’t work as expected"),
        ("P0496", "Too much flow in the fuel vapor system"),
        ("P0497", "Too little flow in the fuel vapor system"),
        ("P0498", "Vent valve of the fuel vapor system, voltage too low"),
        ("P0499", "Vent valve of the fuel vapor system, voltage too high"),
        ("P0500", "Vehicle speed sensor"),
        ("P0501", "Vehicle speed reading doesn’t make sense"),
        ("P0502", "Vehicle speed sensor signal too low"),
        ("P0503", "Vehicle speed sensor signal comes and goes or is too high"),
        ("P0504", "The two brake pedal switches disagree"),
        ("P0505", "Idle speed control"),
        ("P0506", "Idle speed lower than expected"),
        ("P0507", "Idle speed higher than expected"),
        ("P0508", "Idle speed control circuit, voltage too low"),
        ("P0509", "Idle speed control circuit, voltage too high"),
        ("P0511", "Idle speed control circuit"),
        ("P0513", "The immobilizer doesn’t accept the key"),
        ("P0520", "Oil pressure sensor circuit"),
        ("P0521", "Oil pressure reading doesn’t make sense"),
        ("P0522", "Oil pressure sensor signal too low"),
        ("P0523", "Oil pressure sensor signal too high"),
        ("P0524", "Oil pressure too low"),
        ("P0530", "Air conditioning pressure sensor circuit"),
        ("P0531", "Air conditioning pressure reading doesn’t make sense"),
        ("P0532", "Air conditioning pressure sensor signal too low"),
        ("P0533", "Air conditioning pressure sensor signal too high"),
        ("P0560", "System voltage"),
        ("P0562", "System voltage too low"),
        ("P0563", "System voltage too high"),
        ("P0571", "Brake pedal switch circuit"),
        ("P0572", "Brake pedal switch signal too low"),
        ("P0573", "Brake pedal switch signal too high"),
        ("P0597", "Heater circuit of the thermostat"),
        ("P0598", "Heater of the thermostat, voltage too low"),
        ("P0599", "Heater of the thermostat, voltage too high"),
        ("P0600", "Data link between the car’s computers"),
        ("P0601", "Memory fault in the engine computer"),
        ("P0602", "Engine computer not programmed correctly"),
        ("P0603", "Memory fault in the engine computer"),
        ("P0604", "Memory fault in the engine computer"),
        ("P0605", "Memory fault in the engine computer"),
        ("P0606", "Processor fault in the engine computer"),
        ("P0607", "Engine computer doesn’t work as expected"),
        ("P0615", "Starter relay circuit"),
        ("P0616", "Starter relay circuit, voltage too low"),
        ("P0617", "Starter relay circuit, voltage too high"),
        ("P0620", "Alternator control circuit"),
        ("P0621", "Charging light circuit of the alternator"),
        ("P0622", "Alternator field circuit"),
        ("P0625", "Alternator field circuit, voltage too low"),
        ("P0626", "Alternator field circuit, voltage too high"),
        ("P0627", "Fuel pump control circuit"),
        ("P0628", "Fuel pump control circuit, voltage too low"),
        ("P0629", "Fuel pump control circuit, voltage too high"),
        ("P0630", "Engine computer doesn’t know the VIN of the car, or has the wrong one"),
        ("P0641", "Sensor supply voltage, circuit A"),
        ("P0642", "Sensor supply voltage too low, circuit A"),
        ("P0643", "Sensor supply voltage too high, circuit A"),
        ("P0645", "Relay circuit of the air conditioning compressor"),
        ("P0646", "Relay circuit of the air conditioning compressor, voltage too low"),
        ("P0647", "Relay circuit of the air conditioning compressor, voltage too high"),
        ("P0651", "Sensor supply voltage, circuit B"),
        ("P0652", "Sensor supply voltage too low, circuit B"),
        ("P0653", "Sensor supply voltage too high, circuit B"),
        ("P0660", "Tuning valve circuit of the intake manifold, bank 1"),
        ("P0661", "Tuning valve of the intake manifold, voltage too low, bank 1"),
        ("P0662", "Tuning valve of the intake manifold, voltage too high, bank 1"),
        ("P0685", "Power relay of the engine computer"),
        ("P0686", "Power relay of the engine computer, control voltage too low"),
        ("P0687", "Power relay of the engine computer, control voltage too high"),
        ("P0688", "Power supply of the engine computer"),
        ("P0689", "Power supply of the engine computer, voltage too low"),
        ("P0690", "Power supply of the engine computer, voltage too high"),
        ("P0691", "Cooling fan 1 circuit, voltage too low"),
        ("P0692", "Cooling fan 1 circuit, voltage too high"),
        ("P0693", "Cooling fan 2 circuit, voltage too low"),
        ("P0694", "Cooling fan 2 circuit, voltage too high"),
        ("P0700", "The transmission computer has stored a fault of its own"),
        ("P0701", "Transmission control doesn’t work as expected"),
        ("P0702", "Electrical fault in the transmission control"),
        ("P0704", "Clutch pedal switch circuit"),
        ("P0705", "Gear selector position sensor circuit"),
        ("P0706", "Gear selector position reading doesn’t make sense"),
        ("P0707", "Gear selector position sensor signal too low"),
        ("P0708", "Gear selector position sensor signal too high"),
        ("P0710", "Transmission fluid temperature sensor circuit"),
        ("P0711", "Transmission fluid temperature reading doesn’t make sense"),
        ("P0712", "Transmission fluid temperature signal too low"),
        ("P0713", "Transmission fluid temperature signal too high"),
        ("P0714", "Transmission fluid temperature signal comes and goes"),
        ("P0715", "Transmission input speed sensor circuit"),
        ("P0716", "Transmission input speed reading doesn’t make sense"),
        ("P0717", "No signal from the transmission input speed sensor"),
        ("P0720", "Transmission output speed sensor circuit"),
        ("P0721", "Transmission output speed reading doesn’t make sense"),
        ("P0722", "No signal from the transmission output speed sensor"),
        ("P0729", "Wrong ratio in gear 6"),
        ("P0730", "Wrong gear ratio"),
        ("P0736", "Wrong ratio in reverse gear"),
        ("P0740", "Torque converter clutch circuit"),
        ("P0741", "Torque converter clutch doesn’t engage"),
        ("P0742", "Torque converter clutch doesn’t release"),
        ("P0743", "Electrical fault of the torque converter clutch"),
        ("P0744", "Torque converter clutch circuit comes and goes"),
        ("P0780", "Gear changes don’t work as expected"),
        ("P0840", "Transmission fluid pressure sensor circuit"),
        ("P0841", "Transmission fluid pressure reading doesn’t make sense"),
        ("P0842", "Transmission fluid pressure sensor signal too low"),
        ("P0843", "Transmission fluid pressure sensor signal too high"),
        ("P0850", "Park or neutral switch circuit"),
        ("P0868", "Transmission fluid pressure too low"),
        ("P0894", "Something in the transmission slips"),
        ("P0A0D", "Safety switch circuit of the high-voltage system, voltage too high"),
        ("P0A0F", "Engine failed to start (hybrid)"),
        ("P0A1B", "Fault in the computer of the electric motor"),
        ("P0A1D", "Fault in the hybrid computer"),
        ("P0A1F", "Fault in the computer of the hybrid battery"),
        ("P0A2F", "Electric motor too hot"),
        ("P0A3C", "Inverter of the electric motor too hot"),
        ("P0A78", "Inverter of the electric motor doesn’t work as expected"),
        ("P0A7D", "Charge of the hybrid battery too low"),
        ("P0A7E", "Hybrid battery too hot"),
        ("P0A7F", "Hybrid battery pack is wearing out"),
        ("P0A80", "Hybrid battery pack is worn, as the car measures it"),
        ("P0A81", "Cooling fan circuit of the hybrid battery"),
        ("P0A82", "Cooling fan of the hybrid battery doesn’t work as expected"),
        ("P0A93", "Cooling of the hybrid inverter"),
        ("P0A94", "DC/DC converter that charges the 12-volt battery"),
        ("P0A95", "High-voltage fuse"),
        ("P0AA6", "Insulation fault in the high-voltage system. Leave this to a trained shop"),
        ("P2096", "Mixture after the catalytic converter too lean, bank 1"),
        ("P2097", "Mixture after the catalytic converter too rich, bank 1"),
        ("P2098", "Mixture after the catalytic converter too lean, bank 2"),
        ("P2099", "Mixture after the catalytic converter too rich, bank 2"),
        ("P2100", "Electronic throttle motor circuit"),
        ("P2101", "Electronic throttle motor doesn’t move as expected"),
        ("P2106", "Electronic throttle is limiting engine power"),
        ("P2111", "Electronic throttle stuck open"),
        ("P2112", "Electronic throttle stuck closed"),
        ("P2119", "Electronic throttle doesn’t move as expected"),
        ("P2122", "Accelerator pedal sensor D signal too low"),
        ("P2123", "Accelerator pedal sensor D signal too high"),
        ("P2127", "Accelerator pedal sensor E signal too low"),
        ("P2128", "Accelerator pedal sensor E signal too high"),
        ("P2135", "The two throttle position sensors disagree"),
        ("P2138", "The two accelerator pedal sensors disagree"),
        ("P2176", "Electronic throttle hasn’t learned its idle position yet"),
        ("P2177", "Engine runs lean above idle, bank 1"),
        ("P2178", "Engine runs rich above idle, bank 1"),
        ("P2179", "Engine runs lean above idle, bank 2"),
        ("P2180", "Engine runs rich above idle, bank 2"),
        ("P2187", "Engine runs lean at idle, bank 1"),
        ("P2188", "Engine runs rich at idle, bank 1"),
        ("P2189", "Engine runs lean at idle, bank 2"),
        ("P2190", "Engine runs rich at idle, bank 2"),
        ("P2195", "Front oxygen sensor stuck lean, bank 1"),
        ("P2196", "Front oxygen sensor stuck rich, bank 1"),
        ("P2197", "Front oxygen sensor stuck lean, bank 2"),
        ("P2198", "Front oxygen sensor stuck rich, bank 2"),
        ("P2226", "Outside air pressure sensor circuit"),
        ("P2227", "Outside air pressure reading doesn’t make sense"),
        ("P2228", "Outside air pressure sensor signal too low"),
        ("P2229", "Outside air pressure sensor signal too high"),
        ("P2237", "Current circuit of the front oxygen sensor, bank 1"),
        ("P2240", "Current circuit of the front oxygen sensor, bank 2"),
        ("P2243", "Reference voltage of the front oxygen sensor, bank 1"),
        ("P2247", "Reference voltage of the front oxygen sensor, bank 2"),
        ("P2251", "Current circuit of the front oxygen sensor, bank 1"),
        ("P2254", "Current circuit of the front oxygen sensor, bank 2"),
        ("P2270", "Rear oxygen sensor stuck lean, bank 1"),
        ("P2271", "Rear oxygen sensor stuck rich, bank 1"),
        ("P2272", "Rear oxygen sensor stuck lean, bank 2"),
        ("P2273", "Rear oxygen sensor stuck rich, bank 2"),
        ("P2279", "Air leak in the intake"),
        ("P2422", "Vent valve of the fuel vapor system stuck closed"),
        ("P2430", "Secondary air pressure sensor circuit, bank 1"),
        ("P2431", "Secondary air pressure reading doesn’t make sense, bank 1"),
        ("P2440", "Secondary air valve stuck open, bank 1"),
        ("P2441", "Secondary air valve stuck closed, bank 1"),
        ("P2442", "Secondary air valve stuck open, bank 2"),
        ("P2443", "Secondary air valve stuck closed, bank 2"),
        ("P2534", "Ignition switch signal too low"),
        ("P2535", "Ignition switch signal too high"),
        ("P2610", "Engine computer can’t tell how long the engine was off"),
        ("P2646", "Variable valve lift (VTEC on Hondas) stuck off, bank 1"),
        ("P2647", "Variable valve lift (VTEC on Hondas) stuck on, bank 1"),
        ("P2769", "Torque converter clutch circuit, voltage too low"),
        ("P2770", "Torque converter clutch circuit, voltage too high"),
        ("P2797", "Electric oil pump of the transmission doesn’t work as expected"),
        ("U0001", "High-speed data network"),
        ("U0073", "Data network switched off"),
        ("U0100", "Lost contact with the engine computer"),
        ("U0101", "Lost contact with the transmission computer"),
        ("U0102", "Lost contact with the transfer case computer"),
        ("U0103", "Lost contact with the gear selector computer"),
        ("U0107", "Lost contact with the throttle computer"),
        ("U0109", "Lost contact with the fuel pump computer"),
        ("U0110", "Lost contact with the electric motor computer"),
        ("U0111", "Lost contact with the hybrid battery computer"),
        ("U0121", "Lost contact with the anti-lock brake computer"),
        ("U0131", "Lost contact with the power steering computer"),
        ("U0140", "Lost contact with the body computer"),
        ("U0151", "Lost contact with the airbag computer"),
        ("U0155", "Lost contact with the instrument cluster"),
        ("U0164", "Lost contact with the climate control computer"),
        ("U0293", "Lost contact with the hybrid computer"),
        ("U0401", "Engine computer sends data that doesn’t make sense"),
        ("U0402", "Transmission computer sends data that doesn’t make sense"),
    ])
});
const COILS: &[u8] = b"ABCDEFGHIJKL";
/// Every electric valve in the transmission has five codes in a row, one for each kind of fault.
const VALVE_FAULTS: [&str; 5] = ["", " stuck off", " stuck on", ", electrical fault", ", fault comes and goes"];
/// Where the numbers go up by one from cylinder to cylinder, or in steps with the same faults each.
fn numbered(base: &str) -> Option<String> {
    if let Some(m) = re!(r"^P02(0[1-9]|1[0-2])$").exec(base) {
        let n = number(m.or(1)) as usize;
        return Some(format!("Fuel injector circuit, cylinder {n}"));
    }
    if let Some(m) = re!(r"^P02(6[1-9]|[78]\d|9[0-6])$").exec(base) {
        let n = number(m.or(1)) as usize;
        return Some(format!(
            "{}, cylinder {}",
            ["Fuel injector signal too low", "Fuel injector signal too high", "Uneven work"][(n - 61) % 3],
            (n - 61) / 3 + 1
        ));
    }
    if let Some(m) = re!(r"^P03(0[1-9]|1[0-2])$").exec(base) {
        let n = number(m.or(1)) as usize;
        return Some(format!("Misfires on cylinder {n}"));
    }
    if let Some(m) = re!(r"^P03(5[1-9]|6[0-2])$").exec(base) {
        let n = number(m.or(1)) as usize;
        return Some(format!("Ignition coil circuit {}", COILS[n - 51] as char));
    }
    if let Some(m) = re!(r"^P23([0-2]\d|3[0-5])$").exec(base) {
        let n = number(m.or(1)) as usize;
        return Some(format!("Ignition coil circuit {}{}", COILS[n / 3] as char, [", signal too low", ", signal too high", ", spark side"][n % 3]));
    }
    if let Some(m) = re!(r"^P23(3[6-9]|4[0-7])$").exec(base) {
        let n = number(m.or(1)) as usize;
        return Some(format!("Knocking on cylinder {}", n - 35));
    }
    if let Some(m) = re!(r"^P073([1-5])$").exec(base) {
        let n = number(m.or(1)) as usize;
        return Some(format!("Wrong ratio in gear {n}"));
    }
    if let Some(m) = re!(r"^P07([56]\d|7[0-4])$").exec(base) {
        let n = number(m.or(1)) as usize;
        return Some(format!("Shift solenoid {}{}", b"ABCDE"[n / 5 - 10] as char, VALVE_FAULTS[n % 5]));
    }
    if let Some(m) = re!(r"^P07([479][5-9])$").exec(base) {
        let n = number(m.or(1)) as usize;
        return Some(format!(
            "Pressure control solenoid {}{}",
            if n < 50 {
                "A"
            } else if n < 80 {
                "B"
            } else {
                "C"
            },
            VALVE_FAULTS[n % 5]
        ));
    }
    if let Some(m) = re!(r"^P271([3-7])$").exec(base) {
        let n = number(m.or(1)) as usize;
        return Some(format!("Pressure control solenoid D{}", VALVE_FAULTS[n - 3]));
    }
    None
}
fn area(base: &str) -> &'static str {
    if re!(r"^(P1|P30|P31|P32|P33|C1|C2|B1|B2|U1|U2)").test(base) {
        return "Maker-specific code. Its meaning depends on the make and model";
    }
    if re!(r"^P0[012]").test(base) {
        return "Fuel and air";
    }
    if re!(r"^P03").test(base) {
        return "Ignition or misfires";
    }
    if re!(r"^P04").test(base) {
        return "Emission controls or cooling fans";
    }
    if re!(r"^P05").test(base) {
        return "Vehicle speed, idle speed or an extra input";
    }
    if re!(r"^P06").test(base) {
        return "Engine computer or one of its outputs";
    }
    if re!(r"^P0[789]").test(base) {
        return "Transmission";
    }
    if re!(r"^P0[ABC]").test(base) {
        return "Hybrid or electric drive";
    }
    if re!(r"^P").test(base) {
        return "Engine or transmission";
    }
    if re!(r"^U").test(base) {
        return "Communication between the car’s computers";
    }
    if re!(r"^C").test(base) {
        return "Chassis: brakes, steering or suspension";
    }
    if re!(r"^B").test(base) {
        return "Body";
    }
    "Unknown code"
}
/// Says in plain words what a code is about, as exactly as is certain.
pub fn describe_code(code: &str) -> String {
    let base = text::slice(code, 0, Some(5));
    if let Some(&known) = CODE_NAMES.get(base) {
        return known.into();
    }
    numbered(base).unwrap_or_else(|| area(base).into())
}
/// The side of the engine a description names.
pub fn bank_in(description: &str) -> Option<f64> {
    re!(r"bank ([12])").exec(description).map(|m| number(m.or(1)))
}
pub fn names_coil(description: &str) -> bool {
    description.starts_with("Ignition coil") && re!(r" circuit [A-L]\b").test(description)
}
/// The cylinder a description names. Coil A is usually the one of cylinder 1.
pub fn cylinder_in(description: &str) -> Option<f64> {
    if let Some(m) = re!(r" cylinder (\d+)$").exec(description) {
        return Some(number(m.or(1)));
    }
    if !names_coil(description) {
        return None;
    }
    re!(r" circuit ([A-L])\b").exec(description).map(|m| f64::from(m.or(1).as_bytes()[0] - b'A' + 1))
}
/// Explains "bank 1" where a description uses it.
pub fn explain_bank(description: &str) -> Option<String> {
    bank_in(description).map(|bank| format!("Bank {bank} is {}.", side(bank)))
}
bridge! {
"NAMES"=>|_g|say(&*CODE_NAMES),
"toCode"=>|g|say(to_code(g.get(0)?,g.get(1)?)),
"describeCode"=>|g|say(describe_code(&g.get::<String>(0)?)),
"bankIn"=>|g|say(bank_in(&g.get::<String>(0)?)),
"namesCoil"=>|g|say(names_coil(&g.get::<String>(0)?)),
"cylinderIn"=>|g|say(cylinder_in(&g.get::<String>(0)?)),
"explainBank"=>|g|say(explain_bank(&g.get::<String>(0)?)),
}
