//! Work that is worth a line of its own in a log because no job stands for it: 'Alternator replaced'.

use super::{
    job_words::{Deed as How, mentions_in, names_pads, names_part},
    paper::Said,
    visit_clauses::{clauses_in, is_pair, names_no_thing},
    visit_headings::Zone,
    visit_items::{Item, NOTE_OF, are_tires, is_clear, is_only_tires, legibility_of, pieces_of},
    visit_kind::Trade,
    visit_lines::{legibility, pieces_at, says, says_only, says_source, shape_of},
    visit_money::{Amount, Kind, is_for_disposal},
    visit_moods::{Mood, SOUNDS_LIKE, is_done_to, is_work_beside, moods_of, without_talk},
    visit_parts::Good,
    visit_same::{content_of, is_same},
    visit_text::{name_of, sentence_of, sides_out},
    visit_told::{Meaning, SWAPPED, Told, first_sentence, mentions_deed},
};
use crate::js::{
    Re,
    text::{len, slice},
};
use crate::sort::InOrder;
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, sync::LazyLock};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Paper {
    told: Vec<Told>,
    goods: Vec<Good>,
    /// What was sold, also if it was taken back.
    bought: Bought,
    amounts: Vec<Amount>,
    trade: Option<Trade>,
    shop: Option<String>,
    /// Somebody was paid for working, so what was bought was built in as well.
    has_labor: bool,
    /// The paper is a certificate, or a machine has printed it.
    is_tested: bool,
    /// Nothing of it was done yet.
    is_offer: bool,
    /// The log has already something to say about this visit.
    has_jobs: bool,
}
#[derive(Deserialize)]
struct Bought {
    #[serde(rename = "$set")]
    items: Vec<Item>,
}

/// One thing that was done.
struct Deed<'a> {
    text: String,
    told: &'a Told,
    is_past: bool,
    /// The paper only names it, and nobody knows what was done to it.
    is_guess: bool,
    /// What the car's computer said when somebody asked it why.
    codes: Vec<Code<'a>>,
}
impl<'a> Deed<'a> {
    fn new(text: String, told: &'a Told, is_past: bool) -> Self {
        Self { text, told, is_past, is_guess: false, codes: vec![] }
    }
}
struct Code<'a> {
    text: &'a str,
    told: &'a Told,
    from: usize,
}

