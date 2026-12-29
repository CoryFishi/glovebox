//! Which jobs the words of a line stand for. Shops name a thing and what they did with it, in either order and mostly in
//! short: 'R&R FRT BRK PADS', 'Air filter checked'. So things and deeds are looked up on their own and then brought together.
use super::visit_words::{Cache, Plain, plain_of, respaced};
use crate::sort::InOrder;
use crate::{
    js::{
        Re,
        text::{slice, trim},
    },
    same::Same,
};
use indexmap::IndexSet;
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::{collections::HashSet, sync::LazyLock};
#[derive(Clone, Copy, PartialEq, Eq, Debug, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Deed {
    Replace,
    Flush,
    Service,
    Check,
    Top,
    Clean,
    Mend,
    Set,
    Reset,
    Rotate,
    Balance,
    Align,
    Mount,
    Swap,
    Grease,
    Wash,
    Charge,
    Update,
    Renew,
    Again,
    Handle,
    Keep,
    Named,
    Alone,
}
use Deed::*;
pub type Mention = Same<JobMention>;
#[skip_serializing_none]
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobMention {
    pub job: String,
    /// Named if only the thing stands there, as it would on a list of parts.
    pub how: Deed,
    /// It says that it was done: 'replaced', and not 'replace'.
    pub past: bool,
    /// Where the words begin and end in the line.
    pub from: usize,
    pub to: usize,
    /// Something else was done in the same line, and nobody here knows what is said about this.
    pub is_vague: Option<bool>,
}
type Jobs = &'static [&'static str];
#[derive(Clone, Copy, Default, PartialEq)]
enum Special {
    #[default]
    Regular,
    /// A size alone says that somebody has bought the tire, but '235/65R17 rotation' doesn't.
    Sized,
    /// Many of them are for the engine. One can be for the oil pan, or for a hole in a tire.
    Plugs,
    /// To some makers this is the filter of the engine, and to others the one of the cabin.
    Either,
}
/// What is renewed when it is replaced, and what a service or a flush of it means as well.
/// Alone: only if nothing else stands in the line, because the word is on many forms as well.
#[derive(Clone, Copy, Default)]
struct Meaning {
    special: Special,
    jobs: &'static [(Deed, Jobs)],
}
impl Meaning {
    fn get(self, d: Deed) -> Option<Jobs> {
        self.jobs.iter().find(|(how, _)| *how == d).map(|p| p.1)
    }
    /// Whether it is about a new part or a new fluid at all.
    fn renewed(self) -> bool {
        [Replace, Named, Service, Flush, Charge].iter().any(|&d| self.get(d).is_some())
    }
}
/// Every rule starts at a word boundary in the plain text. Skip it if no word starts with any of its possible first signs.
struct WordRule {
    initials: u128,
    rule: Re,
}
impl WordRule {
    fn new(first: &str, pattern: &str, flags: &str) -> Self {
        Self { initials: first.bytes().fold(0, |bits, b| bits | (1u128 << b)), rule: Re::new(pattern, flags) }
    }
}

