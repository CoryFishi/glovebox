//! Which parts the words of a receipt or of an owner name: 'STP S3593A ENG AIR FLTR', 'front pads and rotors'. Like
//! papers/job-words.ts, but for the thing itself, whatever was done with it.
/// What follows a part if the line is about something else that only goes with it: an oil filter wrench.
const GOES_WITH: &str = "(?:wrench|socket|tool|puller|remover|installer|compressor|pliers|gauge|tester|charger|maintainer|tender|jumper|funnel|cap|pan|housing|cover|case|box|bag|gasket|seal|ring|washer|clip|clamp|bracket|mount|mounting|bolt|nut|stud|pin|bushing|boot|bearing|wire|wiring|cable|harness|terminal|connector|pigtail|switch|relay|fuse|motor|arm|linkage|cleaner|cleaning|clean|conditioner|additive|treatment|stop leak|sealer|spray|paint|dye|grease|lube|lubricant|sensor|hose|line|pipe|tube|tank|reservoir|pump|cooler|adapter|holder|tray|hold down|hardware|spring|shim|pulley|idler|core|fee|tax|deposit|disposal|recycle|recycling|warranty|protection|plan|repair|restoration|restore|patch|plug|valve|solenoid|stem|rebuild|service|test|check|inspection|label|sticker|book|manual|key|lock set)";
/// The first one that fits takes its words along, so what is named more exactly stands before the rest.
const PART_NAMES: &[(&str, &[&str], How)] = &[
    // Something that sounds like a part, but isn't one of the list.
    (r"(?:jump starter|starting fluid|bearing grease|brake grease|dielectric grease|distributor (?:cap|rotor)|spare tire|tire iron)", &[], How::AnyEnd),
    (r"(?:hood|trunk|lift ?gate|tail ?gate|hatch|lift) (?:strut|support|shock|lift)", &[], How::AnyEnd),
    (r"(?:aa|aaa|9 ?v|alkaline|hybrid|hv|high voltage|tool|drill|18 ?v|20 ?v|phone) battery", &[], How::AnyEnd),
    (r"(?:floor|knee|seat|buffing|polishing|applicator|wax|scrub|sanding|mouse|kneeling) pad", &[], How::AnyEnd),
    (r"(?:penetrating|gear shift|2 cycle|2 stroke|two cycle|two stroke|hydraulic|compressor|chain|used|waste) oil", &[], How::AnyEnd),
    // Fluids
    (r"throttle (?:body )?(?:(?:&|and) ?(?:air )?intake )?cleaner", &["throttle-cleaner"], How::AnyEnd),
    (r"(?:75|80|85) ?w ?-? ?(?:85|90|140)(?: \w+)?(?: gear)?(?: (?:oil|lube))?", &["axle-fluid", "transfer-fluid"], How::AnyEnd),
    (r"(?:rear )?(?:differential|axle) (?:fluid|oil|lube)", &["axle-fluid"], How::AnyEnd),
    (r"(?:transfer case|versatrak) (?:fluid|oil|lube)", &["transfer-fluid"], How::AnyEnd),
    (r"gear (?:oil|lube|fluid)", &["axle-fluid", "transfer-fluid"], How::AnyEnd),
    (r"power steering (?:fluid|oil)", &["steering-fluid"], How::AnyEnd),
    (
        r"(?:auto |automatic |manual |cvt )?transmission (?:fluid|oil)|(?:atf|cvt|dct) (?:fluid|oil)|atf|dexron|mercon|hevf|t iv",
        &["transmission-fluid"],
        How::AnyEnd,
    ),
    (r"brake fluid|dot ?[34]", &["brake-fluid"], How::AnyEnd),
    (r"(?:washer|wash|wiper) (?:fluid|solvent)", &["washer-fluid"], How::AnyEnd),
    (r"(?:white )?lithium grease|white lithium", &["grease"], How::AnyEnd),
    (r"(?:coolant|radiator|expansion|overflow) (?:recovery |expansion |overflow )?(?:tank|reservoir|bottle)", &["coolant-tank"], How::Plain),
    (r"(?:coolant|engine|water)(?: temp| temperature)? (?:sensor|sender|sending unit)|ect sensor", &["coolant-sensor"], How::AnyEnd),
    (r"(?:water|coolant) pump", &["water-pump"], How::Plain),
    (r"heater hose", &[], How::AnyEnd),
    (r"(?:radiator|coolant|upper|lower) (?:radiator |coolant )?hose", &["radiator-hose"], How::Plain),
    (r"(?:radiator|cooling|condenser) fan(?: (?:assembly|motor|shroud))*|fan (?:assembly|motor)", &["cooling-fan"], How::AnyEnd),
    (r"(?:coolant|dex ?cool)", &["coolant"], How::Plain),
    (r"oil (?:&|and|/|,)+ ?filter", &["engine-oil", "oil-filter"], How::Plain),
    (r"oil filter", &["oil-filter"], How::Plain),
    (r"oil pressure (?:sensor|switch|sender|sending unit)|oil (?:sender|sending unit)", &["oil-sensor"], How::AnyEnd),
    (r"(?:crush washer|(?:oil )?drain (?:plug|bolt) (?:washer|gasket|seal|ring))", &["drain-washer"], How::AnyEnd),
    (r"(?:oil )?drain (?:plug|bolt|pan)", &[], How::AnyEnd),
    (r"oil control valve|oil control solenoid", &["valve-timing-solenoid"], How::AnyEnd),
    (
        r"(?:engine )?oil (?:replace|flush|service|leak|absorbent|stain|undercoat|extractor|level|life|light|additive|treatment|stabilizer|filler)",
        &[],
        How::AnyEnd,
    ),
    (
        r"(?:(?:engine|motor|full|synthetic|blend|conventional|high mileage|mobil 1|dexos|(?:0|5|10|15|20) ?w ?-? ?(?:8|12|16|20|30|40|50|60)) )*oil",
        &["engine-oil"],
        How::Plain,
    ),
    (r"(?:0|5|10|15|20) ?w ?-? ?(?:8|12|16|20|30|40|50|60)", &["engine-oil"], How::AnyEnd),
    // Filters. Many receipts have only the brand and its number, and each brand begins the numbers of one kind alike.
    (
        r"fram (?:\w+ ){0,3}(?:ph|ch|tg|xg|hm)\d{4,5}\w?|stp (?:\w+ ){0,2}s\d{4,5}\w*|(?:acdelco|ac delco|acd) pf ?\d{2,4}\w?|mobil 1 m1c? \d{3}\w?|k & n (?:hp|ps) \d{4}|motorcraft fl \d{3,4} ?s?",
        &["oil-filter"],
        How::AnyEnd,
    ),
    (r"fram (?:\w+ ){0,3}ca\d{4,5}\w?|stp (?:\w+ ){0,2}sa\d{4,5}\w*|(?:acdelco|ac delco|acd) a ?\d{3,4} ?c|motorcraft fa \d{4}", &["air-filter"], How::AnyEnd),
    (
        r"fram (?:\w+ ){0,3}cf\d{4,5}\w?|stp (?:\w+ ){0,2}caf\d{4}\w*|(?:acdelco|ac delco|acd) cf ?\d{3,4}|k & n vf ?\d{4}|motorcraft fp \d{2,3}",
        &["cabin-filter"],
        How::AnyEnd,
    ),
    (r"fram g\d{4,5}\w?|(?:acdelco|ac delco|acd) gf ?\d{3,4}|motorcraft fg \d{3,4}", &["fuel-filter"], How::AnyEnd),
    (r"(?:transmission|hydraulic|pcv|water|vacuum|power steering) filter", &[], How::AnyEnd),
    (r"(?:cabin|pollen|hvac|interior|ac|micro|dust|charcoal)(?: ventilation)? ?(?:air )?(?:filter|element)", &["cabin-filter"], How::Plain),
    (r"(?:engine |intake )?air (?:filter|cleaner element|element)", &["air-filter"], How::Plain),
    (r"(?:fuel|gas|diesel)(?: water| inline)? filter", &["fuel-filter"], How::Plain),
    (r"filter", &["oil-filter", "air-filter", "cabin-filter", "fuel-filter"], How::Vague),
    // Engine
    (r"spark plug", &["spark-plugs"], How::Plain),
    (r"(?:iridium|platinum|glow|heater|freeze|trailer) plug", &[], How::AnyEnd),
    (r"plug", &["spark-plugs"], How::Vague),
    (r"ignition coil(?: pack)?|coil (?:pack|on plug)", &["ignition-coil"], How::AnyEnd),
    (r"timing (?:chain|cover|belt (?:tensioner|idler))", &[], How::AnyEnd),
    (r"timing belt(?: kit)?", &["timing-belt"], How::Plain),
    (r"(?:drive |serpentine |accessory |fan )?(?:belt )?tensioner", &["belt-tensioner"], How::AnyEnd),
    (r"(?:seat|safety|tool) belt", &[], How::AnyEnd),
    (r"(?:serpentine|drive|accessory|fan|alternator|v|multi rib|poly v|micro v) belt|serpentine", &["drive-belt"], How::Plain),
    (r"belt", &["drive-belt", "timing-belt"], How::Vague),
    (r"crank(?:shaft)?(?: position)? sensor|ckp(?: sensor)?", &["crank-sensor"], How::AnyEnd),
    (r"cam(?:shaft)?(?: position)? sensor|cmp(?: sensor)?", &["cam-sensor"], How::AnyEnd),
    (r"(?:vvt|variable valve timing|valve timing|camshaft actuator)(?: control)?(?: (?:solenoid|valve|actuator))*", &["valve-timing-solenoid"], How::AnyEnd),
    (r"knock sensor", &["knock-sensor"], How::AnyEnd),
    (r"(?:mass )?air ?flow (?:sensor|meter) cleaner|maf(?: sensor)? cleaner", &[], How::AnyEnd),
    (r"(?:mass )?air ?flow (?:sensor|meter)|maf(?: sensor)?", &["air-flow-sensor"], How::AnyEnd),
    (r"(?:air )?intake (?:air )?(?:hose|boot|tube|duct)|air (?:hose|tube|duct)", &["intake-hose"], How::AnyEnd),
    (r"(?:upper |lower )?(?:intake(?: manifold)?|plenum) gasket(?: set)?", &["intake-gasket"], How::AnyEnd),
    (r"(?:map|manifold(?: absolute)? pressure|intake pressure) sensor", &["pressure-sensor"], How::AnyEnd),
    (r"throttle body", &["throttle-body"], How::Plain),
    (r"(?:locking )?(?:gas|fuel|filler) cap", &["gas-cap"], How::AnyEnd),
    (r"(?:fuel|gas) pump(?: (?:module|assembly))*", &["fuel-pump"], How::Plain),
    (r"fuel injector", &["fuel-injector"], How::Plain),
    (r"(?:canister|evap|vapor)? ?vent (?:valve|solenoid)", &[], How::AnyEnd),
    (r"(?:canister |evap |vapor )*(?:bleed|purge) (?:valve|solenoid|control valve)(?: solenoid)?", &["purge-valve"], How::AnyEnd),
    (r"(?:vapor|charcoal|evap|emission) canister", &["vapor-canister"], How::Plain),
    // Exhaust
    (
        r"(?:front|upstream|air fuel ratio|air fuel) (?:heated )?(?:oxygen |o2 )?sensor|(?:oxygen|o2) sensor (?:front|upstream)",
        &["front-oxygen-sensor"],
        How::AnyEnd,
    ),
    (r"(?:rear|downstream) (?:heated )?(?:oxygen|o2) sensor|(?:oxygen|o2) sensor (?:rear|downstream)", &["rear-oxygen-sensor"], How::AnyEnd),
    (r"(?:oxygen|o2|lambda) sensor", &["front-oxygen-sensor", "rear-oxygen-sensor"], How::AnyEnd),
    (r"catalytic converter", &["catalytic-converter"], How::Plain),
    (r"muffler", &["muffler"], How::Plain),
    (r"(?:egr|exhaust gas recirculation) valve", &["recirculation-valve"], How::Plain),
    // Cooling
    (r"thermostat(?: housing| assembly)?", &["thermostat"], How::Plain),
    (r"radiator", &["radiator"], How::Plain),
    // Electrical
    (r"(?:key fob|key|fob|remote|coin cell|coin) battery|cr ?20(?:16|25|32)(?: (?:coin |lithium |key )*battery)?", &["key-battery"], How::AnyEnd),
    (r"battery (?:terminal|clamp|cable end|post)(?: (?:end|clamp|kit))*", &["battery-terminals"], How::Plain),
    (r"(?:car |auto |automotive |12 ?v |12 ?volt |agm )*battery", &["battery"], How::Plain),
    (r"alternator", &["alternator"], How::Plain),
    (r"starter(?: motor)?", &["starter"], How::Plain),
    (r"(?:blade |mini |micro )*fuse", &["fuses"], How::Plain),
    (r"(?:head light|low beam|high beam)(?: \w+)? (?:bulb|capsule)|(?:halogen|led|xenon) head light(?: bulb)?", &["headlight-bulb"], How::AnyEnd),
    (r"(?:rear turn signal|tail light|brake light|stop light|back up light|reverse light)(?: \w+)? bulb", &["taillight-bulb"], How::AnyEnd),
    (r"front turn signal(?: light)? bulb", &["front-signal-bulb"], How::AnyEnd),
    (r"turn signal(?: light)? bulb", &["front-signal-bulb", "taillight-bulb"], How::AnyEnd),
    (r"(?:side )?marker(?: light)? bulb", &["side-marker-bulb"], How::AnyEnd),
    (r"license(?: plate)?(?: light)? bulb", &["plate-bulb"], How::AnyEnd),
    (r"bulb", &["headlight-bulb", "front-signal-bulb", "taillight-bulb", "side-marker-bulb", "plate-bulb"], How::Vague),
    // Brakes and wheels
    (r"brake (?:light|cleaner|line|hose|switch|dust|hardware|controller|booster|shoe spring)", &[], How::AnyEnd),
    (r"(?:brake |disc |ceramic |metallic |organic )+pad|brake (?:shoe|lining)", &["front-pads", "rear-pads"], How::Plain),
    (r"pad", &["front-pads", "rear-pads"], How::Vague),
    (r"(?:brake |disc |drum )*(?:rotor|disc|drum)", &["front-rotors", "rear-rotors"], How::Plain),
    (r"(?:brake )?caliper", &["brake-caliper"], How::Plain),
    (r"(?:tpms|tire pressure(?: monitor)?)(?: system)? sensor|tpms", &["tire-sensor"], How::Plain),
    (r"(?:lug|wheel) (?:nuts?|bolts?|locks?)", &["wheel-nuts"], How::Plain),
    (r"(?:abs|wheel speed)(?: wheel)?(?: speed)? sensor", &["wheel-speed-sensor"], How::AnyEnd),
    (r"wheel (?:hub )?bearing(?: (?:&|and) hub)?(?: assembly)?|(?:wheel )?hub(?: bearing)?(?: assembly)?", &["wheel-bearing"], How::Plain),
    (r"(?:p|lt)?[123]\d5 ?/ ?\d\d ?/? ?z?r? ?(?:1[3-9]|2[0-6])(?: \d\d\d?[h-z]r?)?", &["tires"], How::AnyEnd),
    (r"(?:all season |winter |snow |summer )tire", &["tires"], How::Plain),
    (r"tire", &["tires"], How::Vague),
    // Suspension and steering
    (r"(?:loaded |quick |complete )*strut(?: (?:&|and) (?:coil )?spring)?(?: assembly)?", &["front-struts", "rear-shocks"], How::Plain),
    (r"shock(?: absorber)?", &["front-struts", "rear-shocks"], How::Plain),
    (r"(?:sway bar|stabilizer(?: bar)?|anti roll bar) (?:end )?link|end link", &["stabilizer-links"], How::AnyEnd),
    (r"control arm|ball joint", &["control-arm"], How::Plain),
    (r"(?:inner |outer )?tie rod(?: end)?", &["tie-rod-end"], How::AnyEnd),
    (r"(?:cv|half|drive) (?:axle|shaft|joint)(?: (?:shaft|assembly))*|cv boot|axle (?:shaft|assembly)", &["cv-axle"], How::AnyEnd),
    // Body
    (r"washer pump", &["washer-pump"], How::AnyEnd),
    (r"(?:rear|back) (?:window )?wiper(?: (?:blade|insert|refill))*", &["rear-wiper"], How::Plain),
    (r"wiper(?: (?:blade|insert|refill))+", &["wiper-blades"], How::Plain),
    (r"wiper|blade", &["wiper-blades"], How::Vague),
];
const SIDES: &[(&str, &[&str])] = &[
    (r"\bfront\b", &["front-pads", "front-rotors", "front-struts", "front-signal-bulb", "front-oxygen-sensor"]),
    (r"\brear\b|\bshoe\b|\bdrum\b", &["rear-pads", "rear-rotors", "rear-shocks", "taillight-bulb", "rear-oxygen-sensor"]),
];
use super::{fits::values_of, supplies::ALL_SUPPLIES};
use crate::{
    js::{Re, text::len},
    models::{MODELS, Model},
    papers::visit_words::plain_of,
};
use indexmap::{IndexMap, IndexSet};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

