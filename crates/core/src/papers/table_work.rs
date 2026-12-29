use super::{
    job_words::{Deed, Mention, mentions_in},
    table_pairs::spelled_out,
    table_title::{as_done, is_more, names_thing, upper},
    visit_words::plain_of,
};
use crate::js::{
    Re,
    text::{byte_at, len, slice, trim, trim_start},
};
use crate::sort::InOrder;
use indexmap::IndexSet;
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;

/// What somebody wrote about a visit, or about the car.
#[skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Told {
    pub jobs: Vec<String>,
    /// Work that no job stands for, in the words of the file.
    pub title: Option<String>,
    /// All of its words, if they say more than the jobs and the title.
    pub text: Option<String>,
}

/// After these words nothing was done yet, up to the end of the sentence. An AC that is 'not cold' is another matter.
static NOT_YET: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:needs?|needed|should|recommend\w*|rec['’]?d|suggest\w*|advis\w+|next|due|soon|quot\w+|estimate[ds]?|declin\w+|did ?n['’]?t|did not|was ?n['’]?t|not(?! (?:cold|cool|hot|warm|heat|work|charg|hold|start|open|clos|lock|turn|blow|run|shift|latch|seal|light|spin)\w*)|never|will|going to|have to|want(?:s|ed)? to|plan(?:s|ned|ning)? (?:to|for|on)|to[- ]?do|later|appointment|pending|postpone\w*|skipped|remind\w*|upcoming|coming up|consider|look into|keep an eye|price[ds]? for|(?:open|outstanding|unrepaired) (?:safety )?recalls?|recalls? (?:(?:was|were|has been|have been|is|are) )?(?:issued|announced|open|outstanding|notice|letter))\b(?! (?:day|time|morning)\b)",
        "i",
    )
});
/// These only say that something has to be done, or was bought, if no word about work stands next to them.
static ONLY_SEEN: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:bought|purchased|order(?:ed)?|picked up|worn|wearing|getting low|low|bad|weak|dead|died|dying|leak(?:s|ing|ed)?|broke(?:n)?|crack(?:s|ed)?|nois[ey]\w*|squeal\w*|squeak\w*|grind\w*|rattl\w*|\d+ ?(?:mm|\/ ?32\w*|%)|light (?:is |came |went |was )?on|failed)\b",
        "i",
    )
});
static DEED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:re-?plac\w*|r ?& ?r|(?:re-?)?install\w*|chang\w*|chg\w*|put|mount(?:ed|ing)?|swapp?\w*|fix\w*|repair\w*|rebuil\w*|new|add(?:ed)?|clean\w*|flush\w*|rotat\w*|balanc\w*|align\w*|patch\w*|plugged|did|done|perform\w*|complet\w*|renew\w*|adjust\w*|topp?\w* (?:off|up)|refill\w*|fill(?:ed)?|weld\w*|paint\w*|wash\w*|wax\w*|detail\w*|greas\w*|lub\w*|charg\w*|re-?charg\w*|reset|updat\w*|remov\w*|tighten\w*|upgrad\w*|inspect\w*|check\w*|test\w*|tow\w*|jump\w*|resurfac\w*|turned|bled|drain\w*|serviced?|tun\w*)\b",
        "i",
    )
});
/// Deeds that are worth a title of their own.
static STRONG: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:replac\w*|r ?& ?r|install\w*|repair\w*|rebuil\w*|fixed|resurfac\w*|weld\w*|patch\w*)\b", "i"));
/// What happens to cars and what they are made of. 'Engine' and 'transmission' aren't here, because people also write down how their car is built.
static WORKED_ON: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:alternator|starter|(?:water|fuel|oil|vacuum) pump|thermostat|radiator|hoses?|struts?|shocks?|control arms?|ball joints?|tie rods?|axles?|cv|(?:wheel )?bearings?|hubs?|calipers?|rotors?|dis[ck]s?|drums?|sensors?|catalytic|converter|muffler|exhaust|compressor|condenser|window|regulator|door|mirror|windshield|glass|radio|stereo|speakers?|camera|fuses?|relay|tensioner|pulley|gaskets?|valves?|injectors?|coils?|clutch|mounts?|bushings?|links?|seats?|carpet|paint|dent|scratch|tint|hitch|rack|mats?|bumper|fender|hood|trunk|spring|wires?|cap|seal|manifold|turbo|tune[- ]?up|service|\d+k|dash|headliner|antenna|horn|lock|key|flat|tow|car wash|suspension|steering|module|motor|solenoid|line|tank|pan|plugs?|brakes?|tires?|wheels?|belts?|filters?|fluids?|battery|lights?|bulbs?|wipers?|ac|a\/c)\b",
        "i",
    )
});
static LINES: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\s*[\n;•]+\s*", "g"));
/// A period also ends short forms such as 'approx.' and 'trans.', and then no new sentence begins.
static SENTENCES: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"(?<!\b(?:approx|appx|qts?|no|vs|inc|co|ft|lbs?|st|ave|dr|mi|gal|trans|eng|frt|rr|lf|rf|lr|incl?|misc|assy|repl|chg|sync?|synth|mr|mrs|jr))[.!?]+(?:\s+|$)|\s*[\n;•]+\s*",
        "gi",
    )
});
/// 'Inspect and adjust all fluid levels' is one thing.
static PARTS: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\s*(?:[+|·]|,(?!(?<=\d,)\d{3}\b)|(?<!\br ?)&(?! ?[ri]\b))\s*|\s+\/\s*|\s*\/\s+|(?<!(?:^|[,;] )(?:inspect|check|clean|remove|test|drain|adjust|lube|lubricate)(?:e?d)?|\b(?:left|right|front|rear|inner|outer|upper|lower))\s+(?:and|with|w\/|plus|also|then)\s+(?:also\s+)?|\s+[-–—]+\s+|:\s+",
        "gi",
    )
});
static LOOKED: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:check\w*|chk\w*|inspect\w*|look\w*|ok(?:ay)?|good|fine)\b", "i"));
static TESTED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\btested (?:ok(?:ay)?|good|fine)\b", "gi"));
/// 'Replaced front brake pads and rotors': the first word goes for both.
static FOR_ALL: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^(?:replaced?|installe?d?|changed?|new|fix(?:ed)?|repair(?:ed)?|clean(?:ed)?|check(?:ed)?|inspect(?:ed)?)\b", "i")
});
static AT_END: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:replaced|installed|changed|fixed|repaired|cleaned|checked|inspected|tested|flushed|lubricated|greased|serviced|adjusted|tightened|resurfaced|removed|topp?ed (?:off|up)|(?:(?:all|are|is|were|was|looks?|looked) )*(?:ok(?:ay)?|good|fine))\W*$",
        "i",
    )
});
/// 'Fuel filter housing' and 'battery tray' are other parts than the filter and the battery.
static OTHER_PART: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^ (?:belt )?(?:(?:level|pressure|temperature|wear|warning|idler) )?(?:belts?|reservoir|tank|housing|cover|tensioner|pulley|idler|hold[- ]?down|box|tray|bracket|cables?|terminals?|sensors?|switch|pump|hoses?|lines?|cap|lights?|gauge|cooler|pan|gasket|seals?|tubes?|boots?|wires?|coils?|sockets?|clamps?|lid|case|door|motor|arms?|linkage|actuator|tender|charger|maintainer|carrier|jack|chains?)\b",
        "i",
    )
});
/// 'Battery charged' and 'gapped the plugs' are about the old ones.
static STILL_OLD: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:charg(?:ed|ing)|jump(?:ed|(?:ing|[- ]?start\w*))?|on (?:a |the )?charger|(?:dis|re)-?connect\w*|removed|relocated|moved|secured|tightened|looked at|returned|refund\w*|sold|recycled|stored|dried|delivered|shipped|arrived|painted|polished|restored|aimed|gapped|torqued)\b",
        "i",
    )
});
static NEW_ONE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\bnew (?:ones?|set|pair)\b|\breplacements?\b", "i"));
/// 'The drain plug is getting rounded off' tells how something is, and not what was done.
static IS_SO: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"\b(?:is|are|was|were|seems?|looks?|feels?|has|have)\b(?! (?:been |being )?(?:\w+ed|rebuilt|done|new)\b)", "i")
});
static ONLY_DONE: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:(?:was|were|has been|and) )*(?:replaced|repaired|fixed|rebuilt|installed)$", "i"));
static TROUBLE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:noise|noisy|squeal\w*|squeak\w*|grind(?:s|ing)|rattl(?:e|es|ing)|clunk\w*|knock\w*|vibrat\w*|shak(?:e|es|ing|y)|leak(?:s|ing)?|smell\w*|smok(?:e|es|ing)|stall(?:s|ed|ing)?|overheat\w*|misfir\w*|(?:check engine|warning|oil|abs|airbag|tpms|battery|brake) (?:light|lamp)|cel|mil|won['’]?t start|would ?n['’]?t start|no start|hard to start|died|dead|flat tire|pulls? to|rough idle|(?:not|blow(?:s|ing)) (?:cold|cool(?:ing)?|warm|hot|working|charging)|stopped working|broke(?:n)?|cracked)\b",
        "i",
    )
});
/// A 'dash cam' has nothing to do with the engine, and a door that was aligned nothing with the wheels.
static NOT_MEANT: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:dash|back-?up|rear|trail|reverse)[ -]?cams?\b|\b(?:tpms |tire pressure )?(?:tpms|sensors?|alarm|trailer|mower|jump ?(?:pack|box|starter)) batter(?:y|ies)\b|(?<=(?<!\d[ -]?)\b(?:doors?|hood|trunk|(?:tail|lift) ?gate|bumpers?|fenders?|panels?|head ?(?:lights?|lamps?))(?: (?:assembly|lid|panels?|cover))? )align\w*|\balign(?:ed|ing)?(?= (?:(?:the|a|both|all|front|rear|left|right|driver['’]?s?|passenger|side) ){0,4}(?:doors?|hood|trunk|(?:tail|lift) ?gate|bumpers?|fenders?|panels?|head ?(?:lights?|lamps?))\b)",
        "gi",
    )
});

/// What says enough in a list of work, although it could be anything on a receipt.
fn listed_as(part: &str) -> Option<&'static str> {
    [(re!(r"^(?:(?:\d+|all|new|changed|replaced) )*plugs$", "i"),"spark-plugs"),
(re!(r"^(?:(?:new|set of|all) )*(?:4|four|2|two|a pair of) (?:new )?tires$|^(?:(?:a|new|used|full|complete|first|second|third|another|next|2nd|3rd) )*(?:set|pair) of (?:(?:4|four|new|used) )*tires$|^(?:new )?tires \W*(?:x ?|all |set of )?(?:4|four|2|two)\)?$", "i"),"new-tires"),
(re!(r"^(?:(?:changed|flushed|new) )?(?:power )?steering (?:fluid|flush)(?: (?:flush|exchange|change|service))?$", "i"),"steering-fluid"),
(re!(r"^(?:passed )?(?:(?:state|annual|yearly) )?(?:emissions?|smog)(?: (?:test|testing|check|inspection|certificate|passed|ok))*$", "i"),"inspection"),
(re!(r"^(?:(?:vehicle|car|state|safety|annual|official) )*(?:test|inspection|smog|emissions?|mot|e-?check)(?: (?:test|check|inspection))? (?:history|results?|records?|log)$", "i"),"inspection"),
(re!(r"^(?:(?:new|renewed|annual|yearly|car|auto|vehicle|paid) )*(?:(?:license )?(?:tags?|tabs|plates?|renewal)|registration|dmv)(?: (?:renewal|renewed|fees?|sticker|tags?|tabs|paid|registration))*$", "i"),"registration"),
(re!(r"^(?:(?:new|state|vehicle|car|duplicate|certificate of) )*title(?: (?:\([^)]*\)|issued|updated|transfer(?:red)?|event|or|and|&|registration|renewed|fees?|reported|recorded|paid|corrected))*$", "i"),"registration"),
(re!(r"^(?:(?:car|auto|vehicle|paid) )*insurance\b", "i"),"insurance"),
(re!(r"^(?:swap(?:ped)?|switch(?:ed)?|put|chang(?:e|ed)|mount(?:ed)?)(?: (?:on|to|the|back|over|out|in))* (?:winters?|summers?|snows?|all[- ]seasons?)(?: (?:tires|wheels|set|on|off))*$|^(?:(?:seasonal|winter|summer|snow) )*(?:tires?|wheels?) (?:swap(?:ped)?|change[- ]?over)$", "i"),"tire-swap"),
(re!(r"^(?:(?:new|fan|accessory) )*belts?$", "i"),"drive-belt"),
(re!(r"^(?:(?:my|car|new) )*tires? (?:log|history|sets?|purchases?|records?|list|tracker)$", "i"),"new-tires"),
(re!(r"^(?:(?:tire|air) )?pressures? (?:(?:was|were|is) )?(?:set|adjusted|corrected|topped)\b", "i"),"tire-pressure"),].into_iter().find(|(is,_)|is.test(part)).map(|(_,job)|job)
}
/// Words that every job has in it, or that say nothing about the car.
const SMALL: &[&str] = &[
    "we",
    "a",
    "an",
    "the",
    "and",
    "&",
    "with",
    "w",
    "of",
    "on",
    "in",
    "at",
    "to",
    "for",
    "from",
    "by",
    "my",
    "it",
    "its",
    "was",
    "were",
    "is",
    "are",
    "been",
    "had",
    "has",
    "have",
    "did",
    "do",
    "done",
    "also",
    "as",
    "per",
    "all",
    "both",
    "each",
    "set",
    "pair",
    "new",
    "old",
    "x",
    "n",
    "out",
    "off",
    "up",
    "only",
    "just",
    "some",
    "more",
    "again",
    "complete",
    "completed",
    "performed",
    "perform",
    "maintenance",
    "maint",
    "job",
    "jobs",
    "work",
    "stuff",
    "thing",
    "things",
    "regular",
    "routine",
    "scheduled",
    "preventive",
    "preventative",
    "pm",
    "standard",
    "basic",
    "normal",
    "myself",
    "diy",
];
const PLAIN: &[&str] = &[
    "replace",
    "exchange",
    "flush",
    "drain",
    "fill",
    "bleed",
    "service",
    "check",
    "clean",
    "repair",
    "set",
    "rotate",
    "balance",
    "align",
    "mount",
    "swap",
    "grease",
    "lube",
    "renew",
    "update",
    "top",
    "topoff",
    "add",
    "put",
    "remove",
    "rnr",
    "oil",
    "filter",
    "engine",
    "motor",
    "air",
    "cabin",
    "pollen",
    "element",
    "brake",
    "pad",
    "shoe",
    "lining",
    "disc",
    "disk",
    "wheel",
    "tire",
    "fluid",
    "coolant",
    "antifreeze",
    "cooling",
    "system",
    "radiator",
    "transmission",
    "automatic",
    "blade",
    "wiper",
    "belt",
    "serpentine",
    "drive",
    "accessory",
    "timing",
    "battery",
    "bulb",
    "light",
    "head",
    "tail",
    "plug",
    "spark",
    "differential",
    "axle",
    "axles",
    "transfer",
    "case",
    "power",
    "steering",
    "throttle",
    "body",
    "key",
    "fob",
    "registration",
    "license",
    "plate",
    "state",
    "inspection",
    "mot",
    "emission",
    "smog",
    "insurance",
    "policy",
    "renewal",
    "recall",
    "campaign",
    "software",
    "program",
    "washer",
    "windshield",
    "windscreen",
    "ac",
    "recharge",
    "charge",
    "refrigerant",
    "hinge",
    "latch",
    "hood",
    "door",
    "underbody",
    "alignment",
    "rotation",
    "balancing",
    "install",
    "multi",
    "point",
    "vehicle",
    "courtesy",
    "season",
    "seasonal",
    "warranty",
    "lof",
    "break",
];