/// What a line can be about, in plain words. The first one that fits takes its words along, so what only sounds like a
/// job stands before it: an oil pan is no oil, and a brake light is no brake.
static THINGS: LazyLock<Vec<(WordRule, Meaning)>> = LazyLock::new(|| {
    vec![
        (WordRule::new("c", r"(?<![^ ])(?:check engine(?: light)?)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (
            WordRule::new("abcemst", r"(?<![^ ])(?:(?:battery|coolant|temperature|engine|abs|traction|maintenance|service) (?:warning )?light)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("eo", r"(?<![^ ])(?:(?:engine )?oil (?:or|and|&|\/) (?:other |any )?(?:fluid )?leak)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("eo", r"(?<![^ ])(?:(?:engine )?oil level(?! (?:sensor|sender|switch|gauge|light|lamp|indicator|float)))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Top, &["oil-top-up"])] },
        ),
        (
            WordRule::new(
                "eo",
                r"(?<![^ ])(?:(?:engine )?oil (?:filter )?(?:pan|leak|pressure|cooler|light|lamp|level|life|drain|plug|cap|filler|pump|seal|gasket|housing|line|sensor|switch|disposal|fee|consumption|monitor|separator|stain|spill|undercoat|recycle|absorbent|funnel|wrench|additive|treatment|filter wrench|city)(?: (?:light|switch|sensor|monitor|gasket|plug|line|fee|pan))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("guw", r"(?<![^ ])(?:(?:used|waste|gear shift) oil(?: (?:disposal|fee|recycle))*)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        // 'Changed oil in rear differential'
        (
            WordRule::new(
                "fglo",
                r"(?<![^ ])(?:(?:gear )?(?:oil|fluid|lube|lubricant) (?:in|of|for|to|from)(?: (?:the|both|all|front|rear|center|and|&))* (?:differential|transfer case|axle|rear end)(?:(?: ?(?:,|\/|and|&|the|front|rear))+ ?(?:differential|transfer case|axle))*)(?![^ ])",
                "g",
            ),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["axle-fluid"]), (Flush, &["axle-fluid"]), (Service, &["axle-fluid"]), (Named, &["axle-fluid"])],
            },
        ),
        (
            WordRule::new("flo", r"(?<![^ ])(?:(?:oil|fluid|lube) (?:in|of|for|to|from)(?: (?:the|auto|automatic|manual))* transmission)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Replace, &["transmission-fluid"]),
                    (Flush, &["transmission-fluid"]),
                    (Service, &["transmission-fluid"]),
                    (Named, &["transmission-fluid"]),
                ],
            },
        ),
        (
            WordRule::new(
                "eo",
                r"(?<![^ ])(?:(?:engine )?oil(?=(?: ?(?:,|and|&|\/))+ ?(?:coolant|transmission|fuel|water|turbo|vacuum|power steering|brake)(?: [a-z]+)? (?:line|hose|cooler|pipe|tube)(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "ce",
                r"(?<![^ ])(?:(?:engine )?coolant(?=(?: ?(?:,|and|&|\/))+ ?(?:heater|radiator|oil|transmission|fuel|vacuum|brake|bypass)(?: [a-z]+)? (?:line|hose|pipe|tube)(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "p",
                r"(?<![^ ])(?:power steering(?=(?: ?(?:,|and|&|\/))+ ?(?:ac|alternator|serpentine|drive|fan|timing|water|brake|transmission|fuel|coolant|heater|radiator)(?: [a-z]+)? (?:belt|hose|line|pump|cooler|seal)(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        // 'Battery and starter cables', 'oil and coolant lines': none of them is a battery or oil.
        (
            WordRule::new(
                "b",
                r"(?<![^ ])(?:battery(?=(?: ?(?:,|and|&|\/))+ ?(?:starter|alternator|solenoid)(?: [a-z]+)? (?:cable|wire)(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "w",
                r"(?<![^ ])(?:wiper(?=(?: ?(?:,|and|&|\/))+ ?(?:washer|window|door|head light|turn)(?: [a-z]+)? (?:motor|switch)(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (WordRule::new("o", r"(?<![^ ])(?:oil undercoat)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (WordRule::new("l", r"(?<![^ ])(?:leak (?:engine )?oil)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (WordRule::new("g", r"(?<![^ ])(?:gas ?,? oil ?,? ?(?:&|and)? ?lube)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (
            WordRule::new(
                "cdefghrt",
                r"(?<![^ ])(?:(?:(?:coolant|radiator|transmission|differential|transfer case|engine) )?(?:drain|freeze|glow|heater) plug(?: (?:gasket|washer))?)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        // 'PLUG,ENG OIL DRN'
        // Catalogs and dealers name the thing first: 'FILTER-FUEL', 'BELT, TIMING', 'PLUGS, SPARK'. Behind another word it is only the next one of a list: 'fan belt, timing'.
        (
            WordRule::new(
                "p",
                r"(?<![^ ])(?:(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:plug)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:(?:(?:engine|oil|coolant|radiator|transmission|differential|transfer case|axle|fluid) )*(?:drain|fill|filler|freeze|glow|heater|hole))(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("w", r"(?<![^ ])(?:washer(?=(?: [.:|;,-])* (?:fill|topoff)(?: |$)))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Top, &["washer-fluid"]), (Set, &["washer-fluid"])] },
        ),
        (
            WordRule::new("w", r"(?<![^ ])(?:(?<=(?:fill|topoff) (?:the |up )?)washer(?! [a-z]))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Top, &["washer-fluid"]), (Set, &["washer-fluid"])] },
        ),
        (WordRule::new("b", r"(?<![^ ])(?:(?:brake|break) (?:light|lamp|tail light) switch)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (
            WordRule::new(
                "bfhlt",
                r"(?<![^ ])(?:(?:head light|tail light|fog light|brake light|break light|light|lamp) (?:assembly|housing|lens|restore|restoration|module|ballast|bracket|switch|relay|harness))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("ehp", r"(?<![^ ])(?:(?:parking|emergency|hand) brake(?: (?:cable|shoe))?)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Check, &["brake-check"])] },
        ),
        (
            WordRule::new(
                "b",
                r"(?<![^ ])(?:brake (?:line|hose|pedal|master cylinder|booster|cleaner|dust|hardware|sensor|cable|controller|assist|wheel cylinder|caliper|fluid leak)(?: (?:kit|sensor))?)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (WordRule::new("msw", r"(?<![^ ])(?:(?:master|wheel|slave) cylinder)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (
            WordRule::new(
                "b",
                r"(?<![^ ])(?:battery (?:cable|terminal|tray|hold down|clamp|fee|core|connection|post|protector|cover|box|maintainer|charger|disposal|recycle)(?: (?:fee|charge|end))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("ht", r"(?<![^ ])(?:(?:hybrid|hv|high voltage|traction) battery(?: pack)?)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "acdgorstw",
                r"(?<![^ ])(?:(?:(?:tpms|tire pressure|tire|wheel) )?(?:sensor|alarm|remote start|remote starter|dash ?cam|camera|tracker|gps|opener) battery)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "b",
                r"(?<![^ ])(?:battery (?:in|for|of|inside) (?:(?:the|his|her|their|a|both|customer|spare|car) )*(?:key fob|smart key|key|fob|remote(?! start)|transmitter))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["key-battery"]), (Service, &["key-battery"]), (Named, &["key-battery"])] },
        ),
        (
            WordRule::new("fkrst", r"(?<![^ ])(?:(?:key fob|key|fob|remote|smart key|transmitter) battery)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["key-battery"]), (Service, &["key-battery"]), (Named, &["key-battery"])] },
        ),
        // 'BATTERY, TRANSMITTER CR2450' and 'BATTERY,KEYLESS ENTRY'
        (
            WordRule::new(
                "b",
                r"(?<![^ ])(?:battery ?[,(]? ?(?:for )?(?:key fob|smart key|key(?! (?:in|at|on|under|inside|left|drop)(?![^ ]))|fob|remote(?! start)|transmitter|keyless(?: entry)?(?: (?:transmitter|remote|fob))?)(?: cr ?\d{4})?)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["key-battery"]), (Service, &["key-battery"]), (Named, &["key-battery"])] },
        ),
        (
            WordRule::new("b", r"(?<![^ ])(?:battery ?[,(]? ?(?:(?:lithium|coin|cell|3 ?v) )*cr ?\d{4})(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["key-battery"]), (Service, &["key-battery"]), (Named, &["key-battery"])] },
        ),
        (WordRule::new("bo", r"(?<![^ ])(?:onstar (?:back ?up )?battery|battery ?,? ?onstar)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (
            WordRule::new("fkrt", r"(?<![^ ])(?:(?:key fob|key|remote|fob|transmitter) (?:battery )?cr ?\d{4})(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["key-battery"]), (Service, &["key-battery"]), (Named, &["key-battery"])] },
        ),
        (
            WordRule::new("c", r"(?<![^ ])(?:cr ?(?:1[26]\d\d|20(?:16|25|32)|24(?:30|50))(?: battery)?)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["key-battery"]), (Service, &["key-battery"]), (Named, &["key-battery"])] },
        ),
        (
            WordRule::new("w", r"(?<![^ ])(?:wiper arm ?(?:and|&|,|\/) ?(?:wiper )?blade)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["wipers"]), (Named, &["wipers"])] },
        ),
        (
            WordRule::new("w", r"(?<![^ ])(?:wiper (?:motor|arm|transmission|linkage|switch|module|relay))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("w", r"(?<![^ ])(?:(?:windshield |wiper |window )?washer (?:tank|reservoir|bottle))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Top, &["washer-fluid"]), (Set, &["washer-fluid"])] },
        ),
        (
            WordRule::new("w", r"(?<![^ ])(?:(?:windshield |wiper |window )?washer (?:pump|nozzle|hose|jet|motor|leak))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("w", r"(?<![^ ])(?:(?:windshield )?(?:washer|wash) (?:fluid|solvent|fl))(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Replace, &["washer-fluid"]),
                    (Flush, &["washer-fluid"]),
                    (Service, &["washer-fluid"]),
                    (Named, &["washer-fluid"]),
                    (Top, &["washer-fluid"]),
                    (Set, &["washer-fluid"]),
                ],
            },
        ),
        (
            WordRule::new("w", r"(?<![^ ])(?:wiper fluid)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Replace, &["washer-fluid"]),
                    (Flush, &["washer-fluid"]),
                    (Service, &["washer-fluid"]),
                    (Named, &["washer-fluid"]),
                    (Top, &["washer-fluid"]),
                    (Set, &["washer-fluid"]),
                ],
            },
        ),
        (
            WordRule::new(
                "a",
                r"(?<![^ ])(?:air (?:bag|pump|flow|hose|tube|duct|compressor|suspension|spring|shock|ride|intake hose|box|gun|line|door)(?: (?:light|sensor|module))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "t",
                r"(?<![^ ])(?:tire (?:repair|patch|plug|gauge|disposal|fee|tax|recycle|hazard|protection|sealant|shine|tread|wear|warranty|certificate|storage|scrap|iron|rod)(?: (?:fee|tax|plan|warranty|kit|depth))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "t",
                r"(?<![^ ])(?:(?:tpms|tire pressure(?: monitor)?|tire) (?:sensor|valve|kit|service kit|rebuild kit|repair kit|module|stem)(?: kit)?)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        // Whatever stands between them, a kit is only a part.
        (WordRule::new("t", r"(?<![^ ])(?:tpms (?:[a-z]+ ){0,3}kit)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (
            WordRule::new("t", r"(?<![^ ])(?:tpms (?:programmable|universal|smart|multi application) sensor)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (WordRule::new("v", r"(?<![^ ])(?:valve stem)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (
            WordRule::new("lt", r"(?<![^ ])(?:(?:tpms|tire pressure(?: monitor)?(?: system| light)?|tire light|tire inflation|low tire))(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Check, &["tire-pressure"]),
                    (Set, &["tire-pressure"]),
                    (Reset, &["tire-pressure"]),
                    (Top, &["tire-pressure"]),
                    (Service, &["tire-pressure"]),
                    (Named, &["tire-pressure"]),
                ],
            },
        ),
        (WordRule::new("a", r"(?<![^ ])(?:air check)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[(Named, &["tire-pressure"])] }),
        (
            WordRule::new("t", r"(?<![^ ])(?:tire (?:condition|wear)? ?(?:and|&) (?:air )?(?:pressure|inflation))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Check, &["tire-pressure"]), (Set, &["tire-pressure"]), (Named, &["tire-pressure"])] },
        ),
        (
            WordRule::new("w", r"(?<![^ ])(?:wheel (?:bearing|hub|lock|nut|stud|speed sensor|seal|weight|cover|cap|well|liner)(?: assembly)?)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Check, &["chassis-check"])] },
        ),
        (
            WordRule::new(
                "bct",
                r"(?<![^ ])(?:(?:timing|cam|balance) (?:chain|cover|tensioner|gear|advance)(?: (?:cover|gasket|tensioner|kit))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "abcdfmpstv",
                r"(?<![^ ])(?:(?:(?:serpentine|drive|accessory|fan|alternator|timing|cam|v|multi rib|poly v|power steering|ac) )?belt (?:tensioner|idler|pulley)(?: (?:pulley|assembly))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (WordRule::new("s", r"(?<![^ ])(?:(?:seat|safety) belt)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[(Check, &["seat-belts"])] }),
        (
            WordRule::new(
                "bct",
                r"(?<![^ ])(?:(?:(?:timing|cam) ?belt|t ?\/? ?belt)(?: kit)?|(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:belt)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:timing|cam)(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["timing-belt"]), (Service, &["timing-belt"]), (Named, &["timing-belt"])] },
        ),
        (
            WordRule::new(
                "ct",
                r"(?<![^ ])(?:(?:timing|cam)(?=(?: ?(?:,|and|&|\/))+ ?(?:serpentine|drive|accessory(?: drive)?|fan|alternator|generator|v(?: rib)?|multi rib|poly (?:v|rib)|power steering(?: pump)?|ac(?: compressor)?|compressor|water pump|air pump) belt(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["timing-belt"]), (Service, &["timing-belt"]), (Named, &["timing-belt"])] },
        ),
        (
            WordRule::new("ads", r"(?<![^ ])(?:(?:serpentine|(?<!wheel )drive|accessory)(?=(?: ?(?:,|and|&|\/))+ ?(?:timing|cam) belt(?: |$)))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["drive-belt"]), (Service, &["drive-belt"]), (Named, &["drive-belt"])] },
        ),
        (
            WordRule::new(
                "abcdfgmpsvw",
                r"(?<![^ ])(?:(?:serpentine|drive|accessory(?: drive)?|fan|alternator|generator|v(?: rib)?|multi rib|poly (?:v|rib)|power steering(?: pump)?|ac(?: compressor)?|compressor|water pump|air pump) belt(?: (?:and|&) tensioner)?|(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:belt)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:(?:serpentine|drive|accessory(?: drive)?|fan|alternator|generator|v(?: rib)?|multi rib|poly (?:v|rib)|power steering(?: pump)?|ac(?: compressor)?|compressor|water pump|air pump)(?: (?:and|&) (?:serpentine|drive|accessory(?: drive)?|fan|alternator|generator|v(?: rib)?|multi rib|poly (?:v|rib)|power steering(?: pump)?|ac(?: compressor)?|compressor|water pump|air pump))*)(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["drive-belt"]), (Service, &["drive-belt"]), (Named, &["drive-belt"]), (Check, &["belt-check"])],
            },
        ),
        (
            WordRule::new("s", r"(?<![^ ])(?:serpentine)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["drive-belt"]), (Service, &["drive-belt"]), (Named, &["drive-belt"]), (Check, &["belt-check"])],
            },
        ),
        (
            WordRule::new("b", r"(?<![^ ])(?:belt)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["drive-belt"]), (Check, &["belt-check"])] },
        ),
        // 'Engine and transmission fluid' are two fluids.
        (
            WordRule::new(
                "em",
                r"(?<![^ ])(?:(?:engine|motor)(?=(?:(?: ?(?:,|and|&|\/))+ ?(?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear)(?: (?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear))*)+ (?:fluid|oil)(?! leak)(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["oil"]), (Flush, &["oil"]), (Service, &["oil"])] },
        ),
        (
            WordRule::new(
                "amt",
                r"(?<![^ ])(?:(?:auto |automatic |manual )?transmission(?=(?:(?: ?(?:,|and|&|\/))+ ?(?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear)(?: (?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear))*)+ (?:fluid|oil)(?! leak)(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["transmission-fluid"]), (Flush, &["transmission-fluid"]), (Service, &["transmission-fluid"])],
            },
        ),
        (
            WordRule::new(
                "dt",
                r"(?<![^ ])(?:(?:differential|transfer case)(?=(?:(?: ?(?:,|and|&|\/))+ ?(?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear)(?: (?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear))*)+ (?:fluid|oil)(?! leak)(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["axle-fluid"]), (Flush, &["axle-fluid"]), (Service, &["axle-fluid"])] },
        ),
        (
            WordRule::new(
                "p",
                r"(?<![^ ])(?:power steering(?=(?:(?: ?(?:,|and|&|\/))+ ?(?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear)(?: (?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear))*)+ (?:fluid|oil)(?! leak)(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["steering-fluid"]), (Flush, &["steering-fluid"]), (Service, &["steering-fluid"])] },
        ),
        (
            WordRule::new(
                "b",
                r"(?<![^ ])(?:(?:brake|break)(?=(?:(?: ?(?:,|and|&|\/))+ ?(?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear)(?: (?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear))*)+ (?:fluid|oil)(?! leak)(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["brake-fluid"]), (Flush, &["brake-fluid"])] },
        ),
        (
            WordRule::new(
                "ehimp",
                r"(?<![^ ])(?:(?:hybrid|inverter|electric drive|power control unit|hev|ev|motor electronics) (?:system )?coolant)(?![^ ])",
                "g",
            ),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["hybrid-coolant"]), (Flush, &["hybrid-coolant"]), (Service, &["hybrid-coolant"]), (Named, &["hybrid-coolant"])],
            },
        ),
        (
            WordRule::new("i", r"(?<![^ ])(?:inverter cooling system)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["hybrid-coolant"]), (Flush, &["hybrid-coolant"]), (Service, &["hybrid-coolant"]), (Named, &["hybrid-coolant"])],
            },
        ),
        (
            WordRule::new("cr", r"(?<![^ ])(?:(?:coolant|cooling|radiator) (?:system )?(?:conditioner|sealer|stop leak|additive|dye))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "cr",
                r"(?<![^ ])(?:(?:coolant|radiator|cooling) (?:leak|loss|temp|temperature|sensor|hose|cap|fan|pipe|line|thermostat|mount|support|bypass)(?: (?:tank|sensor|switch|hose|motor|assembly))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Check, &["cooling-check"])] },
        ),
        (
            WordRule::new(
                "cr",
                r"(?<![^ ])(?:(?:coolant|radiator) (?:(?:overflow|recovery|expansion) )?(?:reservoir|tank|bottle|overflow)(?: (?:sensor|hose|cap|tank))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Check, &["cooling-check"]), (Top, &["coolant-top-up"]), (Set, &["coolant-top-up"])] },
        ),
        (
            WordRule::new("d", r"(?<![^ ])(?:dex ?cool(?: coolant)?)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Replace, &["coolant"]),
                    (Flush, &["coolant"]),
                    (Service, &["coolant"]),
                    (Named, &["coolant"]),
                    (Set, &["coolant"]),
                    (Top, &["coolant-top-up"]),
                    (Check, &["cooling-check"]),
                ],
            },
        ),
        (
            WordRule::new("ce", r"(?<![^ ])(?:(?:engine )?coolant(?: system)?)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Replace, &["coolant"]),
                    (Flush, &["coolant"]),
                    (Service, &["coolant"]),
                    (Named, &["coolant"]),
                    (Top, &["coolant-top-up"]),
                    (Check, &["cooling-check"]),
                ],
            },
        ),
        // Whoever fills it again has let the old coolant out.
        (
            WordRule::new("c", r"(?<![^ ])(?:cooling system)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Flush, &["coolant"]), (Service, &["coolant"]), (Set, &["coolant"]), (Check, &["cooling-check"])] },
        ),
        (
            WordRule::new("r", r"(?<![^ ])(?:radiator)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Flush, &["coolant"]), (Service, &["coolant"]), (Top, &["coolant-top-up"]), (Check, &["cooling-check"])],
            },
        ),
        (
            WordRule::new(
                "amt",
                r"(?<![^ ])(?:(?:auto |automatic |manual )?transmission (?:cooler|line|mount|pan|gasket|leak|range|control|module|sensor|solenoid|seal|computer|cable|shift)(?: (?:line|gasket|module|sensor|switch|leak))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "p",
                r"(?<![^ ])(?:power steering (?:pump|hose|rack|leak|line|reservoir|cooler|motor|module|belt|switch|gear)(?: (?:pump|hose|assembly))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        // The ATF in a steering pump or a transfer case is only the kind of its fluid.
        (
            WordRule::new("p", r"(?<![^ ])(?:power steering(?: system)?(?: fluid)?(?: ?,? ?(?:atf|dexron|mercon)(?: (?:ii|iii|v|vi|lv|sp))?)?)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["steering-fluid"]), (Flush, &["steering-fluid"]), (Service, &["steering-fluid"])] },
        ),
        (
            WordRule::new(
                " &/adflprt",
                r"(?<![^ ])(?:(?:front|rear|limited slip|transfer case|awd)?(?: ?(?:and|&|\/) ?(?:front|rear))? ?(?:differential|transfer case|rear axle|front axle|power transfer unit|ptu)(?:(?: ?(?:and|&|\/|,))+ ?(?:transfer case|differential))? (?:cover|seal|gasket|leak|mount|bearing|motor|actuator|bushing))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "adghprt",
                r"(?<![^ ])(?:(?:differential|transfer case|power transfer unit|ptu|haldex|rear axle|axle|gear)(?: (?:fluid|oil|lube))(?: ?,? ?(?:atf|dexron|mercon)(?: (?:ii|iii|v|vi|lv|sp))?)?)(?![^ ])",
                "g",
            ),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["axle-fluid"]), (Flush, &["axle-fluid"]), (Service, &["axle-fluid"]), (Named, &["axle-fluid"])],
            },
        ),
        (
            WordRule::new(
                "dflo",
                r"(?<![^ ])(?:(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:fluid|lubricant|oil)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:(?:(?:front|rear) )?(?:axle|differential|transfer case|gear))(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4}))|dual pump(?: (?:ii|2))?(?: fluid)?(?: (?:ii|2))?)(?![^ ])",
                "g",
            ),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["axle-fluid"]), (Flush, &["axle-fluid"]), (Service, &["axle-fluid"]), (Named, &["axle-fluid"])],
            },
        ),
        (
            WordRule::new("dhpt", r"(?<![^ ])(?:(?:differential|transfer case|power transfer unit|ptu|haldex))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Flush, &["axle-fluid"]), (Service, &["axle-fluid"])] },
        ),
        (
            WordRule::new("78o", r"(?<![^ ])(?:(?:oil ,? ?)?(?:75|80|85) ?w ?-? ?(?:85|90|110|140)(?: gear)?(?: (?:oil|lube))?)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["axle-fluid"]), (Flush, &["axle-fluid"]), (Service, &["axle-fluid"]), (Named, &["axle-fluid"])],
            },
        ),
        (
            WordRule::new("a", r"(?<![^ ])(?:auto ?-? ?tra[ck]k?(?: (?:ii|2))?(?: fluid)?)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["axle-fluid"]), (Flush, &["axle-fluid"]), (Service, &["axle-fluid"]), (Named, &["axle-fluid"])],
            },
        ),
        (
            WordRule::new(
                "amt",
                r"(?<![^ ])(?:(?:auto |automatic |manual )?transmission(?: system)? (?:fluid|oil|filter)(?:(?: ?(?:and|&) ?)filter)?)(?![^ ])",
                "g",
            ),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Replace, &["transmission-fluid"]),
                    (Flush, &["transmission-fluid"]),
                    (Service, &["transmission-fluid"]),
                    (Named, &["transmission-fluid"]),
                ],
            },
        ),
        (
            WordRule::new(
                "f",
                r"(?<![^ ])(?:(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:fluid|filter)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:(?:(?:a \/|auto|automatic|manual) )?transmission|cvt|dct)(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Replace, &["transmission-fluid"]),
                    (Flush, &["transmission-fluid"]),
                    (Service, &["transmission-fluid"]),
                    (Named, &["transmission-fluid"]),
                ],
            },
        ),
        (
            WordRule::new("amt", r"(?<![^ ])(?:(?:auto |automatic |manual )?transmission)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Flush, &["transmission-fluid"]), (Service, &["transmission-fluid"])] },
        ),
        (
            WordRule::new("acdm", r"(?<![^ ])(?:(?:atf|cvt fluid|dct fluid|mtf|dexron|mercon)(?: (?:ii|iii|v|vi|lv|ulv|sp))?(?: fluid)?)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Replace, &["transmission-fluid"]),
                    (Flush, &["transmission-fluid"]),
                    (Service, &["transmission-fluid"]),
                    (Named, &["transmission-fluid"]),
                ],
            },
        ),
        (
            WordRule::new("cd", r"(?<![^ ])(?:(?:cvt|dct))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Flush, &["transmission-fluid"]), (Service, &["transmission-fluid"])] },
        ),
        (
            WordRule::new(
                "ae",
                r"(?<![^ ])(?:(?:(?:engine )?air|engine(?=(?: ?(?:,|and|&|\/))+ ?cabin))(?=(?:(?: ?(?:,|and|&|\/))+ ?(?:engine|air|cabin|pollen|fuel|oil|transmission)(?: (?:engine|air|cabin|pollen|fuel|oil|transmission))*)+ filter(?: |$))|(?<=cabin(?: air)?(?: ?(?:,|and|&|\/))+ ?)engine(?: filter|(?=(?:(?: ?(?:,|and|&|\/))+ ?(?:engine|air|cabin|pollen|fuel|oil|transmission)(?: (?:engine|air|cabin|pollen|fuel|oil|transmission))*)+ filter(?: |$))))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["air-filter"]), (Service, &["air-filter"]), (Named, &["air-filter"])] },
        ),
        (
            WordRule::new(
                "cp",
                r"(?<![^ ])(?:(?:cabin|pollen)(?: air)?(?=(?:(?: ?(?:,|and|&|\/))+ ?(?:engine|air|cabin|pollen|fuel|oil|transmission)(?: (?:engine|air|cabin|pollen|fuel|oil|transmission))*)+ filter(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["cabin-filter"]), (Service, &["cabin-filter"]), (Named, &["cabin-filter"])] },
        ),
        // 'Fuel and air filters', 'air, cabin and oil filters'
        (
            WordRule::new(
                "f",
                r"(?<![^ ])(?:fuel(?=(?:(?: ?(?:,|and|&|\/))+ ?(?:engine|air|cabin|pollen|fuel|oil|transmission)(?: (?:engine|air|cabin|pollen|fuel|oil|transmission))*)+ filter(?: |$)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["fuel-filter"]), (Service, &["fuel-filter"]), (Named, &["fuel-filter"])] },
        ),
        (
            WordRule::new("ae", r"(?<![^ ])(?:(?:engine|air) (?:air )?(?:(?:filter )?(?:and|&|\/)|,) cabin (?:air )?filter)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["air-filter", "cabin-filter"]), (Service, &["air-filter", "cabin-filter"]), (Named, &["air-filter", "cabin-filter"])],
            },
        ),
        (
            WordRule::new("c", r"(?<![^ ])(?:cabin (?:air )?(?:(?:filter )?(?:and|&|\/)|,) (?:engine )?(?:air )?filter)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["cabin-filter", "air-filter"]), (Service, &["cabin-filter", "air-filter"]), (Named, &["cabin-filter", "air-filter"])],
            },
        ),
        (
            WordRule::new(
                "acdhimp",
                r"(?<![^ ])(?:(?:dust (?:and|&) )?(?:cabin|pollen|hvac|interior|ac|micro|passenger compartment)(?: ventilation)? ?(?:air )?(?:filter|element))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["cabin-filter"]), (Service, &["cabin-filter"]), (Named, &["cabin-filter"])] },
        ),
        (
            WordRule::new("m", r"(?<![^ ])(?:micro ?filter)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["cabin-filter"]), (Service, &["cabin-filter"]), (Named, &["cabin-filter"])] },
        ),
        // 'ELEMENT, CABIN AIR' is what catalogs say.
        (
            WordRule::new(
                "ef",
                r"(?<![^ ])(?:(?:filter|element) ?, ?(?:cabin|pollen|hvac|air cabin)(?: air)?|(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:filter|element)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:(?:cabin|pollen|hvac|air cabin|passenger compartment)(?: air)?)(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["cabin-filter"]), (Service, &["cabin-filter"]), (Named, &["cabin-filter"])] },
        ),
        (
            WordRule::new(
                "f",
                r"(?<![^ ])(?:(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:filter)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:air(?! \( ?engine))(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Either, jobs: &[(Replace, &["air-filter"]), (Service, &["air-filter"]), (Named, &["air-filter"])] },
        ),
        // 'Replaced oil filter, air, cabin'
        (
            WordRule::new(
                "ef",
                r"(?<![^ ])(?:(?:filter|element) ?, ?(?:engine )?air(?= ?(?:$|[,|]|[a-z]?\d))|(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:filter|element)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:(?:engine )?air)(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["air-filter"]), (Service, &["air-filter"]), (Named, &["air-filter"])] },
        ),
        (
            WordRule::new(
                "f",
                r"(?<![^ ])(?:filter ?, ?(?:fuel|gas)(?= ?(?:$|[,|]|[a-z]?\d))|(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:filter)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:fuel|gas)(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["fuel-filter"]), (Service, &["fuel-filter"]), (Named, &["fuel-filter"])] },
        ),
        (
            WordRule::new("aei", r"(?<![^ ])(?:(?:engine |intake )?air (?:filter|cleaner|element)(?: (?:element|filter))?)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["air-filter"]), (Service, &["air-filter"]), (Named, &["air-filter"])] },
        ),
        (
            WordRule::new(
                "dfg",
                r"(?<![^ ])(?:(?:fuel|gas|diesel)(?: (?:\/ )?(?:water|line|inline))?(?: separator)? filter|(?:fuel|diesel) (?:\/ )?water separator)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["fuel-filter"]), (Service, &["fuel-filter"]), (Named, &["fuel-filter"])] },
        ),
        (
            WordRule::new("fg", r"(?<![^ ])(?:(?:fuel|gas) (?:cap|door|gauge|saver|point|reward|pressure)(?: (?:seal|gasket|sensor|pressure))*)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("fg", r"(?<![^ ])(?:(?:fuel|gas) (?:pump|injector|injection|tank|rail|system)(?: (?:pump|system|sensor|fee|package))*)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Check, &["exhaust-check"])] },
        ),
        (
            WordRule::new("fs", r"(?<![^ ])(?:(?:fram|super ?tech) ?(?:ph|xg|tg|eg|st) ?\d{4,5}[a-z]?)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["oil"]), (Service, &["oil"]), (Named, &["oil"])] },
        ),
        (
            WordRule::new("f", r"(?<![^ ])(?:fram ?ca ?\d{4,5}[a-z]?)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["air-filter"]), (Service, &["air-filter"]), (Named, &["air-filter"])] },
        ),
        (
            WordRule::new("f", r"(?<![^ ])(?:fram ?cf ?\d{4,5}[a-z]?)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["cabin-filter"]), (Service, &["cabin-filter"]), (Named, &["cabin-filter"])] },
        ),
        (
            WordRule::new("o", r"(?<![^ ])(?:oil (?:and |& |\/ ?|, ?)*filter)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["oil"]), (Flush, &["oil"]), (Service, &["oil"]), (Named, &["oil"]), (Top, &["oil-top-up"])],
            },
        ),
        (
            WordRule::new(
                "0125bcdefhmops",
                r"(?<![^ ])(?:(?:(?:engine|motor|synthetic|blend|full|conventional|premium|mobil 1|high mileage|dexos|(?:0|5|10|15|20) ?w ?(?:- ?)?\d\d) )*oil)(?![^ ])",
                "g",
            ),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["oil"]), (Flush, &["oil"]), (Service, &["oil"]), (Named, &["oil"]), (Top, &["oil-top-up"])],
            },
        ),
        (
            WordRule::new("0125", r"(?<![^ ])(?:(?:0|5|10|15|20) ?w ?(?:- ?)?\d\d)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["oil"]), (Flush, &["oil"]), (Service, &["oil"]), (Named, &["oil"]), (Top, &["oil-top-up"])],
            },
        ),
        (
            WordRule::new("ip", r"(?<![^ ])(?:(?:plug|ignition) (?:wire|coil|boot|cable|switch|lock)(?: (?:pack|set|boot))*)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("s", r"(?<![^ ])(?:spark plug (?:wire|boot|tube|well|cable)(?: (?:set|seal))*)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "ps",
                r"(?<![^ ])(?:spark plug|(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:plug)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:spark)(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["spark-plugs"]), (Service, &["spark-plugs"]), (Named, &["spark-plugs"])] },
        ),
        (WordRule::new("p", r"(?<![^ ])(?:plug)(?![^ ])", "g"), Meaning { special: Special::Plugs, jobs: &[(Replace, &["spark-plugs"])] }),
        (
            WordRule::new("t", r"(?<![^ ])(?:throttle body (?:gasket|assembly|motor|sensor|position))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new(
                "ilu",
                r"(?<![^ ])(?:(?:upper |lower )?intake (?:manifold|gasket|plenum|valve|hose|tube|boot|runner)(?: (?:gasket|set))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("ait", r"(?<![^ ])(?:(?:throttle(?: body| plate)?|induction(?: system)?|(?:air )?intake(?: system)?))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Clean, &["throttle-cleaning"]), (Service, &["throttle-cleaning"]), (Flush, &["throttle-cleaning"])] },
        ),
        (
            WordRule::new(
                "bf",
                r"(?<![^ ])(?:(?:brake|break) (?:fluid|hydraulic|hydraulic system|hydraulic fluid)|(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:fluid)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:brake)(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["brake-fluid"]), (Flush, &["brake-fluid"]), (Service, &["brake-fluid"]), (Named, &["brake-fluid"])],
            },
        ),
        (
            WordRule::new("b", r"(?<![^ ])(?:(?:brake|break) system)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Flush, &["brake-fluid"]), (Check, &["brake-check"])] },
        ),
        (
            WordRule::new("d", r"(?<![^ ])(?:dot ?[34])(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["brake-fluid"]), (Flush, &["brake-fluid"]), (Service, &["brake-fluid"]), (Named, &["brake-fluid"])],
            },
        ),
        (
            WordRule::new(
                "1abc",
                r"(?<![^ ])(?:(?:car |auto |12 ?v |12 ?volt |agm )*battery(?: (?:and|&|\/) ?(?:charging|starting)(?: system)?)?)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["battery"]), (Check, &["battery-check"]), (Named, &["battery"])] },
        ),
        (
            WordRule::new(
                "cs",
                r"(?<![^ ])(?:(?:(?:starting|starter)(?: ?(?:and|&|\/) ?))?(?:charging|starting)(?: ?(?:and|&|\/) ?charging)? system)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Check, &["battery-check"])] },
        ),
        (
            WordRule::new("c", r"(?<![^ ])(?:(?<=check (?:the )?)charging)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Check, &["battery-check"])] },
        ),
        (
            WordRule::new(
                "bcdfhlmrst",
                r"(?<![^ ])(?:(?:head light|tail light|fog light|brake light|break light|turn signal|marker light|marker|license plate light|license plate|license light|dome light|back up light|reverse light|side marker|map light|corner light|stop light|light|lamp|led)(?: ?(?:and|&|\/) ?(?:tail light|brake light|turn signal))? bulb)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["bulb"]), (Service, &["bulb"]), (Named, &["bulb"])] },
        ),
        (
            WordRule::new("b", r"(?<![^ ])(?:bulb)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["bulb"]), (Service, &["bulb"]), (Named, &["bulb"])] },
        ),
        (
            WordRule::new("hl", r"(?<![^ ])(?:(?:head light )?(?:high|low) beam (?:head light|light|lamp))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["bulb"]), (Service, &["bulb"]), (Named, &["bulb"])] },
        ),
        (
            WordRule::new("hl", r"(?<![^ ])(?:(?:head light )?(?:high|low) beam)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["bulb"])] },
        ),
        (
            WordRule::new("bfht", r"(?<![^ ])(?:(?:head light|tail light|fog light|brake light|break light|turn signal))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["bulb"])] },
        ),
        (
            WordRule::new(
                "1379h",
                r"(?<![^ ])(?:(?:h ?1|h ?4|h ?7|h ?8|h ?9|h ?11|h ?13|h ?16|9003|9004|9005|9006|9007|9012|3157|1157|7443|7440|194)(?: (?:head light|halogen|bulb|lamp|light))+)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["bulb"]), (Service, &["bulb"]), (Named, &["bulb"])] },
        ),
        (
            WordRule::new(
                "bdfprw",
                r"(?<![^ ])(?:(?:(?:front|rear|driver|passenger|wind ?shield|back) )*(?:wiper|wipe(?= blade)|wier(?= blade))(?: blade| insert)*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["wipers"]), (Named, &["wipers"]), (Service, &["wipers"])] },
        ),
        // Honda and GM write 'BLADE, WSW'. On a tire, WSW is a white wall.
        (
            WordRule::new(
                "b",
                r"(?<![^ ])(?:(?<=^|(?:[|;:).]|\d[a-z]*|replace|new|each|and|&) )(?:blade)(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:wsw)(?= ?(?:$|[|(.]|[a-z]{1,3}\d|\d{4})))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Replace, &["wipers"]), (Service, &["wipers"]), (Named, &["wipers"])] },
        ),
        (
            WordRule::new(
                "dhlt",
                r"(?<![^ ])(?:(?:door |hood |trunk |lift ?gate )*(?:hinge|latch|lock)(?:(?: ?(?:,|\/|and|&))+ ?(?:hinge|latch|lock))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Grease, &["hinges"])] },
        ),
        (
            WordRule::new("u", r"(?<![^ ])(?:(?:under ?body|under ?carriage|under chassis))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Wash, &["underbody"]), (Flush, &["underbody"])] },
        ),
        (
            WordRule::new("a", r"(?<![^ ])(?:ac (?:compressor|condenser|evaporator|system|refrigerant|clutch|line|leak)(?: (?:clutch|system))*)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["air-conditioning"]), (Charge, &["air-conditioning"]), (Service, &["air-conditioning"]), (Mend, &["air-conditioning"])],
            },
        ),
        (
            WordRule::new("a", r"(?<![^ ])(?:ac)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Charge, &["air-conditioning"]), (Service, &["air-conditioning"]), (Mend, &["air-conditioning"])] },
        ),
        (
            WordRule::new("fr", r"(?<![^ ])(?:(?:refrigerant|freon|r ?-? ?134 ?a|r ?-? ?1234 ?yf|r ?-? ?12)(?: refrigerant)?)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Charge, &["air-conditioning"]),
                    (Replace, &["air-conditioning"]),
                    (Service, &["air-conditioning"]),
                    (Top, &["air-conditioning"]),
                    (Named, &["air-conditioning"]),
                ],
            },
        ),
        (WordRule::new("fkrst", r"(?<![^ ])(?:(?:key|remote|fob|smart key|transmitter))(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (
            WordRule::new("fs", r"(?<![^ ])(?:(?:software|firmware))(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Update, &["software"]), (Replace, &["software"]), (Named, &["software"]), (Set, &["software"])] },
        ),
        (
            WordRule::new(
                "bceimnpt",
                r"(?<![^ ])(?:(?:pcm|ecm|tcm|bcm|ecu|control module|module|computer|infotainment|map|maps|navigation)(?: software)?)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Update, &["software"])] },
        ),
        (
            WordRule::new("sw", r"(?<![^ ])(?:(?:snow|winter|summer|seasonal) (?:tire|wheel)(?: ?(?:\/|and|&) ?(?:snow|winter|summer) tire)?)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Mount, &["tire-swap"]),
                    (Swap, &["tire-swap"]),
                    (Again, &["tire-swap"]),
                    (Replace, &["tire-swap"]),
                    (Named, &["tire-swap"]),
                    (Rotate, &["tire-rotation"]),
                    (Balance, &["wheel-balance"]),
                ],
            },
        ),
        // It lies in the trunk, whoever puts it there.
        (
            WordRule::new(
                "s",
                r"(?<![^ ])(?:spare (?:tire|wheel)(?: ?,? ?(?:p|lt)?[12357]\d[05] ?\/ ?\d\d ?\/? ?(?:z?r|-)? ?(?:1[3-9]|2[0-6])(?: \d\d\d?[h-z]r?)?)?)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Set, &["tire-pressure"]), (Top, &["tire-pressure"])] },
        ),
        // Most cars drive on them the whole year. Mounted ones can be new or the ones of last year.
        (
            WordRule::new("a", r"(?<![^ ])(?:all season(?: tire|(?! [a-z])))(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Swap, &["tire-swap"]),
                    (Again, &["tire-swap"]),
                    (Replace, &["new-tires"]),
                    (Named, &["new-tires"]),
                    (Rotate, &["tire-rotation"]),
                    (Balance, &["wheel-balance"]),
                ],
            },
        ),
        (
            WordRule::new("12357lp", r"(?<![^ ])(?:(?:p|lt)?[12357]\d[05] ?\/ ?\d\d ?\/? ?(?:z?r|-)? ?(?:1[3-9]|2[0-6])(?: \d\d\d?[h-z]r?)?)(?![^ ])", "g"),
            Meaning { special: Special::Sized, jobs: &[(Replace, &["new-tires"]), (Mount, &["new-tires"]), (Named, &["new-tires"])] },
        ),
        // 'Check all tires, 35 lbs'
        (
            WordRule::new("t", r"(?<![^ ])(?:tire(?=.* \d\d ?(?:pressure|lb|lbs|pound)(?: |$)))(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Check, &["tire-pressure"]),
                    (Set, &["tire-pressure"]),
                    (Replace, &["new-tires"]),
                    (Mount, &["new-tires"]),
                    (Rotate, &["tire-rotation"]),
                    (Balance, &["wheel-balance"]),
                ],
            },
        ),
        (
            WordRule::new("t", r"(?<![^ ])(?:tire)(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[
                    (Replace, &["new-tires"]),
                    (Mount, &["new-tires"]),
                    (Rotate, &["tire-rotation"]),
                    (Balance, &["wheel-balance"]),
                    (Set, &["tire-pressure"]),
                    (Top, &["tire-pressure"]),
                ],
            },
        ),
        (
            WordRule::new("24aftw", r"(?<![^ ])(?:(?:4 |four |2 |two |all )?wheel)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Rotate, &["tire-rotation"]), (Balance, &["wheel-balance"]), (Align, &["alignment"])] },
        ),
        (WordRule::new("4af", r"(?<![^ ])(?:(?:4 wd|awd|four wheel drive|all wheel drive))(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[] }),
        (
            WordRule::new(
                "bcdfrst",
                r"(?<![^ ])(?:(?:suspension|steering|strut|shock|ball joint|tie rod|cv boot|cv axle|cv joint|control arm|bushing|sway bar|stabilizer|front end|rack|drive ?shaft|chassis)(?: (?:link|end|assembly|system|component|boot|mount))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Check, &["chassis-check"]), (Align, &["alignment"])] },
        ),
        (
            WordRule::new(
                "abcdefghimostvw",
                r"(?<![^ ])(?:(?:water pump|thermostat|alternator|starter|heater core|(?:engine|motor) mount|head gasket|valve cover|(?:intake|exhaust) manifold|catalytic converter|catalyst|(?:oxygen|o2) sensor|(?:cam|crank) ?(?:shaft)? sensor|blower motor|window (?:regulator|motor)|mirror|door handle|bumper|fender|windshield|glass)(?: (?:gasket|assembly|glass|pulley))*)(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[] },
        ),
        (
            WordRule::new("efmt", r"(?<![^ ])(?:(?:exhaust|muffler|tail ?pipe|fuel line)(?: (?:system|leak|pipe|component))*)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Check, &["exhaust-check"])] },
        ),
        // 'Reg' alone is regular gas, the regular price or a window regulator.
        (
            WordRule::new(
                "acdlprv",
                r"(?<![^ ])(?:(?:vehicle |auto |car )?registration(?: tag)?|(?:vehicle|veh|auto|car|license|plate|dmv) reg|reg(?= (?:fee|renew|sticker|tag|card|tax)))(?![^ ])",
                "g",
            ),
            Meaning { special: Special::Regular, jobs: &[(Renew, &["registration"]), (Replace, &["registration"]), (Alone, &["registration"])] },
        ),
        (WordRule::new("lt", r"(?<![^ ])(?:(?:license )?tag)(?![^ ])", "g"), Meaning { special: Special::Regular, jobs: &[(Renew, &["registration"])] }),
        (
            WordRule::new("aciv", r"(?<![^ ])(?:(?:auto |car |vehicle )?insurance (?:premium|renewal|policy))(?![^ ])", "g"),
            Meaning {
                special: Special::Regular,
                jobs: &[(Replace, &["insurance"]), (Service, &["insurance"]), (Named, &["insurance"]), (Renew, &["insurance"])],
            },
        ),
        (
            WordRule::new("aciv", r"(?<![^ ])(?:(?:auto |car |vehicle )?insurance)(?![^ ])", "g"),
            Meaning { special: Special::Regular, jobs: &[(Renew, &["insurance"]), (Alone, &["insurance"])] },
        ),
    ]
});
/// They stand for a job all by themselves.
static WHOLE: LazyLock<Vec<(WordRule, Jobs, Deed)>> = LazyLock::new(|| {
    vec![
        (
            WordRule::new("n", r"(?<![^ ])(?:no (?:open |outstanding |safety |known |active )*(?:recall|campaign)(?: (?:found|due|reported))?)(?![^ ])", "g"),
            &[],
            Check,
        ),
        (WordRule::new("cr", r"(?<![^ ])(?:(?:check(?:ed)? for|recall check|check) (?:open |outstanding |safety |any )*recall)(?![^ ])", "g"), &[], Check),
        (
            WordRule::new(
                "cefmors",
                r"(?<![^ ])(?:(?:safety |open |manufacturer |factory |service |field |emission )*(?:recall|campaign)|(?:safety|service|field|emission|recall) camp|camp(?= (?:# ?|no |number )?[a-z]{0,3}\d))(?![^ ])",
                "g",
            ),
            &["recall"],
            Mend,
        ),
        (
            WordRule::new(
                "l",
                r"(?<![^ ])(?:lube ?(?:,|\/|&|and|-)? ?(?:engine )?oil ?(?:,|\/|&|and|-)* ?(?:change )?(?:(?:&|and|,|\/)? ?filter)?(?: (?:replace|service))?)(?![^ ])",
                "g",
            ),
            &["oil"],
            Replace,
        ),
        (WordRule::new("o", r"(?<![^ ])(?:oil ?(?:,|\/|&|and|-)* ?lube ?(?:,|\/|&|and|-)* ?filter(?: (?:replace|service))?)(?![^ ])", "g"), &["oil"], Replace),
        (
            WordRule::new(
                "1efloq",
                r"(?<![^ ])(?:(?:oil (?:&|and|\/) lube|lof|(?:quick|express|full service|10 minute) lube)(?: (?:replace|service))?)(?![^ ])",
                "g",
            ),
            &["oil"],
            Replace,
        ),
        (
            WordRule::new(
                "0123456789bcdfghmv",
                r"(?<![^ ])(?:(?:multi ?(?:- ?)?point|\d\d\d? ?(?:- ?)?(?:point|pt)|courtesy|complimentary|vehicle health|health|digital(?: vehicle)?|bumper to bumper|general|visual|maintenance|full vehicle)(?: (?:multi ?(?:- ?)?point|vehicle|safety|maintenance|visual|car|courtesy|\d\d\d? ?(?:- ?)?point))* (?:check|report)(?: (?:check|report|up))*)(?![^ ])",
                "g",
            ),
            &["look-over"],
            Check,
        ),
        (WordRule::new("dm", r"(?<![^ ])(?:(?:mpi|mpvi|dvi))(?![^ ])", "g"), &["look-over"], Check),
        (
            WordRule::new(
                "adehlmnprstuvwy",
                r"(?<![^ ])(?:(?:state|nys?|pa|va|tx|ma|nh|me|nc|la|mo|ut|hi|de|ri|vt|wv|annual|yearly|emission|smog|safety|vehicle safety|dot)(?: ?(?:(?:and|&|\/|,) ?)?(?:state|safety|emission|smog|vehicle))* (?:check|certificate|cert)(?: sticker)?)(?![^ ])",
                "g",
            ),
            &["inspection"],
            Check,
        ),
        (WordRule::new("cs", r"(?<![^ ])(?:(?:check|state) sticker)(?![^ ])", "g"), &["inspection"], Check),
        (WordRule::new("acw", r"(?<![^ ])(?:(?:check (?:wheel |the |for )*align|(?:wheel )?align check))(?![^ ])", "g"), &[], Check),
        (
            WordRule::new("cdhrs", r"(?<![^ ])(?:(?:computer |high speed |dynamic )*(?:spin|road force|dynamic|computer) balance)(?![^ ])", "g"),
            &["wheel-balance"],
            Balance,
        ),
        (WordRule::new("s", r"(?<![^ ])(?:(?<!all )season(?:al)? (?:tire |wheel )?(?:swap|change ?over|replace))(?![^ ])", "g"), &["tire-swap"], Swap),
        (
            WordRule::new(
                "stw",
                r"(?<![^ ])(?:(?:(?:tire|wheel) )?swap(?: (?:the|all|both|4|four|tire|wheel|from))* (?:front (?:to|and|with|for|\/|&|-) rear|rear (?:to|and|with|for|\/|&|-) front|side to side))(?![^ ])",
                "g",
            ),
            &["tire-rotation"],
            Rotate,
        ),
        // Whoever bought new ones has a line for them, and 'swapped tires for new ones' says so.
        (
            WordRule::new("tw", r"(?<![^ ])(?:(?:tire|wheel) (?:swap|(?:change|replace) ?over|changeover)(?= |$)(?!.* (?:replace|bought)))(?![^ ])", "g"),
            &["tire-swap"],
            Swap,
        ),
        (
            WordRule::new(
                "s",
                r"(?<![^ ])(?:swap (?:(?:the|all|both|my|4|four|set of) )*(?:tire|wheel)(?! (?:pressure|sensor|valve|stem|mount|balance|rotate|bearing|hub|stud|lock|nut|lug|seal|speed|cylinder))(?= |$)(?!.* (?:replace|bought)))(?![^ ])",
                "g",
            ),
            &["tire-swap"],
            Swap,
        ),
        (WordRule::new("s", r"(?<![^ ])(?:set of (?:4 |four |2 |two )?(?:replace )?tire)(?![^ ])", "g"), &["new-tires"], Replace),
        // Behind a comma, the word 'set' has already been taken away.
        (
            WordRule::new("astw", r"(?<![^ ])(?:(?:(?:snow|winter|summer|all season) )?tire(?: *[(,.:;-])*(?: ?set| {4,}) of (?:4|four|2|two))(?![^ ])", "g"),
            &["new-tires"],
            Replace,
        ),
        (
            WordRule::new(
                "ais",
                r"(?<![^ ])(?:(?:set|adjust|inflate)(?: (?:all|the|cold|both|air|correct))* pressure(?! (?:plate|regulator|relief|switch|sensor|cap|valve|line|washer)))(?![^ ])",
                "g",
            ),
            &["tire-pressure"],
            Set,
        ),
        // Nobody tops up so much.
        (
            WordRule::new(
                "f",
                r"(?<![^ ])(?:fill (?:(?:up|with|engine|crankcase|it|the|to|new|replace) )*(?:[3-9]|1\d)(?:\.\d+)? ?(?:quart|qt|liter|l) (?:of )?(?:(?:engine|motor|synthetic|blend|full|conventional|premium|mobil 1|high mileage|dexos|(?:0|5|10|15|20) ?w ?(?:- ?)?\d\d) )*(?:oil|(?:0|5|10|15|20) ?w ?(?:- ?)?\d\d))(?![^ ])",
                "g",
            ),
            &["oil"],
            Replace,
        ),
        // 'Set to 35/33 psi'
        (
            WordRule::new(
                "afis",
                r"(?<![^ ])(?:(?:set|adjust|inflate|fill)(?: (?:all|both|each|four|4|front|rear|cold|to|at))* \d\d(?: ?\/ ?\d\d)? ?pressure)(?![^ ])",
                "g",
            ),
            &["tire-pressure"],
            Set,
        ),
        (WordRule::new("ms", r"(?<![^ ])(?:(?:smog|mot)(?: (?:check|test|certificate|cert))?)(?![^ ])", "g"), &["inspection"], Check),
        // Lead for the rims, whoever puts it there.
        (WordRule::new("w", r"(?<![^ ])(?:weight(?: (?:kit|set))?(?: ?[,-])? wheel balance)(?![^ ])", "g"), &[], Check),
        (WordRule::new("e", r"(?<![^ ])(?:(?:evac|evacuate)(?: ?(?:,|&|and|\/) ?(?:charge|fill|flush|recover))+)(?![^ ])", "g"), &["air-conditioning"], Charge),
        // This lets the air out, and the coolant stays.
        (
            WordRule::new(
                "bcr",
                r"(?<![^ ])(?:(?:bleed (?:(?:the|air|from|out|of) )*(?:cooling system|coolant|radiator)|(?:cooling system|coolant|radiator) bleed))(?![^ ])",
                "g",
            ),
            &[],
            Check,
        ),
        (
            WordRule::new(
                "acs",
                r"(?<![^ ])(?:(?:set|adjust|correct|corrected) (?:(?:the|front|rear|left|right|both|all|wheel) )*(?:toe|camber|caster)(?: ?(?:,|and|&|\/) ?(?:toe|camber|caster))*)(?![^ ])",
                "g",
            ),
            &["alignment"],
            Align,
        ),
        // Only wheels make an alignment.
        // What hangs on a car and can be crooked, but has no wheels.
        (
            WordRule::new(
                "bcdefghlmprstw",
                r"(?<![^ ])(?:(?:(?:head light|fog light|tail light|light|lamp|beam|door|hood|fender|bumper|trunk|deck ?lid|lid|(?:tail ?|lift ?)?gate|hatch|panel|trim|grille|camera|radar|sensor|belt|pulley|timing(?: mark)?|gear|mirror|window|glass|seat|sunroof|cover|latch|striker|hitch|exhaust|pipe)s?(?: assembly)?)(?: (?:and|&|\/) (?:(?:head light|fog light|tail light|light|lamp|beam|door|hood|fender|bumper|trunk|deck ?lid|lid|(?:tail ?|lift ?)?gate|hatch|panel|trim|grille|camera|radar|sensor|belt|pulley|timing(?: mark)?|gear|mirror|window|glass|seat|sunroof|cover|latch|striker|hitch|exhaust|pipe)s?(?: assembly)?))* (?:(?:was|were|is|are|re|now|not|gap) )*align)(?![^ ])",
                "g",
            ),
            &[],
            Check,
        ),
        (
            WordRule::new(
                "a",
                r"(?<![^ ])(?:align (?:(?:the|left|right|front|rear|both|all|driver|passenger|upper|lower) )*(?:(?:head light|fog light|tail light|light|lamp|beam|door|hood|fender|bumper|trunk|deck ?lid|lid|(?:tail ?|lift ?)?gate|hatch|panel|trim|grille|camera|radar|sensor|belt|pulley|timing(?: mark)?|gear|mirror|window|glass|seat|sunroof|cover|latch|striker|hitch|exhaust|pipe)s?(?: assembly)?))(?![^ ])",
                "g",
            ),
            &[],
            Check,
        ),
    ]
});
static DEEDS: LazyLock<Vec<(WordRule, Deed)>> = LazyLock::new(|| {
    vec![
        (WordRule::new("cdlp", r"(?<![^ ])(?:(?:check|diagnose|pressure check|load check))(?![^ ])", "g"), Check),
        (WordRule::new("at", r"(?<![^ ])(?:(?:topoff|add))(?![^ ])", "g"), Top),
        (WordRule::new("bdef", r"(?<![^ ])(?:(?:drain ?(?:and|&|\/)? ?fill|flush ?(?:and|&|\/)? ?fill|flush|drain|exchange|bleed|dnf))(?![^ ])", "g"), Flush),
        (WordRule::new("r", r"(?<![^ ])(?:(?:remove (?:and|&) )?replace)(?![^ ])", "g"), Replace),
        (WordRule::new("u", r"(?<![^ ])(?:up to(?= \d))(?![^ ])", "g"), Replace),
        (WordRule::new("rs", r"(?<![^ ])(?:(?:reused?|same(?= (?:coolant|fluid|oil)(?! (?:type|brand|kind|spec|weight|as)(?: |$)))))(?![^ ])", "g"), Keep),
        (
            WordRule::new(
                "bpr",
                r"(?<![^ ])(?:(?:rni|reinst|reattach(?:ed)?|refit(?:ted)?|put(?= (?:[^ ,;.]+ ){0,5}back(?: |$))|back (?:on|in|together)))(?![^ ])",
                "g",
            ),
            Again,
        ),
        // What leaves a part as old as it was.
        (
            WordRule::new(
                "abcdfgijklmnopqrstuvw",
                r"(?<![^ ])(?:remove|removal|(?:dis|re)connect(?:ed|ing)?|unplug(?:ged)?|unhooked|unbolted|unclipped|reseated|repositioned|relocated?|moved|lifted|raised|pull(?:ed)?|secured|(?:re)?tighten(?:ed)?|torqued|loosen(?:ed)?|released|(?:re)?routed|(?:re)?gapped|saved(?! \d)|returned|discarded|tossed|recycled?|disposed|stored|jumped|jump ?start(?:ed)?|boosted|isolated|insulated|accessed|ordered(?! (?:by|on|from|date|qty|\d))|quoted|located|sanded|scuffed|shimmed|polished|buffed|centered|straightened|wiped|dried|oiled|sprayed|transferred|vacuumed|tapped|collected|captured|salvaged|inventoried|photographed|documented|(?:took|taken?)(?= (?:[^ ,;.]+ ){0,4}(?:off|out|apart|down)(?: |$))|blown? (?:out|off)|blew|kept|found|noticed|threw|thrown)(?![^ ])",
                "g",
            ),
            Handle,
        ),
        (WordRule::new("s", r"(?<![^ ])(?:service)(?![^ ])", "g"), Service),
        (WordRule::new("c", r"(?<![^ ])(?:clean)(?![^ ])", "g"), Clean),
        (WordRule::new("prw", r"(?<![^ ])(?:(?:repair|patch|rebuild|resurface|weld))(?![^ ])", "g"), Mend),
        (WordRule::new("afips", r"(?<![^ ])(?:(?:set|adjust|inflate|fill|fill up|pump up|air up))(?![^ ])", "g"), Set),
        (WordRule::new("cr", r"(?<![^ ])(?:(?:reset|relearn|calibrate))(?![^ ])", "g"), Reset),
        (WordRule::new("r", r"(?<![^ ])(?:rotate)(?![^ ])", "g"), Rotate),
        (WordRule::new("b", r"(?<![^ ])(?:balance)(?![^ ])", "g"), Balance),
        (WordRule::new("a", r"(?<![^ ])(?:align)(?![^ ])", "g"), Align),
        (WordRule::new("m", r"(?<![^ ])(?:mount)(?![^ ])", "g"), Mount),
        (WordRule::new("cops", r"(?<![^ ])(?:(?:swap|changeover|put on|put|on(?= (?:[^a-z\d ]|and )|$)))(?![^ ])", "g"), Swap),
        (WordRule::new("gl", r"(?<![^ ])(?:(?:grease|lube))(?![^ ])", "g"), Grease),
        (WordRule::new("rw", r"(?<![^ ])(?:(?:wash|rinse))(?![^ ])", "g"), Wash),
        (WordRule::new("c", r"(?<![^ ])(?:charged?(?! (?:to|for|by|at|per)(?: |$)))(?![^ ])", "g"), Charge),
        (WordRule::new("pru", r"(?<![^ ])(?:(?:update|program|reflash))(?![^ ])", "g"), Update),
        (WordRule::new("r", r"(?<![^ ])(?:renew)(?![^ ])", "g"), Renew),
    ]
});
/// They only carry the name of another part: the housing of a filter is no filter.
static CARRIES_RULE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^ (?:adapter|arm|bag|bead|blanket|bolt|bottle|box|bracket|cable|camera|cap|carrier|case|chain|charger|clamp|cleaner|clip|connector|cooler|cover|crossover|dipstick|disconnect|door|dressing|duct|elbow|fitting|flange|frame|fuse|gasket|gauge|guard|guide|handle|hardware|harness|heater|hoist|hold down|holder|hose|housing|indicator|inflator|inlet|insulator|iron|isolator|jack|jumper|latch|lid|light|line|lock|maintainer|module|monitor|motor|nozzle|nut|o ?ring|outlet|pan|panel|pigtail|pipe|pocket|post|pulley|pump|rack|relay|relocation|reservoir|retainer|rod|saver|screw|seal|sensor|shield|shroud|sleeve|socket|solenoid|spring|stem|strap|stud|support|switch|tank|tender|tensioner|terminal|thread|tool|tray|tube|valve|warmer|well|winch|wire|wiring|wrench|(?:wear|level|temp|temperature|pressure) (?:sensor|indicator|switch|gauge))(?:e?s)?(?![^ ])",
        "",
    )
});
/// 'SENSOR, BRAKE PAD' is how catalogs say it.
static CARRIED_RULE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?:^|[|;] )(?:[a-z]*\d[a-z\d]* )*(?:adapter|arm|bag|bead|blanket|bolt|bottle|box|bracket|cable|camera|cap|carrier|case|chain|charger|clamp|cleaner|clip|connector|cooler|cover|crossover|dipstick|disconnect|door|dressing|duct|elbow|fitting|flange|frame|fuse|gasket|gauge|guard|guide|handle|hardware|harness|heater|hoist|hold down|holder|hose|housing|indicator|inflator|inlet|insulator|iron|isolator|jack|jumper|latch|lid|light|line|lock|maintainer|module|monitor|motor|nozzle|nut|o ?ring|outlet|pan|panel|pigtail|pipe|pocket|post|pulley|pump|rack|relay|relocation|reservoir|retainer|rod|saver|screw|seal|sensor|shield|shroud|sleeve|socket|solenoid|spring|stem|strap|stud|support|switch|tank|tender|tensioner|terminal|thread|tool|tray|tube|valve|warmer|well|winch|wire|wiring|wrench|(?:wear|level|temp|temperature|pressure) (?:sensor|indicator|switch|gauge))(?:e?s)? (?:[,-]|for(?: the)?) $",
        "",
    )
});
/// In a catalog the first word is the thing, and the rest only tells which one: 'HOSE ASM,FRT BRK', 'CABLE,BAT NEG'.
static HEAD_RULE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(^|[|;:-] )((?:(?:[a-z]*\d[a-z\d]*|replace|remove|and|&|clean|check|service|the|left|right|front|rear|upper|lower|inner|outer|driver|passenger|[.]) )*)((?:adapter|arm|bag|bead|blanket|bolt|bottle|box|bracket|cable|camera|cap|carrier|case|chain|charger|clamp|cleaner|clip|connector|cooler|cover|crossover|dipstick|disconnect|door|dressing|duct|elbow|fitting|flange|frame|fuse|gasket|gauge|guard|guide|handle|hardware|harness|heater|hoist|hold down|holder|hose|housing|indicator|inflator|inlet|insulator|iron|isolator|jack|jumper|latch|lid|light|line|lock|maintainer|module|monitor|motor|nozzle|nut|o ?ring|outlet|pan|panel|pigtail|pipe|pocket|post|pulley|pump|rack|relay|relocation|reservoir|retainer|rod|saver|screw|seal|sensor|shield|shroud|sleeve|socket|solenoid|spring|stem|strap|stud|support|switch|tank|tender|tensioner|terminal|thread|tool|tray|tube|valve|warmer|well|winch|wire|wiring|wrench|(?:wear|level|temp|temperature|pressure) (?:sensor|indicator|switch|gauge)|rotor|disc|drum|caliper|cylinder|pedal|booster|piston|hub|plate|lever|actuator|adjuster|pin|shim|link|linkage|sprocket|idler)(?: (?:adapter|arm|bag|bead|blanket|bolt|bottle|box|bracket|cable|camera|cap|carrier|case|chain|charger|clamp|cleaner|clip|connector|cooler|cover|crossover|dipstick|disconnect|door|dressing|duct|elbow|fitting|flange|frame|fuse|gasket|gauge|guard|guide|handle|hardware|harness|heater|hoist|hold down|holder|hose|housing|indicator|inflator|inlet|insulator|iron|isolator|jack|jumper|latch|lid|light|line|lock|maintainer|module|monitor|motor|nozzle|nut|o ?ring|outlet|pan|panel|pigtail|pipe|pocket|post|pulley|pump|rack|relay|relocation|reservoir|retainer|rod|saver|screw|seal|sensor|shield|shroud|sleeve|socket|solenoid|spring|stem|strap|stud|support|switch|tank|tender|tensioner|terminal|thread|tool|tray|tube|valve|warmer|well|winch|wire|wiring|wrench|(?:wear|level|temp|temperature|pressure) (?:sensor|indicator|switch|gauge)|rotor|disc|drum|caliper|cylinder|pedal|booster|piston|hub|plate|lever|actuator|adjuster|pin|shim|link|linkage|sprocket|idler))?)((?: (?:kit|set|sub|asm|assembly))*(?:(?: {1,6}(?:[.] )?[,-]|(?<= (?:kit|set|asm|assembly))) |-(?!(?:over|out|up|off|on|in|down|back|duty|free|less|to)(?![a-z]))))([^|;,]+)",
        "g",
    )
});
/// Nobody has pads for one of these, so there they are two things: 'rotor, brake pad'.
static IS_BESIDE: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:rotor|disc|drum|caliper|cylinder|pedal|booster|piston|hub)$", ""));
static LEAKS: LazyLock<Re> = LazyLock::new(|| Re::new(r"^ (?:leak|loss|smell|stain|residue|contamination)(?![^ ])", ""));
/// Words beside a deed that name nothing: 'and put in a new one of the same kind'.
static NEUTRAL: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r"^(?:one|ones|a|an|the|it|them|both|all|same|new|set|pair|in|on|with|of|oem|unit|part|its|their|place|kind|type|old|then|back)$", "")
});
static SKIPPED: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^(?:replace|left|right|front|rear|upper|lower|inner|outer|driver|passenger|two|three|four|five|six|eight|customers?)$", ""));
/// Parts that no job is about. What was done to them wasn't done to the thing before: 'tires worn, replaced clockspring'.
static ELSE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:adapter|arm|bag|bead|blanket|bolt|bottle|box|bracket|cable|camera|cap|carrier|case|chain|charger|clamp|cleaner|clip|connector|cooler|cover|crossover|dipstick|disconnect|door|dressing|duct|elbow|fitting|flange|frame|fuse|gasket|gauge|guard|guide|handle|hardware|harness|heater|hoist|hold down|holder|hose|housing|indicator|inflator|inlet|insulator|iron|isolator|jack|jumper|latch|lid|light|line|lock|maintainer|module|monitor|motor|nozzle|nut|o ?ring|outlet|pan|panel|pigtail|pipe|pocket|post|pulley|pump|rack|relay|relocation|reservoir|retainer|rod|saver|screw|seal|sensor|shield|shroud|sleeve|socket|solenoid|spring|stem|strap|stud|support|switch|tank|tender|tensioner|terminal|thread|tool|tray|tube|valve|warmer|well|winch|wire|wiring|wrench|(?:wear|level|temp|temperature|pressure) (?:sensor|indicator|switch|gauge)|clock ?spring|hitch|window|carpet|headliner|seat|console|dash(?:board)?|visor|actuator|hood|trunk|(?:tail|lift)gate|splash|skid|grill?e|emblem|antenna|radio|stereo|speaker|amplifier|subwoofer|alarm|horn|clock|cluster|(?:speed|od)ometer|ignition|coil|distributor|ballast|lens|(?:air)?bag|buckle|retractor|canister|injector|carburetor|pedal|manifold|resonator|converter|hanger|supercharger|turbo(?:charger)?|intercooler|fan|condenser|compressor|evaporator|accumulator|drier|blower|resistor|idler|balancer|engine|motor|mount|clutch|flywheel|shifter|linkage|u-?joint|joint|bearing|hub|axle|shaft|boot|link|gear|(?:sub)?frame|crossmember|booster|rim|flap|mat|weather-?strip|trim|mou?lding|(?:sun|moon)roof|glass|fastener|rivet|hook|snorkel|liner|bar|inverter|outlet|port|lighter|armrest|knob|tumbler|decal|plate|piston|crankshaft|camshaft|lifter|pushrod|rocker|sender|egr|pcv|radiator|alternator|starter|thermostat|muffler|mirror|bumper|fender|windshield|caliper|strut|shock|bushing|arm|regulator|solenoid|ecu|ecm|pcm|bcm|tcm|computer|ball|tie|rotor|drum|handle|striker|cowl|vent|filler|yoke|differential|gearbox|gauge)(?:e?s)?$",
        "",
    )
});
/// Behind these words nothing is said about what it was done to.
static ASIDE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r"^(?:in|on|at|with|w|for|by|under|per|to|from|due|because|as|after|before|during|while|when|since|until|using|via|where|if|so|that|which)$", "")
});
/// Who makes batteries, wipers, filters, tires, pads and belts. Their products have all kinds of names.
pub static IS_BRAND: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:interstate|die ?hard|duralast|ever ?start|optima|exide|ac ?delco|delco|motorcraft|mopar|napa|bosch|denso|ngk|champion|autolite|rain-?x|anco|trico|valeo|sylvania|philips|michelins?|goodyears?|bridgestones?|firestones?|continentals?|pirellis?|coopers?|hankooks?|yokohamas?|falkens?|toyos?|kumhos?|nexens?|general|bf ?goodrich|uniroyals?|nittos?|nokians?|sumitomos?|dunlops?|kellys?|mastercraft|bfg|wagner|raybestos|akebonos?|ebc|hawk|power ?stop|brembos?|centric|bendix|carquest|wix|fram|purolator|mann|hastings|mobil|castrol|valvoline|pennzoil|quaker|havoline|gates|dayco|aisin)$",
        "",
    )
});
/// What can stand behind a deed that is about the thing in front of it: 'Battery good, replaced last year', 'battery ok, installed Interstate'.
static BEHIND: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:under|per|for|at|by|as|to|from|after|before|during|until|while|because|since|today|now|also|again|immediately|asap|completely?|successfully|properly|correctly|professionally|together|already|only|without|w|via|using|if|when|where|due|this|that|these|those|and|or|but|no|not|yes|xx|noc|test|tested|tstdrv|good|customers?|cust|owner|shop|tech|technician|we|i|he|she|they|warranty|sides?|driver|passenger|front|rear|left|right|upper|lower|inner|outer|axles?|wheels?|corners?|two|three|four|five|six|eight|pcs|pieces?|qty|total|labor|parts?|hardware|clips|kits?|assembly|assemblies|blades?|refills?|synthetic|conventional|blend|premium|ceramic|organic|metallic|heavy|duty|quality|grade|factory|genuine|aftermarket|original|replacement|spare|reman|remanufactured|refurbished|rebuilt|matching|fresh|better|correct|different|another|bigger|larger|smaller|high|low|mileage|output|year|month|free|size|gold|platinum|iridium|black|white|winter|summer|season|all-season|snow|half|quarter|gallons?|gal|quarts?|qts?|pints?|ounces?|liters?|some|more|little|bit|few|couple|several|enough|last|full|fully|entire|whole|complete|thoroughly|twice|same|own|pair|set|type|version|brand|model|interstate|die ?hard|duralast|ever ?start|optima|exide|ac ?delco|delco|motorcraft|mopar|napa|bosch|denso|ngk|champion|autolite|rain-?x|anco|trico|valeo|sylvania|philips|michelins?|goodyears?|bridgestones?|firestones?|continentals?|pirellis?|coopers?|hankooks?|yokohamas?|falkens?|toyos?|kumhos?|nexens?|general|bf ?goodrich|uniroyals?|nittos?|nokians?|sumitomos?|dunlops?|kellys?|mastercraft|bfg|wagner|raybestos|akebonos?|ebc|hawk|power ?stop|brembos?|centric|bendix|carquest|wix|fram|purolator|mann|hastings|mobil|castrol|valvoline|pennzoil|quaker|havoline|gates|dayco|aisin|honda|acura|gm|chevrolet|chevy|gmc|pontiac|buick|cadillac|toyota|lexus|ford|nissan|mazda|subaru|hyundai|kia|vw|volkswagen|audi|bmw|mercedes|volvo|jeep|dodge|chrysler|ram)$",
        "",
    )
});
/// 'Rebuild' and 'add' only look like it.
static PAST: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r"^(?!(?:add|weld|build|rebuild)$).*(?:[ecf][do0]|[b-df-hj-np-tv-z]['’]?d|['’]d)$|^(?:set|reset|put|bled|rebuilt|built|done|swapt)$", "i")
});
/// What has one of these with it is a job for the pads of one side, or of both.
static PADS_RULE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![^ ])(?:(?:(?:disc|ceramic|organic|metallic|semi ?(?:- ?)?metallic) )*(?:brake|break)? ?(?:(?:disc|ceramic|organic) )?(?:pad|shoe|lining)|(?:brake|break)(?: job)?)(?![^ ])",
        "g",
    )
});
static DISCS_RULE: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![^ ])(?:(?:brake |break |disc )?(?:rotor|drum|disc(?! pad)|caliper))(?![^ ])", "g"));
/// In 'pads front, rear good', only the front ones are meant.
static SIDE_RULE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![^ ])(?:(?:left |right |driver |passenger )?(?:front ?(?:(?:and|&|\/)|,(?! ?(?:front|rear) (?:dirty|dark|discolored|contaminated|burnt|worn|bad|weak|low|dead|leak|crack(?:s|ed|ing)?|squeal|squeak|noise|noisy|grind|grinding|shake|vibrate|vibration|pulsate|soft|fail|failed|streak|thin|old|rust|rusty|torn|broken|seized|stuck|\d{0,2}mm|\d+ \/ 32|need|needs|due|ok|okay|good|pass|passed|fine|normal|thickness|condition)(?: |$))) ?rear|rear ?(?:(?:and|&|\/)|,(?! ?(?:front|rear) (?:dirty|dark|discolored|contaminated|burnt|worn|bad|weak|low|dead|leak|crack(?:s|ed|ing)?|squeal|squeak|noise|noisy|grind|grinding|shake|vibrate|vibration|pulsate|soft|fail|failed|streak|thin|old|rust|rusty|torn|broken|seized|stuck|\d{0,2}mm|\d+ \/ 32|need|needs|due|ok|okay|good|pass|passed|fine|normal|thickness|condition)(?: |$))) ?front|front(?! end)|rear|all 4 wheel|all four wheel|all 4|all four|all around|both axle|4 wheel|four wheel|all wheel))(?![^ ])",
        "g",
    )
});
static BOTH_RULE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![^ ])(?:(?<!(?:oil|fluid|lube) (?:in|of|for|to|from) (?:(?:the|both|all) )*)(?:front ?(?:and|&|\/|,) ?rear|rear ?(?:and|&|\/|,) ?front))(?![^ ])",
        "g",
    )
});
static STOP_RULE: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![^ ])(?:[,;.|/:()&-]|and)(?![^ ])", "g"));
/// What a house needs. Only on the short lines of a store does it sound like a car.
static HOUSE_RULE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![^ ])(?:(?:olive|canola|vegetable|coconut|cooking|baby|fish|corn|sunflower|peanut|sesame|avocado|castor|teak|lamp|linseed|massage|chain|bar (?:and|&) chain|(?:2|two) ?-? ?cycle|sewing machine|essential) oil|(?:aaa?|9 ?v(?:olt)?|watch|hearing aid|laptop|phone|camera|tool|mower|alkaline|lithium aa|18 ?v|20 ?v)(?: size)? battery|battery ?,? (?:aaa?|9 ?v(?:olt)?|alkaline)|(?<![^ ])[cd] ?(?:cell)? battery|battery ?,? [cd](?= (?:cell|\d+ ?(?:pk|pack|ct)))|(?:coffee|furnace|water|vacuum|pool|aquarium|humidifier|refrigerator) filter|(?:air |furnace |hvac |ac |pleated )*filter(?=.* \d\dx\d\dx\d)|(?<=(?:^| )\d\dx\d\dx\d.* )(?:air |furnace |hvac |ac |pleated )*filter|(?:light |led )*bulb(?=.* (?:a19|a21|br30|br40|par38|e26|candelabra|soft white))|(?:leather|mens|womens|dress) belt)(?![^ ])",
        "g",
    )
});
static IS_FINE: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![^ ])(?:ok|okay|good|pass|passed|fine|normal)(?![^ ])", ""));
static HAS_PADS: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![^ ])(?:brake|break|pad|shoe)(?![^ ])", ""));
/// How a thing is, so nobody has said that it is new.
static HAS_STATE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![^ ])(?:dirty|dark|discolored|contaminated|burnt|worn|bad|weak|low|dead|leak|crack(?:s|ed|ing)?|squeal|squeak|noise|noisy|grind|grinding|shake|vibrate|vibration|pulsate|soft|fail|failed|streak|thin|old|rust|rusty|torn|broken|seized|stuck|\d{0,2}mm|\d+ \/ 32|need|needs|due|ok|okay|good|pass|passed|fine|normal|thickness|condition)(?![^ ])",
        "",
    )
});
static HAS_TROUBLE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![^ ])(?:dirty|dark|discolored|contaminated|burnt|worn|bad|weak|low|dead|leak|crack(?:s|ed|ing)?|squeal|squeak|noise|noisy|grind|grinding|shake|vibrate|vibration|pulsate|soft|fail|failed|streak|thin|old|rust|rusty|torn|broken|seized|stuck|\d{0,2}mm|\d+ \/ 32)(?![^ ])",
        "",
    )
});
static IS_WANTED: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![^ ])(?:replace (?:soon|now|today|asap|it|them|before|by|at|next|when))(?![^ ])", ""));
static IS_LOW: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![^ ])(?:low)(?![^ ])", ""));
static IS_OIL: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![^ ])(?:(?:.* )?(?:oil|(?:0|5|10|15|20) ?w ?(?:- ?)?\d\d)(?: .*)?)(?![^ ])", ""));
static IS_BY_THE_QUART: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![^ ])\d+(?:\.\d+)? ?(?:quart|gallon|liter|qt|gal|oz|l|q)(?![^ ])", ""));
/// What stands before a deed if a letter of 'oil' is missing.
static UNREAD: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![^ ])(?:[io]l|oi|filter) $", ""));
/// What a thing of its own says behind its name: 'alignment recommended'.
static TOLD: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^ (?:(?:is|are|was|were) )?(?:recommended|suggested|declined|needed|dark|black|discolored|contaminated)(?: |$)", ""));
static IS_HONDAS: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![^ ])(?:minder|honda|acura|code)(?![^ ])", ""));
/// With new tires, many shops sell all rotations to come: 'mount, balance, lifetime rotation'.
static PROMISED: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"(?<![^ ])(?:lifetime|unlimited|free)(?: (?:free|tire|wheel|balance|and|&|,|\/|repair|flat))* rotate(?![^ ])", ""));
/// 'Installed four new winter tires': they were bought, and not only put on for the season.
static NEW_FOR_SEASON: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\b(?:new|bought|purchased?)\b(?:[ -]+(?!(?:and|with|for|on|to|off)\b)[\w'’/.]+){0,6}?[ -]+(?:snow|winter|summer)[ -]+(?:[\w/]+[ -]+){0,2}?(?:tires?|wheels?)\b|\b(?:snow|winter|summer) tires?\W+(?:brand )?new\b(?=\W*(?:$|[,.;(\d]))",
        "i",
    )
});
/// Where the word only counts, and nobody has set anything. But 'tires set to 35' and 'plugs set .044'
// 'Front brake pad set', 'wiper blades (set)'
// 'Set of pads', 'set ceramic pads'
// '2 sets'
// 'Drive belts, set', 'sold by the set'
// 'Wiper refill'
static SETS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<=(?<![^ ])(?:wiper|blade) )fill(?= |$)|(?<=, |(?:^| )(?:by the|per|one|full|complete) )set(?= of | \||$)|(?<=(?:^|[ |])\d{1,2} (?:\| )?)sets?(?= )|(?<= \d )sets?$|(?<![^ ])sets?(?= (?:of(?! (?:4|four)\b)|(?:(?:front|rear|brake|disc|ceramic) )*(?:pad|shoe)) )|(?<=(?<![^ ])(?:pad|shoe|plug|belt|blade|wiper|filter|rotor|drum|strut|shock|hose|seal|gasket|bulb|chain|cable|wire|mat|spring|bushing|bearing|(?:front|rear) brake) (?:[(-] )?)sets?(?= |$)(?! (?:to|at|on|off|up|in|back|aside|by|per|correct|proper|\. ?\d|0\.\d))|(?<=(?<![^ ])(?:tire|wheel|rim) (?:[(-] )?)sets?(?= |$)(?! (?:to|at|on|off|up|in|back|aside|by|per|correct|proper|(?:and |& )?(?:tire |air )?(?:pressure|tpms)|\d\d ?(?:pressure|lb|lbs|pound|\/)))",
        "g",
    )
});
/// What is wrong with a thing: 'battery not charging', 'wipers chatter', 'losing coolant'.
static COMPLAINT: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![^ ])(?:(?:customers?|cust|owner|he|she|they) (?:did|does|do|will)|not|no|never|won|doesn|didn|don|can|cannot|isn|wouldn|couldn|keeps?|kept|only|found|shows?|sounds?|feels?|makes?|making|gets?|getting|got|goes|going|gone|came|comes|fell|falls?|stays?|sometimes|constant(?:ly)?|intermittent(?:ly)?|occasional(?:ly)?|overnight|when|while|erratic|light|lamp|gauge|warning|fault|problem|issue|trouble|concern|complain(?:t|s)?|reads?|reading|drain|discharg[a-z]*|draw|los(?:es?|ing|s|t)|corrod[a-z]*|corrosion|overcharg[a-z]*|chatter[a-z]*|skip[a-z]*|mixed|mixing|boil[a-z]*|burn[a-z]*|consum[a-z]*|smell[a-z]*|smok[a-z]*|foul(?:ed|ing)?|strip(?:s|ped|ping)?|foam[a-z]*|slip[a-z]*|jump[a-z]*|fray[a-z]*|cup(?:s|ped|ping)?|scallop[a-z]*|rub(?:s|bed|bing)?|hum(?:s|ming)?|hit|soak[a-z]*|wet|clog[a-z]*|cycl(?:es?|ing)|flicker[a-z]*|haz[ey]|yellow[a-z]*|pull[a-z]*|drag[a-z]*|uneven(?:ly)?|taper[a-z]*|stick[a-z]*|jerk[a-z]*|wander[a-z]*|drift[a-z]*|loud|hot|warm|cold|spong[a-z]*|full(?= of)|cover(?:ed|ing)|bent|loose|missing|swollen|bulg[a-z]*|leaving|causing|caused|scor(?:ed|ing)|glaz[a-z]*|overheat[a-z]*|frozen|mushy|locked|locking|binding|hesitat[a-z]*|misfir[a-z]*|surg(?:es?|ing)|stall[a-z]*)(?![^ ])",
        "",
    )
});
/// What stands around a thing that was simply done: 'did the oil, rotated the tires'.
static SIMPLY: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:did|done|performed|completed|finished|gave|put|too|plus|usual|regular|routine|normal)$", ""));
/// Nor do these say anything against it: 'finally the wipers while I was at it', 'coolant, super long life'.
static HARMLESS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:finally|while|was|were|went|had|took|care|time|day|myself|switched|incl|included|including|super|long|life|extended|universal|green|orange|red|blue|pink|miles?|kms?|kilometers?|odometer|dates?|codes?)$",
        "",
    )
});
/// Words that can stand beside the work and leave it as it is.
static BESIDES: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:[\s,.;&|/()-]|\b(?:and|with|of|the|all|both|each|set|pair|perform(?:ed)?|new|front|rear|left|right|engine|motor|oil|filter|wheel|tire|full|conventional|synthetic|blend|premium|standard|regular|complete|quart|[1-9]|[05]w|[1-4][05])\b)*$",
        "",
    )
});
/// Then new fluid or a flush doesn't help: 'transmission slipping', 'differential noisy'.
static BROKEN: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"\b(?:nois|slip|jerk|shudder|rough|grind|whin|clunk|hesita|vibrat|worn|broken|bad\b|fail|repair|rebuil|replac|overhaul)", "i"));
static IS_ALIGNMENT_OFF: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"(?<![^ ])align (?:(?:is|was) )?(?:(?:off|out|bad)(?: of spec)?(?= [,;.&-]|$| and )|(?:pull|wander|drift)[a-z]*(?![^ ]))", ""));
static SIDELESS: LazyLock<Re> = LazyLock::new(|| Re::new(r"\b(?:(?:brake|disc|ceramic) )*(?:pads|shoes)\b|\bbrakes\b", "i"));
/// Of several deeds with one thing, the one that changes the most counts.
const WEIGHT: &[Deed] = &[Replace, Flush, Charge, Mount, Swap, Renew, Update, Service, Top, Clean, Grease, Wash, Mend, Reset, Set, Check, Again];
/// These say nothing about how old a part is, so whatever else is named with it stays as it was, too.
const IDLE: &[Deed] = &[Check, Again, Handle, Keep];
/// After these it is another one than before.
const RENEWING: &[Deed] = &[Replace, Swap, Mount, Flush];
/// What stands in front of a list: 'Replaced: air filter, wipers'.
const LISTING: &[Deed] = &[Replace, Flush, Top];
/// Each of these is a job of its own when a shop does several of them to the same tires.
const BESIDE: &[Deed] = &[Rotate, Balance, Align];
static CODE_RULES: LazyLock<[Re; 2]> = LazyLock::new(|| {
    [
        Re::new(
            r"(?<![^ ])(?:(?:service|maintenance|minder|code|honda|acura|schedule)(?: (?:minder|code|service|maintenance|type|item|:|-))* (?<code>[ab](?: ?(?:[,&/-] ?)?[1-7])*|0(?: ?(?:[,&/-] ?)?[1-7])+))(?![^ ])",
            "",
        ),
        Re::new(r"(?<![^ ])(?:(?<code>[ab](?: ?(?:[,&/-] ?)?[1-7])*) (?:service|maintenance|package|minder))(?![^ ])", ""),
    ]
});
/// 'Oil on belt' and 'coolant in cylinder 2': there it has no business.
static STRAY: LazyLock<[Re; 2]> =
    LazyLock::new(|| [Re::new(r"^ (?:in|into|inside|on|onto|over|under|from)(?: |$)", ""), Re::new(r"(?<![^ ])(?:with|of|in|into|on|onto|from|by) $", "")]);