static REPLACED: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "replaced",
        "replace",
        "replacement",
        "installed",
        "install",
        "installation",
        "new",
        "put in",
        "rebuilt",
        "swapped",
        "changed",
        "fitted",
        "remove and install",
        "renewed",
    ])
});
/// These say so much that they count without a price.
const STRONG_WORDS: &[&str] = &[
    "replaced",
    "replacement",
    "replace",
    "installed",
    "install",
    "installation",
    "repaired",
    "repair",
    "repairs",
    "reconnected",
    "reconnect",
    "resealed",
    "reseal",
    "painted",
    "paint",
    "refinished",
    "refinish",
    "poured",
    "stored",
    "storage",
    "towed",
    "tow",
    "towing",
    "welded",
    "weld",
    "programmed",
    "program",
    "programming",
    "reprogrammed",
    "reprogram",
    "calibrated",
    "calibrate",
    "calibration",
    "recalibrated",
    "recalibrate",
    "recalibration",
    "recal",
    "secured",
    "straightened",
    "blended",
    "plugged",
    "patched",
    "rebuilt",
    "rebuild",
    "machined",
    "resurfaced",
    "resurface",
    "diagnosed",
    "diagnose",
    "diagnosis",
    "diagnostic",
    "diagnostics",
    "diag",
    "find",
    "find out",
    "washed",
    "wash",
    "vacuumed",
    "detailed",
    "detail",
    "detailing",
    "shampooed",
    "shampoo",
    "polished",
    "polish",
    "waxed",
    "wax",
    "fixed",
    "fix",
    "soldered",
    "spliced",
    "reattached",
    "re attached",
    "jump start",
    "jump started",
    "winched",
    "winch",
    "unlocked",
    "lockout",
    "duplicated",
    "undercoated",
    "undercoat",
    "undercoating",
    "rustproofed",
    "rustproofing",
    "glued",
    "reinstalled",
    "overhaul",
    "overhauled",
    "tint",
    "tinting",
    "tinted",
    "bent back",
    "freed",
    "treatment",
    "tire hotel",
    "coating",
    "repainted",
];
pub static STRONG: LazyLock<Re> = LazyLock::new(|| says(STRONG_WORDS));
/// These say what was done to the car as a whole. All others need to name a part of it.
static WHOLE: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "jump start",
        "jump started",
        "towed",
        "winched",
        "unlocked",
        "lockout",
        "undercoated",
        "undercoat",
        "undercoating",
        "rustproofed",
        "rustproofing",
        "tinted",
        "tint",
        "tinting",
        "detailed",
        "detail",
        "detailing",
        "shampooed",
        "shampoo",
        "waxed",
        "wax",
        "polished",
        "polish",
        "stored",
        "storage",
        "tire hotel",
        "flat",
        "leak",
        "loss",
    ])
});
/// 'Replaced two trim clips on rear shelf', but not 'Installed in lot by Rafael', which is about the things above it.
static DONE_TO: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^\W*[a-z]+ed (?!(?:in|by|on|at|with|to|for|per|as)\b)[a-z\d]+ [a-z]"##, "i"));
const DIAGNOSIS: &[&str] = &["diagnosed", "diagnose", "diagnosis", "diagnostic", "diagnostics", "diag", "find out"];
static DIAGNOSED: LazyLock<Re> = LazyLock::new(|| says(DIAGNOSIS));
/// 'Smoke test shows a cracked hose' only tells what was wrong with the car.
static FOUND: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r##"\b(?:shows?|showed|reveal(?:s|ed)|indicat(?:es|ed)|points? to|found|confirm(?:s|ed)|verified|is|are|was|were|has|have)\b"##, "i")
});
/// Something was done about it, not only looked for.
fn is_repair(text: &str) -> bool {
    static FIND: LazyLock<Re> = LazyLock::new(|| Re::new(format!(r"{}|\bfind\b", says_source(DIAGNOSIS, false, false)), "g"));
    SWAPPED.test(text) || STRONG.test(&FIND.replace(&shape_of(text), " "))
}
/// No work, although it stands among it and has a price.
static NO_WORK: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "loaner",
        "loan",
        "rental",
        "shuttle",
        "service call",
        "trip charge",
        "mileage charge",
        "road service",
        "coupon",
        "discount",
        "fee",
        "fees",
        "plan",
        "plans",
        "certificate",
        "certificates",
        "refund",
        "protection",
        "warranty",
        "club",
        "membership",
        "tip for",
        "driver tip",
        "deposit",
        "core",
        "printout",
        "see attached",
        "is attached",
        "are attached",
        "copy attached",
        "attached copy",
        "attached sheet",
        "attached list",
        "attached report",
        "attached form",
        "attached estimate",
        "invoice",
        "receipt",
        "estimate",
        "work order",
        "supplies",
        "materials",
        "disposal",
        "recycling",
        "drive away time",
        "insurance",
        "deductible",
        "misc repair",
        "misc repairs",
        "miscellaneous repair",
        "miscellaneous repairs",
        "maintenance program",
        "prepaid maintenance",
        "labor charges based on",
        "hourly rate",
        "labor rate",
        "flat rate",
        "text messages",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
    ])
});
/// Every shop has done this, or it is the title of a column.
static SAYS_NOTHING: LazyLock<Re> = LazyLock::new(|| {
    says_only(&[
        "description",
        "labor",
        "labour",
        "charge",
        "charges",
        "parts",
        "done",
        "done today",
        "complete",
        "completed",
        "work completed",
        "service performed",
        "services performed",
        "vehicle checks and services performed",
        "replacement",
        "service includes",
        "installation",
        "install",
        "installed",
        "mounting",
        "mount",
        "fitting",
        "repair",
        "repairs",
        "auto repair",
        "automotive repair",
        "car repair",
        "vehicle repair",
        "general repair",
        "repair service",
        "work",
        "work done",
        "work performed",
        "job",
        "service",
        "services",
        "maintenance",
        "parts and labor",
        "other",
        "sublet",
        "tip",
        "tips",
        "gratuity",
    ])
});
/// What a paper calls itself, or a part of it.
static PAPER: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r##"\b(?:department|order history|customer copy|checklist|inspection report|service record|test results?|functional check)\W*$"##, "i")
});
/// How the car came in, unless somebody was paid for it.
static TOWED_IN: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\btow(?:ed)?[- ]in\b"##, "i"));
const LIGHTS: &str = "(?:lights?|lamp|reminder|indicator|minder|oil life|monitor|interval)";
/// It says nothing beside other work: the wash and the test drive afterwards, and the light that says when.
static MINOR: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        format!(
            r"\breset(?:ting)?\b.*\b{LIGHTS}\b|\b{LIGHTS}\b.*\breset\b|^\W*(?:then )?(?:road|test)[ -]?(?:test(?:ed)?|dr[io]ve|driven)\b|^(?!.*\bstor(?:ed|age)\b).*\b(?:wash(?:ed)?|vacuum(?:ed)?)\b(?! (?:pump|motor|nozzle|jet|fluid|bottle|tank|reservoir|canister|hose|line|tube|leak|valve|solenoid|switch|sensor|booster|brake|advance|port|cap|fitting|connector|elbow|tee|pod|modulator|actuator|diaphragm|system|supply|harness)s?\b)"
        ),
        "i",
    )
});
/// Nor does the plug of the oil pan, or that the repair is done.
static MINOR_UNPAID: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\bdrain (?:plug|bolt)s?\b(?!.*\bthread)|^\W*(?:completed?|performed?|did|finished) (?:(?:the|all|this|requested|authorized|approved|necessary|needed|above) )+.*\b(?:repairs?|services?|work|maintenance)\b(?! (?:of|on|to) (?!(?:(?:the|this|your) )?(?:vehicle|car|truck|unit|customer|time|schedule|spec)))"##,
        "i",
    )
});
/// They name nothing that was worked on: 'Vehicle repaired'.
static SMALL: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^(?:[a-z]{1,2}|and|the|all|any|them|both|was|were|has|have|been|per|for|with|new|now|again|then|vehicle|car|truck|unit|customers?|repairs?|work|jobs?|services?|parts?|above|authorized|approved|needed|necessary|required|requested|complete|did|good|fine|proper(?:ly)?|operation|issues?|problems?|concerns?|codes?|reminder|stickers?|successful(?:ly)?|packages?|put|took|off|out|own|ones?|old|same|back)$"##,
        "i",
    )
});
static CLEANED: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:clean|wip|dress|dry|dri|polish|wax|shampoo)[a-z]*\b.*\b(?:windows?|glass|interior|exterior|inside|outside|wheels|rims|carpets?|mats|seats|windshield|mirrors?|tires|dash|body)\b|\btire (?:shine|dressing)\b"##,
        "i",
    )
});
fn names_nothing(text: &str) -> bool {
    re!(r#"[^a-z\d]+"#, "i")
        .split(text)
        .iter()
        .all(|word| word.is_empty() || SMALL.test(word) || re!(r#"[a-z]{2}ed$"#, "i").test(word) || STRONG.test(&shape_of(word)))
}

fn is_minor(one: &Told) -> bool {
    let text = &one.text;
    if !(MINOR.test(text) || (MINOR_UNPAID.test(text) && (one.item.price.unwrap_or_default() < WORTH_IT || names_nothing(text)))) {
        return false;
    }
    // 'Replaced gas cap and reset check engine light'
    re!(r#"[.,;:\t]\s+|\s(?:and|&|\+|then|-)\s"#, "i").split(text).iter().all(|c| {
        MINOR.test(c)
            || MINOR_UNPAID.test(c)
            || LOOK.test(c)
            || CLEANED.test(c)
            || names_nothing(c)
            || !(STRONG.test(&shape_of(c)) || mentions_deed(c) || moods_of(c).contains(&Mood::Done))
    })
}

/// 'Service call: jump start'
static CALLED: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^\W*(?:(?:service|road) call\s*[:,–-]\s*(?=[A-Za-z])|(?:warranty|insurance)(?: (?:repairs?|work|claim|job))?\s*[:,–-]\s*(?=[A-Za-z]+ed\b))"##,
        "i",
    )
});
/// 'Labor - brakes (Regular)' is the other half of the pads, and so is 'Brake labor'.
static LABOR_FOR: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^\W*(?:(?:install(?:ation)?|repair|replace(?:ment)?|shop|mechanical|service|r ?[&/+]? ?[ri]) )?labou?r\b[\s:,-]*(?:(?:for|on|to|the|front|rear|all) )*(?:(?:install|replace|fit|mount|repair)(?: (?:the|customer(?:['’]?s)?|supplied|above|new|your))*(?: (?:parts?|items?))?|brakes?|oil|tires?|battery|engine|suspension|steering|electrical|exhaust|cooling|a\/?c|general|shop|repairs?|services?|mechanical|hourly|misc)?\W*(?:\(.*?\)\W*)?(?:x ?\d+|\d+(?:\.\d+)? ?(?:hrs?|hours?)(?:\W.*)?)?$"##,
        "i",
    )
});
/// 'Labor to replace alternator'
static LABOR_BEFORE: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^\W*labou?r\b(?: (?:to|for|on)\b| ?[:,–-])? ?(?=[a-z]{3})"##, "i"));
static LABOR_BEHIND: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^\W*(?:(?:front|rear|all) )*(?:brakes?|brk|oil|tires?|battery|engine|suspension|steering|electrical|exhaust|cooling|a\/?c|general|shop|repairs?|services?|mechanical|hourly|install(?:ation)?) labou?r\W*$"##,
        "i",
    )
});
static TOWED: LazyLock<Re> = LazyLock::new(|| says(&["towed", "towing", "tow", "hook up", "hookup", "winch", "winched", "flatbed"]));
/// A part so big that everybody wants to know later when it was new.
static BIG: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"(?<![a-z])(?:(?:front|rear|left|right|upper|lower|inner|outer|upstream|downstream|both|driver|passenger|side|[lr][fr]|f[lr]|[lr]h|frt)[ ,/&-]+(?:and )?)*(?:thermostat|water pump|wheel cylinders?|brake (?:hoses?|lines?)|wheel studs?|idler pulleys?|u-?joints?|drive ?shaft|(?:coil|leaf) springs?|flex pipe|exhaust manifold|throttle body|oil pan|(?:rear )?main seal|axle seals?|cv (?:boots?|joints?)|trailing arms?|strut mounts?|(?:cam|crank)(?:shaft)?(?: position)? sensors?|(?:abs|wheel speed|map|tpms|tire pressure) sensors?|door lock actuators?|alternator|starter(?: motor)?|radiator(?: hoses?)?|heater core|(?:cylinder )?head gaskets?|struts?|shocks?(?: absorbers?)?|control arms?|ball joints?|tie rod(?: end)?s?|(?:sway|stabilizer) bar links?|wheel (?:bearings?|hubs?)(?: (?:and bearing )?assembl(?:y|ies))?|hub assembl(?:y|ies)|brake calipers?|calipers?|(?:cv )?axle(?: shaft)?s?|catalytic converters?|muffler|(?:oxygen|o2) sensors?|fuel pump|fuel injectors?|ignition coils?|power steering pump|(?<!(?:roof|bike|ladder|ski|cargo|luggage|kayak|truck|bed|storage) )(?:steering )?rack(?: and pinion)?|(?:a\/?c )?compressor|condenser|window regulator|windshield|(?:engine|motor|transmission) mounts?|(?:belt )?tensioner|valve cover gaskets?|blower motor|master cylinder|clutch(?: kit)?|(?:front |rear )?bumper(?: cover)?|fender|torque converter|transfer case|egr valve|purge valve|mass air ?flow sensor|heater hoses?|exhaust pipe|resonator|turbo(?:charger)?|12v socket|door handle)(?=\.?$| ?[,;(]| (?:with|w\/|and|&|incl|for|replac|instal|assembl|reman|new|oem|\d)|\s?[-–\t])"##,
        "i",
    )
});