#[derive(Clone, Copy)]
struct Part<'a> {
    text: &'a str,
    from: usize,
    to: usize,
}
fn split<'a>(words: &'a str, at: &Re, base: usize) -> Vec<Part<'a>> {
    let mut parts = vec![];
    let mut from = 0;
    let mut units = base;
    for (start, end) in at.all(words).map(|m| (m.start(), m.end())).chain([(words.len(), words.len())]) {
        let raw = &words[from..start];
        let trimmed = trim_start(raw);
        let text = trim(trimmed);
        if !text.is_empty() {
            let from = units + len(&raw[..raw.len() - trimmed.len()]);
            parts.push(Part { text, from, to: from + len(text) });
        }
        units += len(&words[from..end]);
        from = end
    }
    parts
}
/// 'Oil/filter' are two things, but 'Engine computer/module' is one.
fn sides_of(part: Part<'_>) -> Vec<Part<'_>> {
    let sides = split(part.text, re!(r"(?<=[a-z]{3})\/(?=[a-z]{3})(?!modules?\b)", "gi"), part.from);
    if sides.len() > 1 && (sides.iter().any(|p| listed_as(p.text).is_some()) || !mentions_in(part.text).is_empty()) { sides } else { vec![part] }
}
/// The sentences of a text, each with its parts: 'Oil change', 'new wipers'.
fn sentences_of(words: &str) -> Vec<Vec<Part<'_>>> {
    split(words, &SENTENCES, 0).into_iter().map(|p| split(p.text, &PARTS, p.from).into_iter().flat_map(sides_of).collect()).collect()
}
/// Where a text says what wasn't done: 'Shop recommended new tires, brake flush.'
fn not_done_in(words: &str) -> impl Fn(usize, usize) -> bool + use<> {
    let mut spans = vec![];
    for parts in sentences_of(words) {
        let first = parts.iter().position(|p| NOT_YET.test(p.text));
        for (i, p) in parts.iter().enumerate() {
            if first.is_some_and(|at| i >= at && !(i > at && re!(r"\b(?:did|done|replaced|installed|changed|rotated|fixed)\b", "i").test(p.text)))
                || (ONLY_SEEN.test(p.text) && !DEED.test(p.text))
            {
                spans.push((p.from, p.to))
            }
        }
    }
    move |from, to| spans.iter().any(|&(a, b)| from < b && to > a)
}
/// A period behind a short form keeps its word from being understood: 'trans. fluid'.
fn plainly(words: &str) -> String {
    let plain = re!(r"(?<=\b[a-z]{2,6})\.(?= \w)", "gi").replace_by(words, |m| {
        let at = len(&words[..m.start()]);
        if split(words, &SENTENCES, 0).iter().any(|p| p.from > at && !re!(r"\w").test(slice(words, at as isize + 1, Some(p.from as isize)))) {
            "."
        } else {
            " "
        }
    });
    let plain = NOT_MEANT.replace_by(&plain, |m| "_".repeat(len(m.all())));
    re!(r"(?<=\b(?:pads?|dis[ck]s?|rotors?|shoes?|linings?|filters?|fluid|plugs?|belts?|wipers?|blades?)\b[^.;]*)\brenewed\b", "gi")
        .replace(&plain, "changed")
        .into_owned()
}