#[derive(Clone, Copy, PartialEq)]
enum Kind {
    Thing,
    Pads,
    Whole,
    Verb,
    Side,
    Stop,
}
use Kind::*;
#[derive(Clone)]
struct Item {
    from: usize,
    to: usize,
    kind: Kind,
    means: Meaning,
    /// The part whose name it carries, and where that name ends.
    of: Option<(Meaning, usize)>,
    jobs: Jobs,
    deed: Deed,
    mark: String,
}
impl Item {
    fn new(from: usize, to: usize, kind: Kind) -> Self {
        Self { from, to, kind, means: Meaning::default(), of: None, jobs: &[], deed: Named, mark: String::new() }
    }
    fn thing(&self) -> bool {
        matches!(self.kind, Thing | Pads)
    }
    fn joins(&self) -> bool {
        self.kind == Stop && matches!(self.mark.as_str(), "and" | "&" | "," | "/")
    }
    fn words<'a>(&self, text: &'a str) -> &'a str {
        &text[self.from..self.to]
    }
    fn original<'a>(&self, line: &'a str, p: &Plain) -> &'a str {
        slice(line, p.at(self.from) as isize, Some(p.end(self.to) as isize))
    }
    /// What a deed means for this thing. Whoever swaps or renews something has replaced it too.
    fn empty(&self) -> bool {
        self.means.jobs.is_empty() && self.jobs.is_empty()
    }
    fn meant(&self, deed: Deed) -> Jobs {
        if self.kind == Thing && matches!(deed, Top | Set) && !self.jobs.is_empty() {
            return self.jobs;
        }
        self.means.get(deed).or_else(|| if matches!(deed, Swap | Renew) { self.means.get(Replace) } else { None }).unwrap_or_default()
    }
}
fn mark_at(items: &[Item], at: usize) -> &str {
    items.get(at).filter(|i| i.kind == Stop).map_or("", |i| &i.mark)
}
fn take(text: &str, items: &mut Vec<Item>, taken: &mut [bool], rule: &Re, kind: Kind, make: impl Fn(&mut Item, &[bool])) {
    let mut next = 0;
    while let Some(found) = rule.exec_from(text, next) {
        let (from, to) = (found.start(), found.end());
        if from == to || taken[from..to].contains(&true) {
            // 'Pressure check' is gone if the pressure belongs to the tires, but the check is still there.
            next = from + 1;
            continue;
        }
        let mut item = Item::new(from, to, kind);
        make(&mut item, taken);
        taken[from..item.to].fill(true);
        items.push(item);
        next = to
    }
}
/// Everything in a line that means something, from left to right. Each word belongs to one of them only.
fn items_of(text: &str) -> Same<Vec<Item>> {
    static CACHE: LazyLock<Cache<Same<Vec<Item>>>> = LazyLock::new(Cache::default);
    CACHE.get(text, |text| {
        let mut items = vec![];
        let mut taken = vec![false; text.len()];
        take(text, &mut items, &mut taken, &HOUSE_RULE, Stop, |i, _| i.mark = "house".into());
        // Without pads, 'front and rear' are the two differentials of a car.
        take(text, &mut items, &mut taken, if HAS_PADS.test(text) { &SIDE_RULE } else { &BOTH_RULE }, Side, |i, _| {
            let w = i.words(text);
            i.jobs = match (w.contains("front"), w.contains("rear")) {
                (true, false) => &["front-pads"],
                (false, true) => &["rear-pads"],
                _ => &["front-pads", "rear-pads"],
            }
        });
        let initials = text.split(' ').filter_map(|w| w.as_bytes().first()).fold(0, |bits, &b| bits | (1u128 << (b & 127)));
        for (word, jobs, how) in WHOLE.iter().filter(|(w, ..)| w.initials & initials != 0) {
            take(text, &mut items, &mut taken, &word.rule, Whole, |i, _| {
                i.jobs = jobs;
                i.deed = *how
            })
        }
        let named = |i: &mut Item, taken: &[bool], means: Meaning| {
            i.means = means;
            if !means.renewed() {
                return;
            }
            let tail = &text[i.to..];
            let more = CARRIES_RULE.exec(tail).or_else(|| if means.get(Flush).or(means.get(Charge)).is_some() { LEAKS.exec(tail) } else { None });
            if let Some(m) = more
                && !taken[i.to..i.to + m.end()].contains(&true)
            {
                i.of = Some((means, i.to));
                i.to += m.end();
                i.means = Meaning::default();
                if re!("reservoir|tank|bottle").test(m.all())
                    && let Some(top) = means.get(Top)
                {
                    i.jobs = top
                }
            } else if re!(r"^ ?(?:$|[|(]|[a-z]*\d)").test(tail) && CARRIED_RULE.test(&text[..i.from]) {
                i.means = Meaning::default()
            }
        };
        for (word, means) in THINGS.iter().filter(|(w, ..)| w.initials & initials != 0) {
            take(text, &mut items, &mut taken, &word.rule, Thing, |i, t| named(i, t, *means))
        }
        take(text, &mut items, &mut taken, &DISCS_RULE, Thing, |_, _| {});
        take(text, &mut items, &mut taken, &PADS_RULE, Thing, |i, t| {
            named(i, t, Meaning { special: Special::Regular, jobs: &[(Replace, &["front-pads"])] });
            if i.means.get(Replace).is_some() {
                i.kind = Pads
            }
            i.means = Meaning::default();
            i.of = None;
            i.jobs = &[]
        });
        for (word, deed) in DEEDS.iter().filter(|(w, ..)| w.initials & initials != 0) {
            take(text, &mut items, &mut taken, &word.rule, Verb, |i, _| i.deed = *deed)
        }
        take(text, &mut items, &mut taken, &STOP_RULE, Stop, |i, _| i.mark = i.words(text).into());
        items.order_by_key(|i| i.from);
        items.into()
    })
}
/// The same for a line, without what only tells which one the first thing is. In 'rotors, front brakes' both of them count.
fn items_in(line: &str, p: &Plain, text: &str) -> Same<Vec<Item>> {
    let items = items_of(text);
    let many = |from: usize, to: usize| re!(r"[^s]s$", "i").test(slice(line, p.at(from) as isize, Some(p.end(to) as isize)));
    // 'HOSE-RR BRAKE': in the plain text, a mark between two words is gone.
    let marked = if re!(r"[a-z]-[a-z]", "i").test(line) {
        re!(r"(?<=[a-z]) (?=[a-z])", "g")
            .replace_by(text, |m| if slice(line, p.end(m.start()) as isize, Some(p.at(m.end()) as isize)) == "-" { "-" } else { " " })
    } else {
        text.into()
    };
    let mut heads = vec![];
    for words in std::iter::once(text).chain((marked != text).then_some(marked.as_ref())) {
        for m in HEAD_RULE.all(words) {
            let own = m.start() + m.or(1).len() + m.or(2).len();
            let to = m.end();
            let from = to - m.or(5).len();
            if many(own, own + m.or(3).len()) || items.iter().any(|i| i.kind == Verb && i.from >= from && i.to <= to) {
                continue;
            }
            heads.push((from, to, re!("replace|clean|check|service").test(m.or(2)) || IS_BESIDE.test(m.or(3))))
        }
    }
    if heads.is_empty() {
        return items;
    }
    items.with(|items| {
        for i in items.iter_mut().filter(|i| i.thing()) {
            // 'Replaced tensioner, serpentine belt' are two things as well.
            if !many(i.from, i.to)
                && let Some((_, _, done)) = heads.iter().find(|(a, b, _)| i.from >= *a && i.to <= *b)
                && (!done || matches!(trim(i.words(text)), "brake" | "break"))
            {
                *i = Item::new(i.from, i.to, Thing)
            }
        }
    })
}
/// The deeds right next to a thing, going one way. 'Rotate and balance' are two of them.
fn deeds_beside(items: &[Item], at: usize, step: isize, text: &str) -> Vec<usize> {
    let mut found = vec![];
    let mut next = at;
    loop {
        next = next.wrapping_add_signed(step);
        let Some(i) = items.get(next) else { break };
        if i.kind == Side {
            continue;
        }
        if i.kind == Verb {
            // The thing on its other side has a better claim to it.
            if !found.is_empty() && next_to_thing(items, next, step) {
                break;
            }
            found.push(next)
        } else if found.is_empty() || !i.joins() || !together(items, next, text) {
            break;
        }
    }
    found
}
/// 'Rotate & balance', but not 'replaced pump, checked': there the first deed belongs to the pump.
fn together(items: &[Item], join: usize, text: &str) -> bool {
    let (Some(one), Some(other)) = (items.get(join.wrapping_sub(1)), items.get(join + 1)) else { return false };
    if one.kind != Verb || other.kind != Verb {
        return false;
    }
    let m = &items[join];
    let between = format!("{}{}", &text[one.to..m.from], &text[m.to..other.from]);
    trim(&between).split(' ').all(|s| s.is_empty() || HAS_STATE.test(s))
}
fn next_to_thing(items: &[Item], at: usize, step: isize) -> bool {
    let mut next = at.wrapping_add_signed(step);
    while items.get(next).is_some_and(|i| i.kind == Side) {
        next = next.wrapping_add_signed(step)
    }
    items.get(next).is_some_and(Item::thing)
}
/// Whether one of the words is a part that no job is about, before something is said about how or where.
fn names_else(words: &[&str]) -> bool {
    words.iter().take_while(|w| !ASIDE.test(w)).any(|w| ELSE.test(w) && !BEHIND.test(w))
}
/// What was done with each thing: the places of the deeds, by the place of the thing.
fn done_with(items: &[Item], text: &str, over: impl Fn(&Item) -> bool) -> Vec<Vec<usize>> {
    let n = items.len();
    let mut done = vec![Vec::new(); n];
    let mut before = vec![false; n];
    let deed = |at: usize| items[at].deed;
    let verb_first = items.iter().find(|i| i.kind == Verb || i.thing()).is_some_and(|i| i.kind == Verb);
    // 'Replaced oil filter, tires good': nobody has replaced the tires.
    let still =
        |at: usize| HAS_STATE.test(&text[items[at].to..items[at + 1..].iter().find(|i| i.kind == Stop && i.mark != "/").map_or(text.len(), |i| i.from)]);
    // 'Battery tested good, replaced clockspring': that was done to something that is nothing known here.
    let other = |at: usize| {
        let end = items[at + 1..].iter().find(|i| !matches!(i.kind, Verb | Side));
        if deed(at) == Check || end.is_some_and(|i| i.kind != Stop) {
            return false;
        }
        let own = items[..at].iter().rev().find(|i| i.thing());
        let words: Vec<_> = text[items[at].to..end.map_or(text.len(), |i| i.from)]
            .split(' ')
            .filter(|w| !w.is_empty() && !SKIPPED.test(w) && !NEUTRAL.test(w) && !own.is_some_and(|i| i.words(text).ends_with(w)))
            .collect();
        // Whoever fills the reservoir tops off what is in it.
        if !matches!(deed(at), Top | Set) && !words.iter().any(|w| IS_BRAND.test(w)) && names_else(&words) {
            return true;
        }
        // Something worn was put right by it, whatever brand that was. Something good wasn't touched, and 'battery not charging' can be anything.
        own.is_some_and(|i| {
            let said = &text[i.to..items[at].from];
            IS_FINE.test(said) || COMPLAINT.test(said)
        }) && words.first().is_some_and(|w| re!(r"^[a-z]{3,}$").test(w) && !BEHIND.test(w) && !HAS_STATE.test(w))
    };
    // 'Replaced clockspring rotated tires' and 'battery tested good clockspring replaced'. A radiator is drained and filled for its coolant.
    let between = |a: usize, b: usize| &text[items[a.min(b)].to..items[a.max(b)].from];
    let has_else = |a, b| {
        names_else(&between(a, b).split(' ').filter(|w| !w.is_empty() && !SKIPPED.test(w) && !NEUTRAL.test(w) && !HAS_STATE.test(w)).collect::<Vec<_>>())
    };
    let told = |at: usize| still(at) || TOLD.test(&text[items[at].to..]);
    let for_else = |j: usize, k: usize, all: &[usize]| k > 0 && deed(j) != Flush && has_else(j, all[k - 1]);
    // 'Filter change, rotate tires' and 'ol change with tire rotation', where nobody can read what was changed: not the tires.
    let own = |j: usize| UNREAD.test(&text[..items[j].from]);
    for (at, i) in items.iter().enumerate().filter(|(_, i)| i.thing()) {
        // Between two things, a deed belongs to one of them. Which one, the rest of the line tells.
        let after = deeds_beside(items, at, 1, text);
        let after: Vec<_> = after
            .iter()
            .enumerate()
            .filter_map(|(k, &j)| {
                if verb_first && next_to_thing(items, j, 1)
                    || for_else(j, k, &after)
                    || k > 0 && other(j)
                    || HAS_STATE.test(&text[i.to..items[j].from]) && (other(j) || has_else(at, j))
                {
                    None
                } else {
                    Some(j)
                }
            })
            .collect();
        // 'Installed trailer hitch battery tested good'
        let ahead = deeds_beside(items, at, -1, text);
        for (k, &j) in ahead.iter().enumerate() {
            if !verb_first && next_to_thing(items, j, -1)
                || for_else(j, k, &ahead)
                || (k > 0 || !after.is_empty()) && own(j)
                || k == 0 && (!after.is_empty() || told(at)) && has_else(j, at)
            {
                continue;
            }
            done[at].push(j)
        }
        before[at] = !done[at].is_empty();
        done[at].extend(after)
    }
    let mut taken = vec![false; n];
    for &j in done.iter().flatten() {
        taken[j] = true
    }
    // 'Removed the old battery, installed a new one', 'took out the air filter and put in a new filter' and 'tested battery, failed, replaced it'
    for (at, i) in items.iter().enumerate().filter(|(_, i)| i.thing()) {
        let seen = done[at].iter().all(|&j| deed(j) == Check);
        if done[at].is_empty() || !seen && !done[at].iter().all(|&j| deed(j) == Handle) {
            continue;
        }
        let own = i.words(text).rsplit(' ').next().unwrap_or_default();
        for (j, d) in items.iter().enumerate().skip(at + 1) {
            if d.thing() || d.kind == Whole || d.mark == "." {
                break;
            }
            if d.kind != Verb || !(RENEWING.contains(&d.deed) || seen && d.deed == Top) || taken[j] {
                continue;
            }
            let rest = &text[d.to..items[j + 1..].iter().find(|i| i.kind != Verb).map_or(text.len(), |i| i.from)];
            // 'Installed new tray' is about something else.
            if rest
                .split(' ')
                .all(|w| w.is_empty() || w == own || w == "replace" || NEUTRAL.test(w) || seen && w != "again" && (BEHIND.test(w) || !re!("[a-z]").test(w)))
            {
                done[at].push(j)
            }
        }
    }
    // 'Changed oil, air filter dirty, replaced': there somebody has.
    for (at, i) in items.iter().enumerate().take(n.saturating_sub(2)) {
        let (mark, d) = (&items[at + 1], &items[at + 2]);
        if !i.thing()
            || !done[at].iter().all(|&j| deed(j) == Handle)
            || mark.kind != Stop
            || d.kind != Verb
            || items.get(at + 3).is_some_and(|i| i.kind != Stop)
            || !still(at)
        {
            continue;
        }
        if !trim(&text[mark.to..d.from]).is_empty() || !over(d) || other(at + 2) {
            continue;
        }
        // 'Plugs worn, gapped and installed new set'
        done[at] = vec![at + 2];
        for (j, item) in items.iter().enumerate().skip(at + 3) {
            if item.kind == Verb {
                done[at].push(j)
            } else if !item.joins() || !together(items, j, text) {
                break;
            }
        }
        before[at] = false
    }
    for &j in done.iter().flatten() {
        taken[j] = true
    }
    // 'Changed oil, checked fluids, tires': what was done to something unknown ends what was done before, and only looking goes on.
    // 'Replaced air filter, cabin filter and wipers', and the other way round 'pads and rotors replaced'.
    for forward in [true, false] {
        let mut last = Vec::new();
        for pos in 0..n {
            let at = if forward { pos } else { n - 1 - pos };
            let i = &items[at];
            if i.kind == Whole || i.kind == Verb && !forward || i.kind == Stop && !i.joins() && (!forward || i.mark == ".") {
                last.clear()
            }
            // 'Replaced pump and belt': both of them.
            if i.kind == Verb && !taken[at] {
                if forward {
                    last.clear();
                    if i.deed == Check
                        || matches!(mark_at(items, at + 1), "and" | "&")
                            && items.get(at + 2).is_some_and(Item::thing)
                            && re!(r"^ (?:(?:the|a|both) )?[a-z]+ $").test(&text[i.to..items[at + 1].from])
                    {
                        last.push(at)
                    }
                }
                // 'Battery, belts and hoses checked': the last of them is nothing that is known here.
                else if at >= 2
                    && items[at - 1].joins()
                    && items[at - 2].thing()
                    && re!(r"^ [a-z]+ (?:(?:was|were|all) )?$").test(&text[items[at - 1].to..i.from])
                {
                    last.push(at)
                }
            }
            if !i.thing() {
                continue;
            }
            if !done[at].is_empty() {
                if before[at] == forward {
                    last.clone_from(&done[at])
                } else {
                    last.clear()
                }
                continue;
            }
            if last.iter().any(|&j| deed(j) != Check) && still(at) {
                last.clear()
            }
            if last.iter().any(|&j| {
                if i.kind == Pads {
                    deed(j) != Mend
                } else {
                    IDLE.contains(&deed(j)) || deed(j) == Top && i.means.get(Flush).is_some() || !i.meant(deed(j)).is_empty() || i.empty()
                }
            }) {
                done[at].clone_from(&last);
                before[at] = forward
            }
        }
    }
    // 'Performed 30k service: oil and filter, cabin and air filters' and 'Fluids changed: oil, coolant'
    if let Some(list) = (0..n).find(|&j| {
        items[j].kind == Verb
            && mark_at(items, j + 1) == ":"
            && !taken[j]
            && if deed(j) == Service {
                re!(r"(?<![^ ])(?:did|performed|completed?|done)(?: [^ ]+){0,3} $").test(&text[..items[j].from])
            } else {
                LISTING.contains(&deed(j))
            }
    }) {
        for at in list + 2..n {
            if mark_at(items, at) == "." {
                break;
            }
            let i = &items[at];
            // 'Air filters, brake inspection': only the brakes were inspected.
            let own = done[at].iter().any(|&j| deed(j) != Check || j == at + 1 || over(&items[j]));
            if i.thing() && !own && (i.kind == Pads || !i.meant(deed(list)).is_empty()) && !still(at) {
                done[at] = vec![list]
            }
        }
    }
    // 'Air filter: replaced'. And 'Coolant DEX-COOL, topped off' says twice what was topped off.
    let used: HashSet<_> = done.iter().flatten().copied().collect();
    let things: Vec<_> = (0..n).filter(|&j| items[j].kind == Pads || items[j].kind == Thing && !items[j].empty()).collect();
    let Some(&first) = things.first() else { return done };
    let names = items[first].means.get(Named);
    if things.len() > 1 && (names.is_none() || !things.iter().all(|&i| items[i].means.get(Named) == names))
        || things.iter().any(|&i| !done[i].is_empty())
        || items.iter().any(|i| i.kind == Whole)
    {
        return done;
    }
    let free: Vec<_> = (0..n)
        .filter(|&j| {
            if items[j].kind != Verb || used.contains(&j) {
                return false;
            }
            // 'Repl. air filter', but in 'topped off fluids. rear tires 4/32' nobody has filled the tires.
            if j < first && re!(r"[a-z].* \. ").test(between(j, first)) {
                return false;
            }
            // 'Trans leaking, customer to come back for service': so far away, the word can mean anything.
            if deed(j) == Service
                && !re!(r"(?<![^ ])(?:did|perform(?:ed)?|complete[d]?|done)(?: [a-z]+)? $").test(&text[..items[j].from])
                && things.iter().all(|&k| {
                    let s = trim(between(k, j));
                    s.split(' ').count() > 3 || re!(r"[,;.] .*[a-z]|[a-z].* [,;.]").test(s)
                })
            {
                return false;
            }
            if j > first { !other(j) } else { !told(first) || !has_else(j, first) }
        })
        .collect();
    for i in things {
        done[i].clone_from(&free)
    }
    done
}