enum How {
    AnyEnd,
    Vague,
    Plain,
}
struct Named {
    /// What it can be. Empty if it is something else, such as a tool.
    means: Vec<&'static str>,
    /// The word alone doesn't say it. Only the job, the number or the list next to it does.
    vague: bool,
}
static PATTERNS: LazyLock<Vec<Re>> = LazyLock::new(|| {
    PART_NAMES
        .iter()
        .map(|(words, _, how)| {
            let end = if matches!(how, How::AnyEnd) { "()".to_string() } else { format!(r"( {GOES_WITH}\b)?") };
            Re::new(format!(r"(?<![\w-])(?:{words})(?!\w){end}"), "g")
        })
        .collect()
});
/// 'Oil and filter' are two things. Any other pair of names is one thing that can be either.
fn is_both(means: &[&str]) -> bool {
    means.contains(&"engine-oil") && means.contains(&"oil-filter")
}
static SIDE_PATTERNS: LazyLock<Vec<Re>> = LazyLock::new(|| SIDES.iter().map(|(pattern, _)| Re::new(pattern, "")).collect());
fn named_in(text: &str) -> Vec<Named> {
    let mut found = vec![];
    // What has been understood is blanked out, so that nothing else is made of its words.
    let mut left = text.to_string();
    for (is, (_, means, how)) in PATTERNS.iter().zip(PART_NAMES) {
        if let std::borrow::Cow::Owned(next) = is.replace_by(&left, |m| {
            if !m.or(1).is_empty() {
                found.push(Named { means: vec![], vague: false })
            } else if is_both(means) {
                found.extend(means.iter().map(|&id| Named { means: vec![id], vague: false }))
            } else {
                found.push(Named { means: means.to_vec(), vague: matches!(how, How::Vague) })
            }
            "#".repeat(len(m.all()))
        }) {
            left = next
        }
    }
    found.into_iter().flat_map(|one| on_sides(one, text)).collect()
}
/// 'Front and rear pads' are two things, and 'front pads' are no other pads than those of the brakes.
fn on_sides(one: Named, text: &str) -> Vec<Named> {
    let mut said = vec![];
    if one.means.len() > 1 {
        for (side, (_, ids)) in SIDE_PATTERNS.iter().zip(SIDES) {
            if side.test(text) {
                said.extend(one.means.iter().filter(|id| ids.contains(id)).map(|&id| Named { means: vec![id], vague: false }))
            }
        }
    }
    if said.is_empty() { vec![one] } else { said }
}
/// What is known to fit one model, to know a part by its number alone: 'PF-47'
pub struct KnownNumber {
    pub supply: &'static str,
    pub is: Re,
    source: String,
}
impl Serialize for KnownNumber {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        serde_json::json!({"supply":self.supply,"is":{"$regex":[self.source,"i"]}}).serialize(s)
    }
}
static KNOWN: LazyLock<Vec<Vec<KnownNumber>>> =
    LazyLock::new(|| MODELS.iter().map(|model| ALL_SUPPLIES.iter().flat_map(|s| numbers_in(s.id, &values_of(s, Some(model)))).collect()).collect());