struct Found {
    job: String,
    from: usize,
    to: usize,
}
fn is_in(p: &Part<'_>, found: &[Found]) -> bool {
    found.iter().any(|one| one.from < p.to && one.to > p.from)
}

/// The word that says what was done to a part of a sentence, if it stands before or after another one: 'Checked battery and belts', 'Belts, hoses and fluids checked'.
fn shared_by<'a>(words: &str, parts: &[Part<'a>], index: usize) -> (&'a str, &'a str) {
    let says = |p: &Part| DEED.test(p.text) || LOOKED.test(p.text);
    if says(&parts[index]) {
        return ("", "");
    }
    let first = parts[..index].iter().rfind(|p| says(p)).and_then(|p| FOR_ALL.exec(p.text)).map_or("", |m| m.all());
    if LOOKED.test(first) {
        return (first, "");
    }
    let Some(last) = (index + 1..parts.len()).find(|&i| says(&parts[i])) else { return ("", "") };
    let (before, end) = (parts[last - 1], parts[last]);
    // In a list that has only commas, each thing can stand for itself: 'Oil, wipers replaced'. But then nobody should count what may only have been looked at.
    let joined =
        re!(r"^\s*(?:and|&|\/)\s*$", "i").test(slice(words, before.to as isize, Some(end.from as isize))) || LOOKED.test(&TESTED.replace(end.text, ""));
    ("", if joined { AT_END.exec(end.text).map_or("", |m| m.all()) } else { "" })
}
/// The jobs in a line, without those that only its words sound like.
fn meant_in(line: &str) -> Vec<Mention> {
    let sentences = sentences_of(line);
    mentions_in(line)
        .into_iter()
        .filter(|one| {
            if one.job != "air-conditioning" && OTHER_PART.test(slice(line, one.to as isize, None)) {
                return false;
            }
            let overlaps = |p: &Part| p.from < one.to && p.to > one.from;
            let parts = sentences.iter().find(|some| some.iter().any(overlaps)).map_or(&[][..], Vec::as_slice);
            one.how != Deed::Named
                || one.job == "tire-swap"
                || parts.iter().any(|p| NEW_ONE.test(p.text))
                || !parts.iter().any(|p| overlaps(p) && STILL_OLD.test(p.text))
        })
        .collect()
}
/// 'Belts and hoses checked': nobody has replaced them.
fn is_left(job: &str, deed: &str) -> bool {
    matches!(job, "spark-plugs" | "drive-belt" | "new-tires") && !deed.is_empty() && !re!("replaced|installed|changed|fixed|repaired|serviced", "i").test(deed)
}
/// The jobs in a text and where they stand, whether they were done or not.
fn found_in(words: &str) -> Vec<Found> {
    let mut listed = vec![];
    for parts in sentences_of(words) {
        for (i, p) in parts.iter().enumerate() {
            if let Some(job) = listed_as(p.text) {
                let (a, b) = shared_by(words, &parts, i);
                if !is_left(job, &format!("{a}{b}")) {
                    listed.push(Found { job: job.into(), from: p.from, to: p.to })
                }
            }
        }
    }
    // What was done in one line says nothing about the next one.
    let mut others = vec![];
    for line in split(&plainly(words), &LINES, 0) {
        let text = line.text;
        let mut shared = vec![];
        for parts in sentences_of(text) {
            for (i, p) in parts.iter().enumerate() {
                if shared_by(text, &parts, i) != ("", "") {
                    shared.push(*p)
                }
            }
        }
        let mut found: Vec<_> = meant_in(text)
            .into_iter()
            .filter(|one| one.how != Deed::Named || !shared.iter().any(|p| p.from < one.to && p.to > one.from))
            .map(|m| Found { job: m.job.clone(), from: m.from, to: m.to })
            .collect();
        found.extend(alone_in(text, &found));
        for mut one in found {
            one.from += line.from;
            one.to += line.from;
            if !listed.iter().any(|p| p.from < one.to && p.to > one.from) {
                others.push(one)
            }
        }
    }
    listed.extend(others);
    listed.order_by_key(|f| f.from);
    listed
}
/// What stands in a list all by itself, as the oil does in 'Oil, battery tested ok' and 'Oil + rotation'.
fn alone_in(line: &str, found: &[Found]) -> Vec<Found> {
    let mut more = vec![];
    for parts in sentences_of(line) {
        let end = parts.iter().rposition(|p| names_thing(p.text) || is_in(p, found)).map_or(0, |i| i + 1);
        // 'Transfer case and differentials, drain and fill'
        let after = &parts[end..];
        let deeds = if !after.is_empty() && after.iter().all(|p| DEED.test(p.text)) {
            after.iter().map(|p| p.text).collect::<Vec<_>>().join(" and ")
        } else {
            String::new()
        };
        let looked = parts.iter().any(|p| LOOKED.test(&TESTED.replace(p.text, "")));
        for (i, p) in parts.iter().take(if deeds.is_empty() { end.saturating_sub(1) } else { end }).enumerate() {
            let (before, after) = if deeds.is_empty() { shared_by(line, &parts, i) } else { ("", deeds.as_str()) };
            if is_in(p, found) || (before.is_empty() && after.is_empty() && looked) {
                continue;
            }
            more.extend(meant_in(trim(&format!("{before} {} {after}", p.text))).into_iter().map(|m| Found { job: m.job.clone(), from: p.from, to: p.to }))
        }
    }
    more
}