/// Which side of the car the pads are on. Shops put it before them or behind.
fn sides_of(items: &[Item], at: usize) -> Jobs {
    if (at == 0 || items[at - 1].kind != Side) && items.get(at + 1).is_some_and(|i| i.kind == Side) && items.get(at + 2).is_none_or(|i| i.kind != Pads) {
        return items[at + 1].jobs;
    }
    for i in items[..at].iter().rev() {
        if i.kind == Side {
            return i.jobs;
        }
        if matches!(i.kind, Pads | Whole) || i.thing() && !i.empty() {
            break;
        }
    }
    for (j, i) in items.iter().enumerate().skip(at + 1) {
        // 'Pads, rear shoes': this one belongs to the shoes.
        if i.kind == Side {
            return if items.get(j + 1).is_some_and(|i| i.kind == Pads) { &[] } else { i.jobs };
        }
        if matches!(i.kind, Pads | Whole) {
            break;
        }
    }
    // 'Front pads low, replace pads' names the same ones twice.
    let mut others = (0..at).filter(|&j| items[j].kind == Pads);
    if let (Some(j), None) = (others.next(), others.next()) { sides_of(items, j) } else { &[] }
}
fn pads_in(items: &[Item], at: usize, deeds: &[Deed], text: &str) -> (Jobs, Deed) {
    let words = items[at].words(text);
    if deeds.contains(&Replace) || deeds.contains(&Swap) || words.contains("job") && !deeds.contains(&Check) {
        return (sides_of(items, at), Replace);
    }
    if deeds.contains(&Flush) && !re!("pad|shoe|lining|job").test(words) {
        return (&["brake-fluid"], Flush);
    }
    if deeds.contains(&Check) {
        return (&["brake-check"], Check);
    }
    if deeds.is_empty() && !HAS_STATE.test(text) {
        return (sides_of(items, at), Named);
    }
    (&[], Named)
}
/// Honda's codes, with what its manuals have done then. In src/core/models they stand with their pages. 6 is for cars with all-wheel drive.
fn code_jobs(c: char) -> Jobs {
    match c {
        '0' => &["oil"],
        '1' => &["tire-rotation"],
        '2' => &["air-filter", "cabin-filter"],
        '3' => &["transmission-fluid"],
        '4' => &["spark-plugs"],
        '5' => &["coolant"],
        '6' => &["axle-fluid"],
        '7' => &["brake-fluid"],
        'a' => &["oil"],
        'b' => &["oil", "brake-check", "chassis-check", "exhaust-check", "cooling-check"],
        _ => &[],
    }
}
/// 'B12 service'. A letter alone may also be the name of a line, or a service of another maker.
fn codes_in(text: &str) -> Option<(Vec<&'static str>, Item)> {
    let found = CODE_RULES.iter().find_map(|r| r.exec(text))?;
    let code = re!(r"[^ab\d]", "g").replace(found.name("code")?, "");
    if code.bytes().collect::<HashSet<_>>().len() != code.len() {
        return None;
    }
    let honda = IS_HONDAS.test(text);
    let rest = text.replacen(found.all(), " ", 1);
    let rest = re!(r"(?<![^ ])(?:honda|acura|service|maintenance|package|the|noc)(?![^ ])", "g").replace(&rest, " ");
    if code.len() == 1 && re!("[a-z]{2}").test(&rest) || code.starts_with('0') && !honda {
        return None;
    }
    // Every maker's A and B change the oil. The rest of B is Honda's.
    let jobs = if code == "b" && !honda { code_jobs('a').to_vec() } else { code.chars().flat_map(code_jobs).copied().collect() };
    Some((jobs, Item::new(found.start(), found.end(), Whole)))
}
fn around(items: &[Item], at: usize, text: &str, end: impl Fn(usize, &Item) -> bool) -> (usize, usize) {
    let from = (0..at).rev().find(|&j| end(j, &items[j])).map_or(0, |j| items[j].to);
    let to = (at + 1..items.len()).find(|&j| end(j, &items[j])).map_or(text.len(), |j| items[j].from);
    (from, to)
}
/// The jobs a line names, and what it says was done. One job can be in it more than once.
pub fn mentions_in(line: &str) -> Vec<Mention> {
    static CACHE: LazyLock<Cache<Vec<Mention>>> = LazyLock::new(Cache::default);
    CACHE.get(line, mentions)
}
fn mentions(line: &str) -> Vec<Mention> {
    let p = plain_of(line);
    // 'Wipers adjusted' and 'tires inflated' are 'set' here as well, but those are deeds.
    let words = SETS.replace_by(&p.text, |m| {
        if re!(r"^(?:sets?|refills?)$", "i").test(slice(line, p.at(m.start()) as isize, Some(p.end(m.end()) as isize))) {
            " ".repeat(m.all().len())
        } else {
            m.all().into()
        }
    });
    let text = words.as_ref();
    let mut mentions: Vec<Mention> = vec![];
    let over = |i: &Item| re!(r"[^\w'’]+").split(i.original(line, &p)).iter().any(|w| PAST.test(w));
    let add = |out: &mut Vec<Mention>, jobs: &[&str], how: Deed, i: &Item, past: bool, vague: bool| {
        for &job in jobs {
            out.push(JobMention { job: job.into(), how, past, from: p.at(i.from), to: p.end(i.to), is_vague: vague.then_some(true) }.into())
        }
    };
    let mut all = items_in(line, &p, text);
    if let Some((jobs, codes)) = codes_in(text) {
        add(&mut mentions, &jobs, Service, &codes, false, false);
        all = all.with(|v| v.retain(|i| i.to <= codes.from || i.from >= codes.to))
    }
    let items = all.as_slice();
    let done = done_with(items, text, over);
    // 'Battery not charging, replaced alternator' only tells what was wrong. In 'battery, cleaned terminals' it is new.
    let listed = |i: &Item, at: usize| {
        let (from, to) = around(items, at, text, |j, m| {
            m.kind == Stop
                && (matches!(m.mark.as_str(), "," | ";" | "." | "|" | ":" | "-")
                    || matches!(m.mark.as_str(), "and" | "&") && items.get(j + 1).is_some_and(|i| i.kind == Verb))
        });
        // 'Signature Service, full synthetic 5W-20' is only a name.
        if !items.iter().any(|one| one.kind == Verb && (over(one) || matches!(one.deed, Replace | Mend | Clean | Handle)) && (one.to <= from || one.from >= to))
        {
            return Some(true);
        }
        let (a, b) = (&text[from..i.from], &text[i.to..to]);
        let s = format!("{a} {b}");
        if COMPLAINT.test(&s) || STRAY[0].test(b) || STRAY[1].test(a) {
            return Some(false);
        }
        let words: Vec<_> = s.split(' ').filter(|w| re!(r"^(?:[a-z]{3,}|is)$").test(w)).collect();
        (words.iter().any(|w| IS_BRAND.test(w)) || words.iter().all(|w| BEHIND.test(w) || NEUTRAL.test(w) || SKIPPED.test(w) || SIMPLY.test(w))).then_some(true)
    };
    // 'Changed the oil, cabin filter would not come off': the verb of the oil isn't the one of the filter.
    let carried = |i: &Item, at: usize| {
        if done[at].is_empty() || !done[at].iter().all(|&j| items[j.min(at) + 1..j.max(at)].iter().any(Item::thing)) {
            return false;
        }
        let (from, to) = around(items, at, text, |_, i| i.kind != Side);
        format!("{} {}", &text[from..i.from], &text[i.to..to])
            .split(' ')
            .filter(|w| re!(r"^(?:[a-z’']{3,}|is|no|i)$").test(w))
            .any(|w| ![&IS_BRAND, &BEHIND, &NEUTRAL, &SKIPPED, &SIMPLY, &HARMLESS].iter().any(|r| r.test(w)))
    };
    let mut used = vec![false; items.len()];
    for (at, i) in items.iter().enumerate() {
        if i.kind == Whole {
            add(&mut mentions, i.jobs, i.deed, i, false, false)
        }
        if !i.thing() {
            continue;
        }
        let here = &done[at];
        let deeds: Vec<_> = here.iter().map(|&j| items[j].deed).collect();
        // 'Ordered new battery': new it is, but nobody says that it is in the car.
        let new = |d: &Item| d.to <= i.from && trim(&text[d.to..i.from]).is_empty() && d.original(line, &p).eq_ignore_ascii_case("new");
        if i.means.special == Special::Plugs && !re!("s$", "i").test(i.original(line, &p)) {
            continue;
        }
        if deeds.contains(&Keep) || deeds.contains(&Handle) && here.iter().map(|&j| &items[j]).filter(|d| RENEWING.contains(&d.deed)).all(new) {
            continue;
        }
        let sure = listed(i, at);
        let past = here.iter().any(|&j| over(&items[j]));
        if i.kind == Pads {
            let (jobs, how) = pads_in(items, at, &deeds, text);
            if how != Named {
                add(&mut mentions, jobs, how, i, past, carried(i, at))
            } else if sure != Some(false) {
                add(&mut mentions, jobs, how, i, false, sure.is_none())
            }
            continue;
        }
        for &j in here {
            if !i.meant(items[j].deed).is_empty() {
                used[j] = true
            }
        }
        if let Some(&best) = WEIGHT.iter().find(|&&d| deeds.contains(&d) && !i.meant(d).is_empty()) {
            add(&mut mentions, i.meant(best), if best == Again { Swap } else { best }, i, past, carried(i, at))
        }
        for &d in BESIDE {
            if deeds.contains(&d) {
                add(&mut mentions, i.meant(d), d, i, past, false)
            }
        }
        if !deeds.is_empty() {
            continue;
        }
        if items.len() == 1 && !re!("[a-z]{2}").test(&format!("{}{}", &text[..i.from], &text[i.to..])) {
            add(&mut mentions, i.meant(Alone), Named, i, false, false)
        }
        // Oil by the quart says that somebody has bought it.
        if i.means.special == Special::Sized && items.iter().any(|i| i.kind == Verb) {
            continue;
        }
        if HAS_STATE.test(text) || IS_OIL.test(i.words(text)) && IS_BY_THE_QUART.test(text) {
            continue;
        }
        if sure != Some(false) {
            add(&mut mentions, i.meant(Named), Named, i, false, sure.is_none() || i.means.special == Special::Either)
        }
    }
    let left: Vec<_> = items.iter().enumerate().filter_map(|(j, i)| (i.kind == Verb && !used[j]).then_some(i)).collect();
    let has = |d| left.iter().any(|i| i.deed == d);
    let tires = items.iter().any(|i| i.thing() && i.means.get(Balance).is_some() || i.kind == Whole && i.jobs.contains(&"tire-swap"));
    for &i in &left {
        let job = match i.deed {
            // Without a word about what they were done to, these still can only mean the wheels.
            Rotate => "tire-rotation",
            // 'Alignment off, replaced tie rod' doesn't say that somebody has done it.
            Align if !IS_ALIGNMENT_OFF.test(text) || re!(r" (?:set|adjust|correct(?:ed)?|align|repair)(?= |$)").test(&text[i.to..]) => "alignment",
            Mount if has(Balance) => "new-tires",
            Balance if tires || has(Mount) || has(Rotate) || has(Align) || re!(r"(?<![^ ])valve stem(?![^ ])").test(text) => "wheel-balance",
            // Nothing else in a car is tested under load.
            Check if i.words(text) == "load check" => "battery-check",
            _ => continue,
        };
        add(&mut mentions, &[job], i.deed, i, over(i), false)
    }
    // 'Drained coolant, replaced hose, refilled with same coolant'
    let kept: HashSet<_> = items
        .iter()
        .enumerate()
        .filter(|(at, i)| i.thing() && done[*at].iter().any(|&j| items[j].deed == Keep))
        .flat_map(|(_, i)| i.meant(Replace).iter().copied())
        .collect();
    if !kept.is_empty() {
        mentions.retain(|m| !kept.contains(m.job.as_str()));
        return mentions;
    }
    if mentions.iter().any(|m| m.job == "new-tires") && PROMISED.test(text) {
        mentions.retain(|m| m.job != "tire-rotation");
        return mentions;
    }
    let rename = |v: &mut Vec<Mention>, a: &str, b: &str| {
        for m in v {
            if m.job == a {
                *m = m.with(|m| m.job = b.into())
            }
        }
    };
    if NEW_FOR_SEASON.test(&respaced(line).text) {
        rename(&mut mentions, "tire-swap", "new-tires");
        return mentions;
    }
    // 'Winter tires removed, all-season tires installed'
    let off = items
        .iter()
        .enumerate()
        .any(|(at, i)| i.thing() && i.means.get(Swap) == Some(&["tire-swap"][..]) && !done[at].is_empty() && done[at].iter().all(|&j| items[j].deed == Handle));
    if off && mentions.is_empty() {
        for i in left {
            if matches!(i.deed, Swap | Mount | Replace) {
                add(&mut mentions, &["tire-swap"], Swap, i, over(i), false)
            }
        }
    }
    if off && !re!(r"\b(?:new|bought)\b", "i").test(&respaced(line).text) {
        rename(&mut mentions, "new-tires", "tire-swap");
        return mentions;
    }
    // Whoever puts on the winter tires hasn't bought them, whatever size stands beside.
    if mentions.iter().any(|m| m.job == "tire-swap") {
        mentions.retain(|m| m.job != "new-tires")
    }
    mentions
}
/// The jobs a line of a receipt or a history stands for. Rather none than a wrong one, because nobody may look it over.
/// It only knows words: whether the work was done or only recommended is up to whoever asks.
pub fn jobs_in(line: &str) -> Vec<String> {
    mentions_in(line).iter().filter(|m| m.is_vague != Some(true)).map(|m| m.job.clone()).collect::<IndexSet<_>>().into_iter().collect()
}
/// Whether a line says nothing but the work. Anything else in it can be a 'no' that nobody here knows.
pub fn is_only_work(line: &str) -> bool {
    let p = plain_of(line);
    let mut rest = p.text.clone();
    for i in items_of(&p.text).iter() {
        rest.replace_range(i.from..i.to, &" ".repeat(i.to - i.from))
    }
    !re!(r"[^\w\s,.;&+|/()*•·–—'’#-]|_|-\s*$").test(line) && BESIDES.test(&rest)
}
/// What things in bad shape ask for: 'Air filter, dirty' is about a new one, and 'needs front brakes' about new pads.
pub fn jobs_wanted(line: &str) -> Vec<String> {
    let p = plain_of(line);
    let text = &p.text;
    let items = items_in(line, &p, text);
    let done = done_with(&items, text, |_| false);
    // 'Battery tested 390 CCA, replace soon'
    let bad = HAS_TROUBLE.test(text) || IS_WANTED.test(text);
    let mut out = IndexSet::new();
    let mut add = |jobs: Jobs| out.extend(jobs.iter().map(|s| s.to_string()));
    for (at, i) in items.iter().enumerate() {
        if i.kind == Whole {
            add(i.jobs);
            continue;
        }
        if !i.thing() {
            continue;
        }
        let deeds: Vec<_> = done[at].iter().map(|&j| items[j].deed).collect();
        if i.kind == Pads {
            add(if deeds.contains(&Flush) {
                &["brake-fluid"]
            } else if deeds.contains(&Check) && !bad {
                &["brake-check"]
            } else {
                sides_of(&items, at)
            });
            continue;
        }
        if IS_LOW.test(text) && i.meant(Top).len() == 1 {
            add(i.meant(Top));
            continue;
        }
        let mut beside = false;
        for &d in BESIDE {
            if deeds.contains(&d) && !i.meant(d).is_empty() {
                add(i.meant(d));
                beside = true
            }
        }
        if beside {
            continue;
        }
        let deed = WEIGHT.iter().find(|&&d| d != Check && deeds.contains(&d) && !i.meant(d).is_empty());
        // Snow tires that are worn aren't about the change of season.
        if i.meant(Replace) == ["tire-swap"] && (bad || deed.is_none() || NEW_FOR_SEASON.test(&respaced(line).text)) {
            add(&["new-tires"]);
            continue;
        }
        if let Some(&d) = deed {
            add(i.meant(d));
            continue;
        }
        if !deeds.is_empty() && deeds.iter().all(|d| IDLE.contains(d) && *d != Check) && !re!(r"(?<![^ ])(?:quoted|ordered)(?![^ ])").test(text) {
            continue;
        }
        // 'Brake fluid tested at 4% moisture, flush suggested'
        if deeds.contains(&Check) && !bad {
            let asked = items
                .iter()
                .enumerate()
                .find(|(j, o)| o.kind == Verb && o.deed != Check && !done.iter().flatten().any(|k| k == j) && !i.meant(o.deed).is_empty());
            add(i.meant(asked.map_or(Check, |(_, o)| o.deed)));
            continue;
        }
        let m = i.means;
        add(m.get(Replace).or(m.get(Named)).or_else(|| if BROKEN.test(line) { None } else { m.get(Service).or(m.get(Flush)) }).unwrap_or_default());
    }
    out.extend(mentions_in(line).iter().filter(|m| matches!(m.how, Rotate | Align)).map(|m| m.job.clone()));
    if IS_ALIGNMENT_OFF.test(text) {
        out.insert("alignment".into());
    }
    out.into_iter().collect()
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Subject {
    pub job: String,
    pub from: usize,
    pub to: usize,
}
/// What a line is about, whatever was done to it: the battery in 'battery took a beating', and the filter in 'leaves in the filter box'.
pub fn subjects_in(line: &str) -> Vec<Subject> {
    let p = plain_of(line);
    items_in(line, &p, &p.text)
        .iter()
        .filter(|i| i.thing())
        .filter_map(|i| {
            let (m, to) = i.of.unwrap_or((i.means, i.to));
            let [job] = m.get(Named).or(m.get(Replace))? else { return None };
            Some(Subject { job: job.to_string(), from: p.at(i.from), to: p.end(to) })
        })
        .collect()
}
/// Whether a line names something of a car at all, with or without a job for it.
pub fn names_part(line: &str) -> bool {
    items_of(&plain_of(line).text).iter().any(|i| i.thing() || i.kind == Whole)
}
pub fn are_pads(line: &str) -> bool {
    mentions_in(line).iter().any(|m| m.job.ends_with("-pads") && m.is_vague != Some(true))
}
/// Whether owners mean new pads without saying where: 'pads and rotors', 'did the brakes'
pub fn names_pads(line: &str) -> bool {
    SIDELESS.test(line)
        && !re!(r"\b(?:clean|lub|adjust|inspect|check|measur|sensor)", "i").test(line)
        && !are_pads(line)
        && are_pads(&SIDELESS.replace(line, "front $&"))
}
/// Whether it names any part of a car, also one that no job is about: 'clockspring'.
pub fn names_any_part(line: &str) -> bool {
    names_part(line) || plain_of(line).text.split(' ').any(|w| ELSE.test(w))
}
/// The things of a car that a line names, in plain words.
pub fn parts_named(line: &str) -> Vec<String> {
    let p = plain_of(line);
    items_of(&p.text).iter().filter(|i| i.thing()).map(|i| i.words(&p.text).into()).collect()
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Span {
    pub from: usize,
    pub to: usize,
}
/// Where they stand in it.
pub fn places_named(line: &str) -> Vec<Span> {
    let p = plain_of(line);
    items_of(&p.text).iter().filter(|i| i.thing()).map(|i| Span { from: p.at(i.from), to: p.end(i.to) }).collect()
}
/// Where the last thing or job of a line begins and ends.
pub fn last_named(line: &str) -> Option<Span> {
    let mut all = places_named(line);
    all.extend(mentions_in(line).iter().map(|m| Span { from: m.from, to: m.to }));
    let last = all.iter().min_by_key(|p| std::cmp::Reverse(p.to))?;
    Some(Span { from: all.iter().filter(|p| p.to > last.from && p.from < last.to).map(|p| p.from).min()?, to: last.to })
}
bridge! {
"isBrand"=>|g|say(serde_json::json!({"$regex":[r"^(?:interstate|die ?hard|duralast|ever ?start|optima|exide|ac ?delco|delco|motorcraft|mopar|napa|bosch|denso|ngk|champion|autolite|rain-?x|anco|trico|valeo|sylvania|philips|michelins?|goodyears?|bridgestones?|firestones?|continentals?|pirellis?|coopers?|hankooks?|yokohamas?|falkens?|toyos?|kumhos?|nexens?|general|bf ?goodrich|uniroyals?|nittos?|nokians?|sumitomos?|dunlops?|kellys?|mastercraft|bfg|wagner|raybestos|akebonos?|ebc|hawk|power ?stop|brembos?|centric|bendix|carquest|wix|fram|purolator|mann|hastings|mobil|castrol|valvoline|pennzoil|quaker|havoline|gates|dayco|aisin)$",""]})),
"mentionsIn"=>|g|say(mentions_in(&g.get::<String>(0)?)),
"jobsIn"=>|g|say(jobs_in(&g.get::<String>(0)?)),
"isOnlyWork"=>|g|say(is_only_work(&g.get::<String>(0)?)),
"jobsWanted"=>|g|say(jobs_wanted(&g.get::<String>(0)?)),
"subjectsIn"=>|g|say(subjects_in(&g.get::<String>(0)?)),
"namesPart"=>|g|say(names_part(&g.get::<String>(0)?)),
"arePads"=>|g|say(are_pads(&g.get::<String>(0)?)),
"namesPads"=>|g|say(names_pads(&g.get::<String>(0)?)),
"namesAnyPart"=>|g|say(names_any_part(&g.get::<String>(0)?)),
"partsNamed"=>|g|say(parts_named(&g.get::<String>(0)?)),
"placesNamed"=>|g|say(places_named(&g.get::<String>(0)?)),
"lastNamed"=>|g|or_undefined(last_named(&g.get::<String>(0)?)),
}