static BY_MODEL: LazyLock<Vec<Vec<&KnownNumber>>> = LazyLock::new(|| KNOWN.iter().map(|v| v.iter().collect()).collect());
pub fn numbers_for(model: Option<&Model>) -> &'static [&'static KnownNumber] {
    model.and_then(|model| MODELS.iter().position(|m| m.name == model.name)).map_or(&[], |i| BY_MODEL[i].as_slice())
}
/// 'ACDelco PF47', 'T-IV (GM 88900925)'. Grades, lengths and sizes are no numbers of a part.
fn numbers_in(supply: &'static str, values: &[String]) -> Vec<KnownNumber> {
    let bulb = supply.ends_with("-bulb");
    values
        .iter()
        .flat_map(|value| re!(r"(?<![\w-])(?:([A-Za-z]{3,}) )?(?=[A-Z\d-]*\d)([A-Z\d][A-Z\d-]*)(?![\w-])", "g").all(value))
        .filter_map(|m| {
            let brand = m.or(1);
            let number = m.or(2);
            let signs = re!(r"-|(?<=[A-Z])(?=\d)|(?<=\d)(?=[A-Z])", "g").replace(number, "[ -]?");
            let alone = format!(r"(?<![A-Z\d]){signs}(?![A-Z\d])");
            // '194' and '51040' can be a price or an amount, but not next to a bulb or behind a brand.
            let source = if bulb && len(number) < 6 {
                format!(r"(?=.*(?:bulb|lamp|blb|light)).*(?<![\w.-]){signs}(?![\w.-])")
            } else if !re!(r"^(?:\d{1,5}|.{1,3})$").test(number) {
                alone
            } else if !brand.is_empty() && re!(r"^\d{4,5}$").test(number) {
                format!(r"(?<![A-Z\d]){brand} (?:[A-Z]+ ){{0,2}}{alone}")
            } else {
                return None;
            };
            grade_in(number).is_none().then(|| KnownNumber { supply, is: Re::new(&source, "i"), source })
        })
        .collect()
}
/// The parts that a line surely names. The ones its job takes decide where the words leave several
/// open. The shopping list only decides between the front and the rear, because 'filter' alone can
/// be one that isn't on the list.
pub fn supplies_in(line: &str, taken: &[String], numbers: &[&KnownNumber], listed: &[String]) -> Vec<String> {
    let mut by_number = IndexSet::new();
    for mut means in numbered_in(line, numbers) {
        if means.len() != 1 {
            means.retain(|id| listed.iter().any(|s| s == id))
        }
        if means.len() == 1
            && let Some(one) = means.first()
        {
            by_number.insert(*one);
        }
    }
    let mut found = by_number.clone();
    for Named { means, vague } in named_in(&plain_of(line).text) {
        if means.len() == 1 && !vague {
            found.insert(means[0]);
            continue;
        }
        if means.iter().any(|id| by_number.contains(id)) {
            continue;
        }
        let among = |list: &[String]| means.iter().copied().filter(|id| list.iter().any(|s| s == id)).collect::<Vec<_>>();
        let can = among(taken);
        let wanted = if can.is_empty() && !vague { among(listed) } else { can };
        if let [one] = wanted.as_slice() {
            found.insert(*one);
        }
    }
    found.into_iter().map(String::from).collect()
}
/// What each number in the line can be. A bulb 194 lights the license plate as well as the side of the car.
fn numbered_in(line: &str, numbers: &[&KnownNumber]) -> Vec<IndexSet<&'static str>> {
    let mut found = IndexMap::new();
    for n in numbers {
        if n.is.test(line) {
            found.entry(&n.source).or_insert_with(IndexSet::new).insert(n.supply);
        }
    }
    found.into_values().collect()
}
/// Whether a line says what it is about, even if that isn't clear or isn't a part. 'STP SA9876' doesn't.
pub fn says_what(line: &str, numbers: &[&KnownNumber]) -> bool {
    numbers.iter().any(|n| n.is.test(line)) || !named_in(&plain_of(line).text).is_empty()
}
/// 'SAE 5W-30' as '5w30', to tell whether somebody bought another grade than the one that fits.
pub fn grade_in(text: &str) -> Option<String> {
    let m = re!(r"\b(\d{1,2}) ?w ?-? ?(\d{1,3})\b", "i").exec(text)?;
    Some(format!("{}w{}", m.or(1), m.or(2)))
}
#[derive(Deserialize)]
struct Pattern {
    #[serde(rename = "$regex")]
    regex: (String, String),
}
#[derive(Deserialize)]
struct GivenNumber {
    supply: String,
    is: Pattern,
}
fn known(numbers: Vec<GivenNumber>) -> Vec<&'static KnownNumber> {
    numbers.into_iter().filter_map(|n| KNOWN.iter().flatten().find(|one| one.supply == n.supply && one.source == n.is.regex.0)).collect()
}
bridge! {
"numbersFor"=>|g|say(numbers_for(g.get(0)?)),
"suppliesIn"=>|g|say(supplies_in(&g.get::<String>(0)?,&g.get::<Vec<_>>(1)?,&known(g.get(2)?),&g.get::<Option<Vec<_>>>(3)?.unwrap_or_default())),
"saysWhat"=>|g|say(says_what(&g.get::<String>(0)?,&known(g.get(1)?))),
"gradeIn"=>|g|say(grade_in(&g.get::<String>(0)?)),
}