/// What a cell or a line about work says. Its words are kept if they say more than the jobs.
pub fn work_in(words: &str) -> Told {
    let said = trim(words);
    let whole = spelled_out(said);
    let not_done = not_done_in(&whole);
    let found: Vec<_> = found_in(&whole).into_iter().filter(|one| !not_done(one.from, one.to)).collect();
    let jobs: Vec<_> = found.iter().map(|one| one.job.clone()).collect::<IndexSet<_>>().into_iter().collect();
    if jobs.is_empty() {
        let t = titled(said);
        return Told { jobs, title: t.title, text: t.text };
    }
    let sentences = sentences_of(&whole);
    // 'Service and MOT', but not 'Service: new oil'
    let service = |p: &Part| {
        re!("^(?:(?:full|major|minor|annual|yearly|interim|big|small) )?service$", "i").test(p.text)
            && whole.as_bytes().get(byte_at(&whole, p.to)) != Some(&b':')
    };
    let mut more = vec![];
    let mut included = vec![];
    for parts in &sentences {
        let beside = parts.iter().any(|p| is_in(p, &found));
        let deed = parts.first().filter(|p| is_in(p, &found)).and_then(|p| FOR_ALL.exec(p.text)).map_or("", |m| m.all());
        for (i, p) in parts.iter().enumerate() {
            if is_in(p, &found)
                || not_done(p.from, p.to)
                || NEW_ONE.test(p.text)
                || !(service(p) || (!is_small(p.text) && !is_trouble(p.text) && !IS_SO.test(p.text) && is_more(p.text, &jobs, beside)))
            {
                continue;
            }
            let next = parts.get(i + 1).map_or("", |p| p.text);
            let thing = re!("^(?:(?:and|then|also|they|we|i|had|got) )+", "i").replace(p.text, "");
            let is_both = DEED.test(&thing) && is_bare_deed(next);
            let (before, after) = shared_by(&whole, parts, i);
            let front = if !before.is_empty() || !after.is_empty() || DEED.test(&thing) { before } else { deed };
            let both = if ONLY_DONE.test(next) {
                format!("{thing} - {next}")
            } else if is_both {
                format!("{thing} and {next}")
            } else {
                trim(&format!("{front} {thing} {after}")).to_owned()
            };
            included.push(p.from);
            if is_both {
                included.push(parts[i + 1].from)
            }
            more.push(as_done(&both));
        }
    }
    let (title, cut) = fitting(more);
    let told = sentences.iter().flatten().all(|p| included.contains(&p.from) || if is_in(p, &found) { is_plain(p.text, &jobs) } else { is_small(p.text) });
    Told { jobs, title: (!title.is_empty()).then(|| upper(&title)), text: (!told || cut).then(|| said.into()) }
}