#[derive(Serialize)]
pub struct Part {
    pub phrase: String,
    pub from: usize,
}

pub fn part_of(text: &str) -> Option<Part> {
    let lower = text.to_lowercase();
    let found = BIG.exec(&lower)?;
    // The pump of a timing belt kit belongs to the belt.
    let from = len(&lower[..found.start()]);
    (!names_part(slice(text, 0, Some(from as isize))))
        .then(|| Part { phrase: slice(text, from as isize, Some((from + len(found.all())) as isize)).to_owned(), from })
}

pub struct Work<'a> {
    pub told: &'a [Told],
    pub goods: &'a [Good],
    pub bought: &'a [Item],
    pub amounts: &'a [Amount],
    pub trade: Option<Trade>,
    pub shop: Option<&'a str>,
    pub has_labor: bool,
    pub is_tested: bool,
    pub is_offer: bool,
    pub has_jobs: bool,
}

pub fn others_of(work: Work) -> Vec<Said<String>> {
    let Work { told, goods, bought, amounts, trade, shop, has_labor, is_tested, is_offer, has_jobs } = work;
    let done: Vec<_> = told.iter().filter(|one| one.is == Meaning::Did).collect();
    if matches!(trade, Some(Trade::Wash | Trade::Tow)) {
        let all = if trade == Some(Trade::Wash) { washed_in(&done, bought, shop) } else { towed_in(told, amounts) };
        if !all.is_empty() {
            return all;
        }
    }
    // A machine or an inspector prints many words that sound like work.
    let own: Vec<_> = done
        .into_iter()
        .filter(|one| {
            !bought.contains(&one.item)
                && !is_shop(&one.text, shop)
                && (!is_tested || one.item.price.unwrap_or_default() != 0.)
                && !(is_offer && OPTION.test(&one.item.text))
        })
        .collect();
    let mut deeds: Vec<_> = own.iter().flat_map(|one| deeds_in(one, has_labor, is_offer)).collect();
    for deed in &mut deeds {
        deed.codes = codes_for(deed, told)
    }
    let put = if is_offer { vec![] } else { put_in(told) };
    if !is_offer && !is_tested {
        let billed = billed_in(&own, &deeds, !has_jobs && deeds.is_empty() && put.is_empty());
        deeds.extend(billed);
    }
    let all: Vec<_> = deeds.iter().chain(&put).collect();
    let mut all = without_doubles(without_stories(&all));
    all.retain(|d| !put.iter().any(|p| is_same(&p.text, &d.text)));
    all.extend(&put);
    let why = |deed: &Deed| WHY.test(&deed.text) && all.iter().any(|other| other.told.item == deed.told.item && !WHY.test(&other.text));
    let main: Vec<_> = all.iter().copied().filter(|d| !why(d) && (!is_minor(d.told) || (d.told.item.price.unwrap_or_default() > 0. && !has_jobs))).collect();
    let mut titles: Vec<_> = if !main.is_empty() || has_jobs { main } else { all }
        .into_iter()
        .map(|deed| {
            let one = deed.told;
            let mut value = deed.text.clone();
            let mut from = vec![];
            let pieces = pieces_of(&one.item, Some(one.from), Some(one.to));
            for piece in pieces {
                if !from.contains(&piece) {
                    from.push(piece)
                }
            }
            for code in &deed.codes {
                value.push_str(", ");
                value.push_str(code.text);
                for piece in pieces_of(&code.told.item, Some(code.from), Some(code.from + len(code.text))) {
                    if !from.contains(&piece) {
                        from.push(piece)
                    }
                }
            }
            let sure =
                !deed.is_guess && is_clear(&one.item, Some(one.from), Some(one.to)) && (one.zone != Some(Zone::Unclear) || one.moods.contains(&Mood::Done));
            (one.item.line.at, Said::new(value, from, sure))
        })
        .collect();
    if has_labor {
        titles.extend(goods.iter().filter_map(|g| fitted_by(g, told)))
    }
    if titles.is_empty() && !has_jobs && !is_offer && !is_tested {
        let only = only_work(&own, has_labor);
        if !only.is_empty() {
            return only;
        }
        if has_labor {
            return main_of(goods, told);
        }
    }
    titles.order_by_key(|(at, _)| *at);
    titles
        .into_iter()
        .map(|(_, mut said)| {
            if is_offer {
                said.value = re!(r#"^(.)(.*) replaced$"#).replace_by(&said.value, |m| format!("Replace {}{}", m.or(1).to_lowercase(), m.or(2))).into_owned()
            }
            said
        })
        .collect()
}

/// 'P0442', but not 'no P0442' or 'P0442 is gone'. The other letters also begin the numbers of parts.
static CODE: LazyLock<Re> =
    LazyLock::new(|| Re::new(r##"(?<!\b(?:no|not|without)\b[^,;]*)\bP[0-3][\dA-F]\d{2}\b(?![^,;]*(?:\b(?:no|not|never|gone)\b|n['’]t\b))"##, "gi"));
/// 'Diagnosis  95.00' says little without the code that was found, and that stands in the lines below, before the next price.
fn codes_for<'a>(deed: &Deed, told: &'a [Told]) -> Vec<Code<'a>> {
    if !DIAGNOSED.test(&shape_of(&deed.text)) || CODE.test(&deed.text) {
        return vec![];
    }
    let own = deed.told;
    let Some(start) = told.iter().position(|one| one == own) else { return vec![] };
    let mut seen = HashSet::new();
    let mut codes = vec![];
    for one in &told[start..] {
        if one.section != own.section || (one.item != own.item && one.item.price.is_some()) {
            break;
        }
        if one.is == Meaning::None {
            continue;
        }
        for found in CODE.all(&one.text) {
            let from = one.from + len(&one.text[..found.start()]);
            if seen.insert(found.all()) && is_clear(&one.item, Some(from), Some(from + len(found.all()))) {
                codes.push(Code { text: found.all(), told: one, from });
                if codes.len() == 3 {
                    return codes;
                }
            }
        }
    }
    codes
}

/// 'Headlights aimed.' isn't much, but it is all that the paper says about the work.
fn only_work(done: &[&Told], has_labor: bool) -> Vec<Said<String>> {
    let work = |one: &Told| {
        one.moods.contains(&Mood::Done)
            && one.item.price.unwrap_or_default() == 0.
            && re!(r#"[a-z]{3}.*[^a-z][a-z]{3}"#, "i").test(&one.text)
            && len(&one.text) < 120
            && (names_part(&one.text) || STRONG.test(&shape_of(&one.text)))
            && !is_no_work(&one.text)
            && !TOWED_IN.test(&one.text)
            && !re!(r#"^\W*[a-z]+ed (?:in|by|on|at|with|to|for|per|as)\b"#, "i").test(&one.text)
    };
    let deeds: Vec<_> = done.iter().filter(|one| work(one) && !is_minor(one)).map(|one| Deed::new(words_of(one), one, true)).collect();
    without_doubles(deeds.iter().collect())
        .into_iter()
        .map(|deed| {
            let one = deed.told;
            Said::new(
                deed.text.clone(),
                pieces_of(&one.item, Some(one.from), Some(one.to)),
                has_labor && one.zone != Some(Zone::Unclear) && is_clear(&one.item, Some(one.from), Some(one.to)),
            )
        })
        .collect()
}

/// What somebody has paid for, or has a line among the jobs of an order, although nothing in it is known: 'Backup camera  89.00'.
/// A line without a price only counts if the paper says nothing else about what was done.
fn billed_in<'a>(done: &[&'a Told], deeds: &[Deed], only: bool) -> Vec<Deed<'a>> {
    let known = |item: &Item| {
        are_tires(item) || deeds.iter().any(|d| &d.told.item == item) || done.iter().any(|one| &one.item == item && !mentions_in(&one.text).is_empty())
    };
    let billed = |item: &Item| {
        let price = item.price.unwrap_or_default();
        if price > 0. { item.is_charged == Some(true) || item.is_job == Some(true) } else { only && item.is_job == Some(true) && price == 0. }
    };
    done.iter()
        .enumerate()
        .filter_map(|(i, &one)| {
            let item = &one.item;
            let prev = i.checked_sub(1).map(|j| &done[j].item);
            if !billed(item)
                || prev == Some(item)
                || (item.is_below == Some(true) && item.amount.as_ref() == prev.and_then(|p| p.amount.as_ref()))
                || known(item)
                || is_no_work(&one.text)
                || !re!(r#"[a-z]{3}"#, "i").test(&one.text)
            {
                return None;
            }
            let mut deed = Deed::new(words_of(one), one, one.moods.contains(&Mood::Done));
            deed.is_guess = item.is_job != Some(true) && !deed.is_past && !STRONG.test(&shape_of(&one.text)) && !mentions_deed(&one.text);
            // 'Hood  450.00' and 'Nickel  500.00' are the words of a table that means something else.
            (!deed.is_guess || (re!(r#"[a-z]{3}.*[^a-z][a-z]{3}"#, "i").test(&deed.text) && !re!(r#"%"#).test(&deed.text))).then_some(deed)
        })
        .collect()
}

/// When the shop is open.
const HOURS_SOURCE: &str = r"\b\d{1,2}(?::\d\d)? ?[ap]m\b|\b(?:mon|tue|wed|thu|fri|sat|sun)(?:s|nes|rs|ur)?(?:day)?s?\b[ \d:-]*(?:[ap]m\b|to |-)";
pub static HOURS: LazyLock<Re> = LazyLock::new(|| Re::new(HOURS_SOURCE, "i"));

fn is_talk(part: &str) -> bool {
    NO_WORK.test(&shape_of(&SOUNDS_LIKE.replace(part, " ")))
}
/// 'Installed two new ones' and 'added a quart': of what?
static ONLY_THEM: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^\W*(?:(?:and|then|so|we|i|have|has|had)\s+)*[a-z]+(?:\s+(?:on|in|off|up|out))?\s+(?:it|them|both|all|these|those|(?:(?:an?|the|two|three|four|five|six|eight|\d)\s+)?(?:brand\s+)?new\s+ones?|(?:(?:an?|one|two|some|half\s+an?|\d[\d./]*)\s+)?(?:quarts?|qts?|gallons?|gal|pints?|oz))(?:\s+(?:on|in|off|up|out))?(?:\s+today)?\W*$"##,
        "i",
    )
});
fn is_no_work(text: &str) -> bool {
    let own = CALLED.replace(text, "");
    ONLY_THEM.test(text)
        || HOURS.test(text)
        || (is_talk(&own) && !is_for_disposal(&shape_of(&own)) && !is_work_beside(&own, is_talk))
        || SAYS_NOTHING.test(&shape_of(text))
        || PAPER.test(text)
        || LABOR_FOR.test(text)
        || LABOR_BEHIND.test(text)
}

/// 'Code P0133 stored. Installed new oxygen sensor.'
static WHY: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:codes?|dtcs?|[PBCU]\d{4})\b[^.;]{0,30}?\bstored\b"##, "i"));
fn is_shop(text: &str, shop: Option<&str>) -> bool {
    shop.is_some_and(|shop| letters_of(text) == letters_of(shop))
}
fn letters_of(text: &str) -> String {
    re!(r#"[^a-z]"#, "g").replace(&text.to_lowercase(), "").into_owned()
}

/// On an invoice with numbered jobs, the long sentence of the mechanic tells once more what the title of the job says.
fn without_stories<'a, 't>(deeds: &[&'a Deed<'t>]) -> Vec<&'a Deed<'t>> {
    let story = |d: &Deed| len(&d.told.text) > 60 && d.told.item.price.unwrap_or_default() == 0.;
    deeds
        .iter()
        .copied()
        .filter(|d| !story(d) || d.told.section == 0 || !deeds.iter().any(|other| other.told.section == d.told.section && !story(other)))
        .collect()
}

/// '12740011 ENGINE 1': dealers list what they have used with its number and how many, often without a price.
static USED: LazyLock<Re> =
    LazyLock::new(|| Re::new(r##"^\W*(?=[A-Z-]*\d)[A-Z\d-]{6,}\s+(?:\([A-Z](?:, ?[A-Z])*\)\s*)?(?:-\s*)?([A-Z][A-Z ]{3,30}?)\s+\d{1,3}\W*$"##, "i"));
static LARGE: LazyLock<Re> =
    LazyLock::new(|| Re::new(r##"^(?:engine|motor|transmission|transaxle|flywheel|clutch|differential|cylinder heads?|(?:short|long) block)$"##, "i"));

fn installed<'a>(story: &'a str, name: &str) -> Option<&'a str> {
    let verb = re!(r"\b(?:replaced?|install(?:ed)?)\s+", "i");
    let article = re!(r"^(?:the|an?|new|used|rebuilt|reman\w*)\s+", "i");
    let word = re!(r"^[a-z]+\s", "i");
    let end = re!(r"^(?=\W*$|\s*[,.;]|\s(?:and|with|while|when|for|due)\b)", "i");
    for found in verb.all(story) {
        let mut starts = vec![found.end()];
        let mut at = found.end();
        while let Some(m) = article.exec(&story[at..]) {
            at += m.end();
            starts.push(at)
        }
        for start in starts.into_iter().rev() {
            let mut at = start;
            for _ in 0..=2 {
                let to = at + name.len();
                if story.get(at..to).is_some_and(|s| s.eq_ignore_ascii_case(name)) && end.test(&story[to..]) {
                    return Some(&story[start..to]);
                }
                let Some(m) = word.exec(&story[at..]) else { break };
                at += m.end()
            }
        }
    }
    None
}

/// What the mechanic writes about replacing and the list of the parts names as well: 'REPLACE ENGINE' and '12740011 ENGINE 1'.
fn put_in(told: &[Told]) -> Vec<Deed<'_>> {
    let mut seen = HashSet::new();
    told.iter()
        .filter_map(|one| {
            let name = USED.exec(&one.text)?.get(1)?;
            let phrase =
                told.iter().filter(|other| other.section == one.section && other.is != Meaning::None).find_map(|other| installed(&other.text, name))?;
            if !(LARGE.test(phrase) || part_of(phrase).is_some()) {
                return None;
            }
            let text = format!("{} replaced", sentence_of(&sides_out(phrase)));
            seen.insert(text.clone()).then(|| Deed::new(text, one, true))
        })
        .collect()
}

/// 'Did the alternator', 'also new struts'
static IN_FRONT: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^(?:(?:also|and|plus|then|finally|did|had|got|after that)\s+)+(?:the\s+)?"##, "i"));
/// What a sentence tells beyond its jobs.
fn deeds_in(one: &Told, has_labor: bool, offer: bool) -> Vec<Deed<'_>> {
    let item = &one.item;
    let text = &one.text;
    let done = one.moods.contains(&Mood::Done);
    if one.zone == Some(Zone::Note) {
        if !mentions_in(text).is_empty() || is_only_tires(text) || names_pads(text) {
            return vec![];
        }
        let mut deed = Deed::new(sentence_of(&IN_FRONT.replace(&words_of(one), "")), one, false);
        deed.is_guess = !done;
        return vec![deed];
    }
    let shape = shape_of(text);
    let charged = item.price.unwrap_or_default() > 0.;
    if is_no_work(text) && (!DIAGNOSED.test(&shape) || LABOR_FOR.test(text) || LABOR_BEHIND.test(text)) {
        return vec![];
    }
    if are_tires(item) || (!charged && TOWED_IN.test(text)) {
        return vec![];
    }
    // Small print names a lot of work.
    if !charged && (offer || !done) && re!(r#"\s+"#).split(text).len() > 16 {
        return vec![];
    }
    let strong = STRONG.test(&shape) || SWAPPED.test(text);
    let named = names_part(text)
        || WHOLE.test(&shape)
        || DIAGNOSED.test(&shape)
        || DONE_TO.test(text)
        || (item.price == Some(0.) && !re!(r#"^\W*[a-z]+ed (?:in|by|on|at|with|to|for|per|as)\b"#, "i").test(text));
    let finding = one.moods.contains(&Mood::Bad) && !done && FOUND.test(text);
    let deed = if strong {
        charged || (named && (item.price == Some(0.) || done || one.zone == Some(Zone::Work)))
    } else {
        charged && !finding && (done || mentions_deed(text) || is_done_to(text) || (!has_labor && names_part(text)))
    };
    if !deed {
        return vec![];
    }
    let past = done || is_done_to(text);
    // Whoever paid for the work on a timing belt got one.
    let jobs: Vec<_> = mentions_in(text)
        .into_iter()
        .filter(|m| m.is_vague != Some(true) && (m.how != How::Named || (charged && !strong)) && !(DIAGNOSED.test(&shape) && m.job.ends_with("-check")))
        .collect();
    if jobs.is_empty() {
        return vec![Deed::new(words_of(one), one, past)];
    }
    // 'Replaced thermostat, flushed cooling system': the job tells the second half of it.
    let plain = re!(r#"\s*\([^)]*\)?"#, "g").replace(text, "");
    let plain = TODAY.replace(&plain, "");
    let clauses = clauses_in(&plain);
    let paid = |c: &str| charged && moods_of(c).contains(&Mood::Done) && ![&*TRIFLE, &*MINOR, &*MINOR_UNPAID, &*CLEANED, &*LOOK].iter().any(|r| r.test(c));
    // Pads come with their rotors, and new tires with the wheels they are mounted on.
    let part_of_it = |c: &str| {
        jobs.iter().any(|m| {
            (re!(r#"\b(?:rotors?|drums?)\b"#, "i").test(c) && m.job.ends_with("-pads")) || (WHEELS_ON.test(c) && re!(r#"tire|wheel|pads|brake"#).test(&m.job))
        })
    };
    clauses
        .iter()
        .filter(|c| mentions_in(c).is_empty())
        .filter_map(|clause| {
            let two = is_pair(clause);
            let named_here = names_part(clause);
            let new = (two || named_here) && is_replaced_in(&clauses, clause);
            let phrase = if !new {
                None
            } else if two {
                (!STRONG.test(&shape_of(clause))).then(|| clause.clone())
            } else {
                part_of(clause).map(|p| p.phrase)
            };
            if let Some(phrase) = phrase.filter(|p| !p.is_empty()) {
                return Some(Deed::new(format!("{} replaced", sentence_of(&sides_out(&sided(&phrase, text)))), one, past));
            }
            if names_no_thing(clause) {
                return None;
            }
            if !re!(r#"\S\s\S"#).test(clause)
                || ONLY_THEM.test(clause)
                || WHICH.test(clause)
                || (OF_FILTER.test(clause) && re!(r#"\bfilters?\W*$"#, "i").test(&plain[..plain.find(clause.as_str()).unwrap_or_default()]))
                || (!named_here && names_nothing(clause))
                || re!(r#"\b(?:filter|fluid|gasket|washer)\b"#, "i").test(clause)
                || MINOR.test(clause)
                || part_of_it(clause)
            {
                return None;
            }
            (STRONG.test(&shape_of(clause)) || paid(clause)).then(|| Deed::new(sentence_of(&sides_out(&BY_WHOM.replace(clause, ""))), one, past))
        })
        .collect()
}

/// 'Front pads, rotors and both calipers': all of it is in front.
fn sided(phrase: &str, text: &str) -> String {
    let (front, rear) = (re!(r#"\b(?:front|frt)\b"#, "i").test(text), re!(r#"\b(?:rear|rr)\b"#, "i").test(text));
    if re!(r#"caliper"#).test(phrase) && !re!(r#"front|rear|left|right"#).test(phrase) && front != rear {
        format!("{} {}", if front { "front" } else { "rear" }, re!(r#"^both "#).replace(phrase, ""))
    } else {
        phrase.to_owned()
    }
}

/// 'Brake pads, front installed' and 'Air filter, engine replaced': that is which of them, and nothing else that was done.
static WHICH: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^\W*(?:(?:all|both|each|new|front|rear|left|right|upper|lower|inner|outer|driver(?:['’]?s)?|passenger|sides?|set|pair|one|two|three|four|five|six|eight|[lr][fr]|fr|[lr]h|\d)\W+)+(?:[a-z]+ed|new|put (?:in|on))\W*$"##,
        "i",
    )
});
static OF_FILTER: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^\W*(?:engine|cabin|interior)\s+[a-z]+ed\W*$"##, "i"));
/// What belongs to every oil change and every set of tires.
static TRIFLE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:torqu|lug|greas|lub|fitting|terminal|clean|drain|fill|refill|bled|bleed|reset|relearn|clear|code|top(?:p?ed|ping)?\b|set\b|inflat|pressure|level|wip|dried|appl|sticker|records?\b|paper ?work|weight|valve stem|remov|dispos|discard|hub cap)"##,
        "i",
    )
});
static LOOK: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:inspect|check|test|verif|measur|look)"##, "i"));
/// '4 wheels mounted on rims'
static WHEELS_ON: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:re-?)?(?:install|mount|dismount|put on|took off)[a-z]*\b.*\b(?:tires|wheels|rims)\b(?! (?:bearing|stud|sensor|speed|lock))|\b(?:tires|wheels|rims)\b(?! (?:bearing|stud|sensor|speed|lock)).*\b(?:re-?)?(?:install|mount|dismount|put on|took off)"##,
        "i",
    )
});
/// 'Replace oil, inspect brakes, CV boots': the word before it counts, or else the next one, as in 'Thermostat and hoses replaced'.
fn is_replaced_in(all: &[String], clause: &str) -> bool {
    let Some(at) = all.iter().position(|c| c == clause) else { return false };
    let deed = |one: &String| {
        if REPLACED.test(&shape_of(one)) || SWAPPED.test(one) {
            Some(true)
        } else if LOOK.test(one) {
            Some(false)
        } else {
            None
        }
    };
    all[..=at].iter().rev().find_map(deed).or_else(|| all[at..].iter().find_map(deed)).unwrap_or(false)
}
/// Three offers for the same thing, and only one of them can come true.
static OPTION: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^\W*(?:good|better|best|option ?(?:\d|[a-c]))(?![a-z\d])"##, "i"));

/// Codes and numbers before a deed: 'A  ', '47882 ', 'Labor: '.
static CODE_BEFORE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^(?:prep (?:service|dispose)\s+(?=\S+\s+\S)|(?:[A-K]|\d{1,2}[.)]|#\d{3,7}|\d{3}|(?=[A-Z\d-]*\d)[A-Z\d-]{4,}|[•*·»>-])(?:\s*:)?\s+|(?:service call|road call|labor|labour|parts?|correction|resolution|repairs?|work|note|service|done)(?:\s*:\s*| *\t\s*))+(?=[A-Za-z&/]{2})"##,
        "i",
    )
});
/// 'Tech also replaced the gasket'
static BY_WHOM: LazyLock<Re> =
    LazyLock::new(|| Re::new(r##"^(?:the )?(?:tech(?:nician)?s?|mechanic|we|i)\s+(?:(?:has|have|then|also)\s+)*(?=[a-z]+ed\b)"##, "i"));
/// 'TECH(S):677', the hours behind a deed, and a remark that ends in the next line.
static AFTER: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r##"\s*(?:\t.*|\([^)]*|(?<=[A-Z)]{3})\s\d{6,}|\bw\/? ?svc\b|\btech(?:\(s\))?:?\s*\S+|,?\s+\d+(?:\.\d+)?\s*(?:hrs?|hours?)\.?)$"##, "i")
});
/// Of no use in a log, where each entry has its day.
static TODAY: LazyLock<Re> = LazyLock::new(|| Re::new(r##",?\s+today(?=\W*$)"##, "i"));

/// The words of a sentence without the numbers around it.
fn words_of(one: &Told) -> String {
    let item = &one.item;
    let main = &item.main;
    // Of a row of a table, only the description counts.
    let own = if main.from >= one.from && main.to <= one.to && one.text.contains('\t') {
        slice(&item.text, main.from as isize, Some(main.to as isize))
    } else {
        &one.text
    };
    let plain = without_talk(own, is_talk);
    let plain = NOTE_OF.replace(&plain, "");
    let plain = LABOR_BEFORE.replace(&plain, "");
    let plain = re!(r#"^[A-Z]{2}(?:\/[A-Z]{2})?\s?-\s?(?=[A-Z][a-z])"#).replace(&plain, "");
    let plain = CODE_BEFORE.replace(&plain, "");
    let plain = BY_WHOM.replace(&plain, "");
    let plain = TODAY.replace(&plain, "");
    let plain = AFTER.replace(&plain, "");
    let plain = re!(r#"\t"#, "g").replace(&plain, ", ");
    sentence_of(&sides_out(&re!(r#"[\s.,;:-]+$"#).replace(&shortened(&plain), "")))
}

/// The first thing a long sentence says is enough for a title.
fn shortened(text: &str) -> String {
    let first = first_sentence(text);
    if len(&first) <= 80 {
        return first.to_owned();
    }
    let end = re!(r#"[,;]\s|\s[-–—]\s|\s(?:and|while|because|due to|according to|so that)\s"#, "gi")
        .all(&first)
        .map(|m| len(&first[..m.start()]))
        .filter(|&at| at > 20 && at <= 80)
        .last();
    if let Some(end) = end {
        slice(&first, 0, Some(end as isize)).to_owned()
    } else {
        format!("{} …", re!(r#"\s+\S*$"#).replace(slice(&first, 0, Some(78)), ""))
    }
}

/// Many shops name a job when it comes in, and once more when it is done. What was wrong may have the most words, but the repair counts.
fn without_doubles<'a, 't>(deeds: Vec<&'a Deed<'t>>) -> Vec<&'a Deed<'t>> {
    let mut kept: Vec<&Deed> = vec![];
    for deed in deeds {
        let Some(other) = kept.iter_mut().find(|other| is_same(&deed.text, &other.text)) else {
            kept.push(deed);
            continue;
        };
        let repair = is_repair(&deed.text);
        let better = if repair != is_repair(&other.text) {
            repair
        } else {
            (deed.is_past && !other.is_past) || (deed.is_past == other.is_past && content_of(&deed.text).words.len() > content_of(&other.text).words.len())
        };
        if better {
            *other = deed
        }
    }
    kept
}

/// Clips and rags aren't what a visit was about.
const WORTH_IT: f64 = 15.;

/// Somebody was paid for working on the car, and what was bought is all that the paper says about it: 'Seat belt retractor  210.00', 'Labor  90.00'.
fn main_of(goods: &[Good], told: &[Told]) -> Vec<Said<String>> {
    let price = |g: &Good| g.item.price.unwrap_or_default();
    let least = goods.iter().map(|g| price(g) / 4.).fold(WORTH_IT, f64::max);
    let mut main: Vec<_> = goods.iter().filter(|g| price(g) >= least && is_clear(&g.item, None, None)).collect();
    main.order_by(|a, b| price(b).total_cmp(&price(a)));
    main.truncate(3);
    told.iter()
        .enumerate()
        .filter_map(|(index, one)| {
            let good = main.iter().find(|g| g.item == one.item)?;
            (index == 0 || one.item != told[index - 1].item)
                .then(|| Said::new(good.name.clone(), pieces_of(&one.item, Some(one.from), Some(one.to)), one.item.is_charged == Some(true)))
        })
        .collect()
}

/// A thermostat on the bill of somebody who worked on the car is in the car now.
fn fitted_by(good: &Good, told: &[Told]) -> Option<(usize, Said<String>)> {
    let item = &good.item;
    let part = part_of(&good.text);
    // 'Roof rack installed  310.00'
    if part.is_none()
        && let Some(one) = told.iter().find(|one| &one.item == item && re!(r#"\binstalled\b"#, "i").test(&one.text))
        && item.price.unwrap_or_default() >= WORTH_IT
        && mentions_in(&one.text).is_empty()
        && !is_minor(one)
    {
        return Some((item.line.at, Said::new(words_of(one), pieces_of(item, Some(one.from), Some(one.to)), is_clear(item, Some(one.from), Some(one.to)))));
    }
    let part = part?;
    if part.from > 12 || is_pair(&good.text) {
        return None;
    }
    let words = content_of(&part.phrase).words;
    if told.iter().any(|one| {
        &one.item != item && one.is == Meaning::Did && {
            let own = content_of(&one.text);
            words.iter().all(|word| own.words.contains(word))
        }
    }) {
        return None;
    }
    let mut name = part.phrase;
    if good.count > 1. && !re!(r#"s$"#, "i").test(&name) {
        name.push('s')
    }
    Some((item.line.at, Said::new(format!("{} replaced", sentence_of(&sides_out(&name))), pieces_of(item, None, None), legibility_of(item, None, None) > 0.7)))
}

fn washed_in(done: &[&Told], bought: &[Item], shop: Option<&str>) -> Vec<Said<String>> {
    let paid = done.iter().filter(|one| one.item.price.unwrap_or_default() > 0. && !bought.contains(&one.item) && !is_shop(&one.text, shop));
    if paid.clone().any(|one| STRONG.test(&shape_of(&one.text))) {
        return vec![];
    }
    paid.take(1)
        .map(|one| {
            Said::new(
                format!("Car wash, {}", name_of(one.text.split('\t').next().unwrap_or_default())),
                pieces_of(&one.item, Some(one.from), Some(one.to)),
                is_clear(&one.item, Some(one.from), Some(one.to)),
            )
        })
        .collect()
}

/// Where a car was towed from is nobody's business, but how far may matter.
fn towed_in(told: &[Told], amounts: &[Amount]) -> Vec<Said<String>> {
    let tow = told.iter().find(|one| one.is != Meaning::None && TOWED.test(&shape_of(&one.text)));
    // 'Hook up fee  85.00'
    let fee = if tow.is_some() { None } else { amounts.iter().find(|a| a.kind == Kind::Fee && TOWED.test(&shape_of(&a.label))) };
    if tow.is_none() && fee.is_none() {
        return vec![];
    }
    let far = told.iter().find_map(|one| Some((one, re!(r#"(?<![\d.])(\d{1,3}(?:\.\d)?) ?(?:mi|miles?)\b"#, "i").exec(&one.text)?)));
    let value = far.as_ref().map_or_else(|| "Towed".to_owned(), |(_, m)| format!("Towed {} mi", m.or(1)));
    let mut from = fee.map_or_else(Vec::new, |f| pieces_at(&f.place));
    let mut sure = fee.is_none_or(|f| legibility(&f.place) > 0.7);
    for one in tow.into_iter().chain(far.map(|(one, _)| one)) {
        from.extend(pieces_of(&one.item, None, None));
        sure &= legibility_of(&one.item, None, None) > 0.7;
    }
    vec![Said::new(value, from, sure)]
}

bridge! {
    "partOf" => |given| or_undefined(part_of(&given.get::<String>(0)?)),
    "othersOf" => |given| {
        let p: Paper = given.get(0)?;
        say(others_of(Work {
            told: &p.told,
            goods: &p.goods,
            bought: &p.bought.items,
            amounts: &p.amounts,
            trade: p.trade,
            shop: p.shop.as_deref(),
            has_labor: p.has_labor,
            is_tested: p.is_tested,
            is_offer: p.is_offer,
            has_jobs: p.has_jobs,
        }))
    },
    "STRONG" => |_given| say(serde_json::json!({"$regex":[says_source(STRONG_WORDS,false,false),""]})),
    "HOURS" => |_given| say(serde_json::json!({"$regex":[HOURS_SOURCE,"i"]})),
}

#[cfg(test)]
mod tests {
    use super::installed;
    #[test]
    fn finds_the_part_behind_a_deed() {
        assert_eq!(installed("Replaced the used engine while here.", "ENGINE"), Some("engine"));
        assert_eq!(installed("Install a rear door motor, test.", "MOTOR"), Some("rear door motor"));
        assert_eq!(installed("Replaced engine mount", "engine"), None);
    }
}
