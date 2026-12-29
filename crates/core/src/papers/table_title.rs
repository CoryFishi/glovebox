//! Names work that no job stands for, in as few of the words of the file as say it.
use crate::js::text::{len, upper_first};
/// Shops write down what to do: 'R&R rear shocks'. In a log it was done: 'Rear shocks replaced'.
pub fn as_done(words: &str) -> String {
    let plain=re!(r"[\s,;:–-]+(?:(?:inop(?:erative)?|bad|worn(?: out)?|leaking|broken?|failed|noisy|seized|cracked|dead|stuck)[\s,;:–-]+)?(?=(?:replaced|repaired|fixed|rebuilt)$)", "i").replace(words," ");
    if len(&plain) < 60 && !re!(r"[,;:.(]").test(&plain) {
        for (order, done) in [
            (re!(r"^(?:replace|repl|r ?& ?r|r\/r|rnr|remove (?:and|&) replace)\.? ", "i"), "replaced"),
            (re!(r"^install ", "i"), "installed"),
            (re!(r"^repair ", "i"), "repaired"),
            (re!(r"^(?:resurface|turn) ", "i"), "resurfaced"),
            (re!(r"^clean ", "i"), "cleaned"),
            (re!(r"^remove ", "i"), "removed"),
            (re!(r"^rebuild ", "i"), "rebuilt"),
        ] {
            if order.test(&plain) {
                return upper(&format!("{} {done}", order.replace(&plain, "")));
            }
        }
    }
    upper(&plain)
}
pub fn upper(text: &str) -> String {
    upper_first(text)
}
/// Things of a car, where no job stands for them.
pub fn names_thing(text: &str) -> bool {
    re!(r"\b(?:alternator|starter|(?:water|fuel|oil|vacuum) pump|thermostat|radiator|hoses?|struts?|shocks?|shock absorbers?|control arms?|ball joints?|tie rods?|axles?|cv|(?:wheel )?bearings?|hubs?|calipers?|rotors?|dis[ck]s?|drums?|sensors?|catalytic|converter|muffler|exhaust|compressor|condenser|evaporator|window|regulator|door|mirror|windshield|glass|chip|radio|stereo|speakers?|camera|dash ?cam|fuses?|relay|tensioner|pulley|gaskets?|valves?|injectors?|coils?|clutch|flywheel|bushings?|links?|seats?|carpet|paint|dent|scratch|tint|hitch|rack|mats?|bumper|fender|hood|trunk|lift ?gate|tail ?gate|springs?|wires?|wiring|harness|cap|seal|manifold|turbo|tune[- ]?up|service|\d+k|dash|headliner|antenna|horn|lock|key|flat|tow|car wash|suspension|steering|module|motor|solenoid|line|tank|pan|plugs?|brakes?|tires?|wheels?|belts?|filters?|fluids?|battery|lights?|bulbs?|wipers?|ac|a\/c|(?:engine|motor|transmission|strut) mounts?|engine|transmission|differentials?|diffs?|transfer case|drive ?shaft|u[- ]?joints?|cylinders?|chain|cooler|heater|blower|fan|handle|latch|hinges?|cables?|switch|actuator|lens|housing|trim|molding|weather ?strip\w*|sun ?roof|moon ?roof|roof|visor|console|shifter|pedal|booster|air ?bag|alarm|liner|running boards?|tonneau|mud ?flaps?|lift kit|winch|skid plate|sway bar|stabilizer|frame|rust|lug nuts?|tpms|throttle|egr|pcv|evap|canister|carburetor|distributor|ignition|computer|body work|bodywork)\b", "i").test(text)
}

/// Whether a part of a text is about more than the jobs in it. With is_beside one of them is in the same sentence.
pub fn is_more(text: &str, jobs: &[String], is_beside: bool) -> bool {
    let has = |id: &str| jobs.iter().any(|job| job == id);
    // 'Rear shelf rattle fixed' says enough, whatever it is about.
    if (!names_thing(text)&&!re!(r"^(?:(?!(?:by|at|in|for|with|on|it|them|was|were|and)\b)[^\s\d]\S* ){2,}(?:(?:replaced|repaired|fixed|rebuilt|installed|welded|patched)(?:\/(?=\w)|$))+$", "i").test(text))
// These go with the job that stands next to them: 'Transmission service, pan, filter'.
||re!(r"^(?:(?:new|the|a|its|replaced?|changed?|installed) )*(?:filters?|fluids?|pan|(?:pan )?gaskets?|kit|(?:crush )?washers?|elements?|drain plug|seals?|hardware|clips|labou?r|parts)(?: (?:replaced|replacement|changed?|exchanged?|installed|cleaned|cleaning))?$", "i").test(text)
// 'Hood' in 'Hood and trunk latches lubricated'
||(has("hinges")&&is_beside&&re!(r"^(?:hood|doors?|trunk|(?:tail|lift) ?gate|locks?|latch(?:es)?|hinges?)(?: (?:lubricated|greased))?$", "i").test(text))
// What somebody looks at who checks the brakes.
||(has("brake-check")&&is_beside&&re!(r"^(?:\W|\b(?:brakes?|pads?|shoes?|linings?|rotors?|dis[ck]s?|drums?|calipers?|lines?|hoses?|hardware|front|rear|and|all)\b)+$", "i").test(text)){return false}
    let has_pads = has("front-pads") || has("rear-pads");
    !(has_pads&&re!(r"^(?:\W|\b(?:replaced?|resurfaced?|turn(?:ed)?|machined?|cut|new|installed|front|rear|left|right|both|all|two|four|2|4|brakes?|rotors?|s|dis[ck]s?|drums?|hardware|kit|clips|pins|shims?|and|with|the|their|they)\b)+$", "i").test(text)&&(is_beside||re!(r"\b(?:resurfac\w*|turn(?:ed)?|machined?|cut)\b", "i").test(text)))
}
bridge! {
    "asDone" => |given| say(as_done(&given.get::<String>(0)?)),
    "upper" => |given| say(upper(&given.get::<String>(0)?)),
    "namesThing" => |given| say(names_thing(&given.get::<String>(0)?)),
    "isMore" => |given| say(is_more(&given.get::<String>(0)?, &given.get::<Vec<String>>(1)?, given.get(2)?)),
}