/// As much of a list as a title has room for, and whether something is missing in it.
fn fitting(things: impl IntoIterator<Item = String>) -> (String, bool) {
    let mut title = String::new();
    for thing in things {
        let longer = if title.is_empty() { thing } else { format!("{title}, {thing}") };
        if len(&longer) > 120 {
            return (title, true);
        }
        title = longer
    }
    (title, false)
}
pub fn is_work(text: &str) -> bool {
    DEED.test(text) || WORKED_ON.test(text)
}
/// 'Mounted' or 'Done' don't tell what it was.
pub fn is_bare_deed(text: &str) -> bool {
    DEED.test(text)&&is_small(&re!(r"\b(?:re-?plac\w*|r ?& ?r|(?:re-?)?install\w*|chang\w*|chg\w*|put|mount(?:ed|ing)?|swapp?\w*|fix\w*|repair\w*|rebuil\w*|new|add(?:ed)?|clean\w*|flush\w*|rotat\w*|balanc\w*|align\w*|patch\w*|plugged|did|done|perform\w*|complet\w*|renew\w*|adjust\w*|topp?\w* (?:off|up)|refill\w*|fill(?:ed)?|weld\w*|paint\w*|wash\w*|wax\w*|detail\w*|greas\w*|lub\w*|charg\w*|re-?charg\w*|reset|updat\w*|remov\w*|tighten\w*|upgrad\w*|inspect\w*|check\w*|test\w*|tow\w*|jump\w*|resurfac\w*|turned|bled|drain\w*|serviced?|tun\w*)\b", "gi").replace(text," "))
}
/// 'and complete service'
fn is_small(text: &str) -> bool {
    re!(r"[a-z&]+|\d+", "g").all(&text.to_lowercase()).all(|m| SMALL.contains(&m.all()) || re!("^(?:service|vehicle)$").test(&plain_of(m.all()).text))
}
/// Whether a part only says what the jobs say anyway.
fn is_plain(text: &str, jobs: &[String]) -> bool {
    let words = text.to_lowercase();
    let words = re!(r"\ba\/c\b", "g").replace(&words, "ac");
    let words = re!(r"\b(?:4|four)[- ](?=wheel align)", "g").replace(&words, "");
    let sided = jobs.iter().any(|j| matches!(j.as_str(), "front-pads" | "rear-pads"));
    let fuel = jobs.iter().any(|j| j == "fuel-filter");
    // 'Winter tires on' also says which ones are on now.
    let seasons = [re!(r"\b(?:winters?|snows?)\b", "i"), re!(r"\b(?:summers?|seasons?)\b", "i")];
    let swap = seasons.iter().all(|one| one.test(text));
    re!(r"[a-z&]+|\d+", "g").all(&words).all(|m| {
        let word = m.all();
        let plain = plain_of(word);
        SMALL.contains(&word)
            || plain.text.split(' ').all(|one| PLAIN.contains(&one))
            || (sided && matches!(plain.text.as_str(), "front" | "rear"))
            || (fuel && plain.text == "fuel")
            || (swap && seasons.iter().any(|one| one.test(word)))
    })
}

#[skip_serializing_none]
#[derive(Clone, Debug, Default, Serialize)]
pub struct Title {
    pub title: Option<String>,
    pub text: Option<String>,
}
/// The words themselves are the title. A long story only lends its first words, and a list those that say what was done.
pub fn titled(words: &str) -> Title {
    let all: Vec<_> = split(words, &LINES, 0).into_iter().map(|p| p.text).collect();
    // 'Vehicle serviced' stands above what was done.
    let telling: Vec<_> = all.iter().copied().filter(|line| !is_small(line)).collect();
    let lines = if telling.is_empty() { all } else { telling };
    let title = lines.join(", ");
    if title.is_empty() {
        return Title::default();
    }
    let sentences = split(words, &SENTENCES, 0);
    let done: Vec<_> =
        sentences.iter().filter(|p| lines.len() > 1 && STRONG.test(p.text) && names_thing(p.text) && !NOT_YET.test(p.text)).map(|p| as_done(p.text)).collect();
    let fewer = done.len() < sentences.len();
    let (short, cut) = fitting(done);
    if !short.is_empty() && (cut || fewer) {
        return Title { title: Some(short), text: Some(words.into()) };
    }
    if len(&title) <= 120 {
        let named = as_done(&title);
        let text = (len(&named) + 3 < len(&title) && !re!("^r ?& ?r", "i").test(&title)).then(|| words.into());
        return Title { title: Some(named), text };
    }
    let start = sentences.first().map_or("", |p| p.text);
    let (first, _) = if lines.len() > 1 { fitting(lines.into_iter().map(as_done)) } else { fitting([start.into()]) };
    let first = if first.is_empty() { format!("{}…", re!(r"\W*\s\S*$").replace(slice(start, 0, Some(118)), "")) } else { first };
    Title { title: Some(upper(&first)), text: Some(words.into()) }
}
/// Whether nothing was done, because it is only wanted, planned or recommended.
pub fn is_wish(words: &str) -> bool {
    let not_done = not_done_in(words);
    let open = |parts: &Vec<Part>| parts.iter().any(|p| NOT_YET.test(p.text)) && parts.iter().all(|p| not_done(p.from, p.to));
    let sentences = sentences_of(words);
    sentences.iter().any(open) && sentences.iter().all(|parts| open(parts) || !parts.iter().any(|p| is_work(p.text)))
}
/// What somebody noticed about the car, without a word about what was done.
pub fn is_trouble(words: &str) -> bool {
    TROUBLE.test(words) && !DEED.test(&re!(r"\b(?:new|charging|check) (?=noise|light|engine)", "gi").replace(words, ""))
}
bridge! {
    "workIn" => |given| say(work_in(&given.get::<String>(0)?)),
    "isWork" => |given| say(is_work(&given.get::<String>(0)?)),
    "isBareDeed" => |given| say(is_bare_deed(&given.get::<String>(0)?)),
    "titled" => |given| say(titled(&given.get::<String>(0)?)),
    "isWish" => |given| say(is_wish(&given.get::<String>(0)?)),
    "isTrouble" => |given| say(is_trouble(&given.get::<String>(0)?)),
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn job_lends_a_short_title() {
        let words = "Vehicle serviced; R&R rear shocks; brought in early";
        let title = titled(words);
        assert_eq!(title.title.as_deref(), Some("Rear shocks replaced"));
        assert_eq!(title.text.as_deref(), Some(words));
    }
}
