//! What was bought or built in: its name, its number and how much of it.

use super::{
    job_words::{Deed, mentions_in, names_part},
    paper::Said,
    visit_headings::Zone,
    visit_items::{Item, NOTE_OF, are_tires, is_clear, is_start, legibility_of, pieces_of},
    visit_kind::{has_food, is_for_car},
    visit_lines::{Cell, Line, says, shape_of},
    visit_money::{Amount, Kind},
    visit_moods::{SOUNDS_LIKE, ahead_of, is_done_to},
    visit_others::{HOURS, STRONG, part_of},
    visit_private::is_private,
    visit_text::{axles_out, sentence_of},
    visit_told::{Meaning, Told, first_sentence, mentions_deed},
};
use crate::{
    js::{
        Re,
        num::{Num, number},
        text::{len, lower_first, slice, trim},
    },
    same::Same,
};
use indexmap::{IndexMap, IndexSet};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

pub type Good = Same<GoodOnPaper>;
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct GoodOnPaper {
    pub item: Item,
    /// 'Oil filter'
    pub name: String,
    /// 'Oil filter PF61', or 'Oil 5W-30 12345616, 5 qt'.
    pub text: String,
    /// How many of them, 1 if the paper doesn't tell.
    pub count: f64,
}

/// They stand among the goods and have a price, but nobody can put them into a car.
static NO_GOODS: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "fee",
        "fees",
        "disposal",
        "recycling",
        "supplies",
        "supply",
        "tax",
        "freight",
        "shipping",
        "handling",
        "delivery",
        "discount",
        "coupon",
        "savings",
        "save",
        "core charge",
        "core return",
        "core deposit",
        "core exchange",
        "protection plan",
        "plan",
        "certificate",
        "labor",
        "labour",
        "tip for",
        "driver tip",
        "deposit",
        "service call",
        "trip charge",
        "road service",
        "hazard",
        "hazardous",
        "waste",
        "environmental",
        "surcharge",
        "gift card",
        "donation",
        "bag fee",
        "paper bag",
        "plastic bag",
        "shopping bag",
        "points",
        "deal",
        "promo",
        "rebate",
        "subtotal",
        "total",
        "installation",
        "install",
        "storage",
        "hotel",
        "insurance",
        "deductible",
        "customer",
        "inspection",
        "diagnosis",
        "diagnostic",
        "survey",
        "win",
        "sweepstakes",
        "feedback",
    ])
});
fn is_fee(text: &str) -> bool {
    NO_GOODS.test(&shape_of(&SOUNDS_LIKE.replace(text, " ")))
}
static NO_THING: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^\W*(?:tips?|gratuity)\W*$|^\W*[a-z]+(?: [a-z]+){0,3} (?:was|were)\b|\breset\b(?! tool)|\b(?:check engine|service engine|warning) lights?\W+(?:is )?on\b|\bflat (?:rear |front )?tires?\b|\b(?:undercoating|rust ?proofing)\b(?!.*\b(?:spray|can|aerosol|oz|gal)\b)|\b(?:alignment|rotation|rotate|balancing)\b(?!.*\b(?:kit|bolts?|cam|shims?|weights?)\b)|^\W*(?:good|better|best|option ?(?:\d|[a-c]))\t|\b(?:apple pa|google pa|visa|master ?card|amex)|^\W*(?:core(?! (?:plug|support))|cause|complaint|concern|correction|reason|note)\b|\d ?%? off\b|\boff any\b|\b\d{1,2}:\d\d\b|\b\d\d[A-Z]{3}\d\d\b|\bwash(?! ?(?:er|fluid|mitt|brush|soap|sponge|bucket|concentrate))\b|^\W*(?:(?:front|rear|all|4|four)[ -](?:wheel )?)?brakes?\W*$|\bdtc\b|\bcodes?\b\W*[pbcu]\d{4}\b|^\W*perform\b|\b(?:list|unit|net|sale) price\b|^(?!.*\bw(?:ith\b|\/)).*\bholes?\W*$|^(?!.*\b(?:gau?ge|pump|inflator|compressor|hose)\b).*\b\d{1,2} ?psi\b|\b\d{1,2} ?\/ ?32\b|\bpads?\b.*\b\d{1,2} ?mm\b"##,
        "i",
    )
});
/// 'Road hazard warranty' was bought, but 'Alternator, lifetime warranty' is an alternator.
static COVER: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:extended|hazard|plan|protection|certificate|replacement)\b"##, "i"));
/// What comes behind the name of a thing and isn't about it.
static TAIL: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"(?:, up to \d.*|,? while (?:it|we|they|the)\b.*|\s*(?:[,;(-]\s*)?(?:\d[\d,]* ?-?(?:miles?|mi|months?|mo|years?|yrs?)\s)?(?:(?:limited|lifetime|treadwear|life)\s)*(?:warranty|warr?)\b.*|\s*(?:\d+ ?@.*|\bincl\.?|\bw\/? ?svc|\binstalled))$"##,
        "i",
    )
});

/// The number of a part, be it as short as '41-101': it has digits, and it isn't only an amount, a range like '26-50' and '50-100' or the long number under a bar code.
static NUMBER: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^(?=[^\t]*\d)(?!\d{1,2}W-?\d\d[A-Z]?$)(?!\d{1,3}(?:\.\d+|-\d{1,2})?$)(?!\d+0-\d+0$)(?!\d{9,}$)[A-Z\d][A-Z\d./-]*(?: [A-Z\d][A-Z\d-]*){0,2}$"##,
        "",
    )
});
/// The number under a bar code only means something to the store.
static BAR_CODE: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(?<![\w-])\d{9,14}(?![\w-])"##, "g"));
/// 'Engine air filter BA-1883'
static NUMBER_INSIDE: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(?<![\w-])(?=[A-Z-]*\d)(?!\d{1,2}W-?\d\d)[A-Z]{1,5}-?\d[A-Z\d-]{2,}(?![\w-])"##, ""));
/// '1 94109-14000 WASHER, DRAIN PLUG': whoever counts a number like this has it on a shelf.
static COUNTED: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^\d{1,3}(?:\.\d+)?\s+(?=[A-Z\d-]*\d)(?:[A-Z\d]+(?:-[A-Z\d]+)+|[A-Z\d]{6,})\s+\S"##, ""));
/// '40871-9010 - GREASE, BRAKE 1': its number, its name and how many of it.
static COUNTED_LAST: LazyLock<Re> =
    LazyLock::new(|| Re::new(r##"^(?=[A-Z-]*\d)(?:[A-Z\d]+(?:-[A-Z\d]+)+|\d{5,8}) +(?:- +)?[A-Z][A-Z ,/&.-]*[A-Z] (\d{1,3})(?=\t| *$)"##, ""));
/// '04711-T50-A90ZZ' is what a maker calls a part, also if the word beside it is 'Repl'.
static FULL_NUMBER: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(?<![\w-])(?=[A-Z-]*\d)[A-Z\d]{4,6}-[A-Z\d]{2,4}-[A-Z\d]{2,6}(?![\w-])"##, ""));
/// Beside the labor stand the parts, but also work that has no deed in its name.
static UNNAMED: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "set up",
        "setup",
        "off track",
        "get ready",
        "maintenance",
        "tune up",
        "package",
        "special",
        "topped",
        "done",
        "work",
        "job",
        "program",
        "visit",
        "coating",
        "interior",
        "exterior",
        "electrical",
        "mechanical",
        "sales tax",
    ])
});
/// What a mechanic takes from the shelf, also by the pack: 'Shop towel 6PK', 'RTV black, 3 oz'. 'Grease' alone is a thing, 'grease the hinges' isn't.
static SMALL: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^\W*(?:[a-z-]+ ){0,2}(?:grease|anti-?seize|(?:brake|parts|carb(?:uretor)?|contact|glass|engine) clean(?:er)?|thread ?lock(?:er)?|loctite|rtv|silicone|sealant|sealer|gasket maker|adhesive|rags?|towels?|(?:zip|cable|wire) ties?|fasteners?|clips?|screws?|bolts?|nuts?|rivets?|washers?|o-?rings?|clamps?|tape|solder|heat ?shrink|connectors?|gloves|penetrating oil|penetrant|lubricant)(?:[\s,(]+(?:[^\s,(\d]*\d[^\s,(]*|pk|packs?|ct|count|pcs?|pieces?|box|each|ea|fl|oz|ml|tube|can|bottle|roll|bag|black|clear|blue|red|white|gr[ae]y|small|medium|large))*\W*$"##,
        "i",
    )
});
fn is_small(name: &str) -> bool {
    SMALL.test(name)
        && !re!(r#"^\W*(?:re-?)?(?:torque|tighten|check|replace|install|secure)\b"#, "i").test(name)
        && !mentions_deed(&re!(r#"grease"#, "i").replace(name, ""))
}
/// 'Service kit' and 'patch/plug combo' only sound like work, but 'set to 35 psi' and 'toe set' are some.
static KIT: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:kit|combo|pack|(?<!\btoe )set(?! (?:to|at|on|off|up|tires?)\b))\b"##, "i"));
/// 'Windshield replaced  389.00' and 'Installed new sensor  205.00'. A rebuilt alternator is a thing.
static DONE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^\W*(?:we )?(?:installed|fitted|mounted|removed)\s|\b(?:replaced|repaired|changed|resealed|serviced|adjusted|cleaned|fixed|patched|plugged|painted|welded|machined|resurfaced|programmed|calibrated|diagnosed|tested|inspected|performed|completed)\b"##,
        "i",
    )
});
static VISCOSITY: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(\d{1,2})W ?-? ?(\d{2})\b"##, "i"));

const UNIT: &str = r"(?:qts?|quarts?|gal(?:lons?)?|lbs?|liters?|ltr|pts?|pints?)";
fn unit_of(word: &str) -> &'static str {
    if re!(r#"^l(?:iters?|tr)$"#, "i").test(word) {
        return "L";
    }
    match word.as_bytes().first().map(u8::to_ascii_lowercase) {
        Some(b'q') => "qt",
        Some(b'g') => "gal",
        Some(b'l') => "lb",
        _ => "pt",
    }
}

/// How often it was sold: the number that makes the price of one the price of all, the one before '@' and 'ea', or one that stands alone.
fn count_of(item: &Item, lines: &[Line], amounts: &[Amount]) -> Option<f64> {
    let near = lines.get(item.line.at..).unwrap_or_default();
    let near = &near[..near.len().min(if item.is_below == Some(true) { 4 } else { 1 })];
    let own: Vec<_> = amounts.iter().filter(|a| a.value > 0. && near.contains(&a.line)).map(|a| a.value).collect();
    let total = item.price.unwrap_or_default();
    let mut numbers = near.iter().flat_map(|line| {
        re!(r#"(?<![\w.,/-])(\d{1,3}(?:\.\d{1,2})?)(?= *(?:\t|$|@|ea\b|x\b|qts?\b|gal\b|lbs?\b|pcs?\b| [A-Z\d-]{4,}))"#, "gi")
            .all(&line.digits)
            .map(|m| number(m.or(1)))
    });
    let proven = numbers.find(|&n| n > 0. && n != total && own.iter().any(|p| (p * n - total).abs() < 0.006 * n.max(1.)));
    if proven.is_some() {
        return proven;
    }
    let written = near
        .iter()
        .find_map(|line| re!(r#"(?:^|\t| )(\d{1,2}) ?(?:@|x (?=\$?\d)|ea\b)"#, "i").exec(&line.digits)?.get(1))
        .or_else(|| count_below(&item.line, lines));
    let first = || re!(r#"^(\d{1,2}(?:\.\d)?)(?:\t| (?=[A-Z\d-]*\d[A-Z\d-]*\s))"#).exec(slice(&item.line.digits, 0, Some(24)))?.get(1);
    let alone = || {
        item.line
            .digits
            .split('\t')
            .skip(1)
            .filter(|cell| re!(r#"^ *\d{1,2}(?:\.\d{1,2})? *$"#).test(cell) && number(cell) > 0. && !own.contains(&number(cell)))
            .last()
    };
    written.or_else(alone).or_else(first).map(number).filter(|&n| n != 0. && !n.is_nan())
}

/// A number below 'QTY' says how many, also if it is written like a price: '5.00'.
fn count_below<'a>(line: &'a Line, lines: &[Line]) -> Option<&'a str> {
    let is_count = |cell: &Cell| re!(r#"^\W*(?:qty|quantity|quan)\W*$"#, "i").test(&cell.text);
    let column =
        lines.get(line.at.saturating_sub(30)..line.at)?.iter().rev().filter(|l| l.page == line.page).find_map(|l| l.cells.iter().find(|c| is_count(c)))?;
    let cell = line
        .cells
        .iter()
        .find(|c| re!(r#"^ *\d{1,2}(?:\.\d{1,2})? *$"#).test(&c.text) && number(&c.text) > 0. && c.left < column.right && c.right > column.left)?;
    Some(&cell.text)
}

/// 'FILTER, OIL' is what catalogs say.
fn turned(text: &str) -> String {
    re!(r#"^([A-Za-z/]+(?: [A-Za-z/]+)?)\.?, ?((?!set\b|pair\b|each\b|new\b|kit\b|black\b|oem\b)[A-Za-z/&-]+(?: [A-Za-z/&-]+)?)$"#, "i")
        .replace_by(text, |m| {
            let thing = m.or(1);
            format!("{} {}", m.or(2), if re!(r#"[a-z]"#).test(thing) { lower_first(thing) } else { thing.to_owned() })
        })
        .into_owned()
}

static LONG: LazyLock<[(&Re, &str); 12]> = LazyLock::new(|| {
    [
        (re!(r#"\b(?:fltr|flter|filt)\b"#, "i"), "filter"),
        (re!(r#"\bbatt\b"#, "i"), "battery"),
        (re!(r#"\bbrk\b"#, "i"), "brake"),
        (re!(r#"\bwash fluid\b"#, "i"), "washer fluid"),
        (re!(r#"\b(?:assy|asy|asm)\b\.?"#, "i"), "assembly"),
        (re!(r#"\bfrt\b"#, "i"), "front"),
        (re!(r#"\bwhl\b"#, "i"), "wheel"),
        (re!(r#"\brr(?= (?:brake|disc|drum|axle|wiper)\b)"#, "i"), "rear"),
        (re!(r#"\bdrv(?= belt)"#, "i"), "drive"),
        (re!(r#"\bdrv\b"#, "i"), "driver side"),
        (re!(r#"\bpass\b"#, "i"), "passenger side"),
        (re!(r#"\bw\/ ?(?=[a-z])"#, "i"), "with "),
    ]
});
static LONG_OIL: LazyLock<[(&Re, &str); 3]> =
    LazyLock::new(|| [(re!(r#"\bhm\b"#, "i"), "high mileage"), (re!(r#"\bsyn\b"#, "i"), "synthetic"), (re!(r#"\bconv\b"#, "i"), "conventional")]);

/// The words of a receipt as somebody would write them down.
fn tidy(name: &str) -> String {
    let axles = axles_out(name);
    let spaced = re!(r#"(?<=[a-z]),(?=[a-z])"#, "gi").replace(&axles, ", ");
    let oil = re!(r#"^(\d{1,2}(?:\.\d+)?)[^\w.]{0,3}q(?:ts?|uarts?)\.? (?:of )?(.+)$"#, "i")
        .replace_by(&spaced, |m| format!("{}{}, {} qt", if re!(r#"[a-z]{3}"#, "i").test(m.or(2)) { "" } else { "Oil " }, m.or(2), m.or(1)));
    let sentence = sentence_of(&turned(&oil));
    let grade = re!(r"\b(\d{1,2})W ?-? ?(\d{2})\b", "gi").replace(&sentence, "$1W-$2");
    let mut text = re!(r#"[,\s]+(\d{1,2}(?:\.\d+)?) ?q(?:ts?|uarts?)?$"#, "i").replace(&grade, ", $1 qt").into_owned();
    let oil = if VISCOSITY.test(&text) { &LONG_OIL[..] } else { &[] };
    for (short, long) in LONG.iter().chain(oil) {
        if let std::borrow::Cow::Owned(replaced) = short.replace(&text, long) {
            text = replaced
        }
    }
    sentence_of(&text)
}

/// '8 (S)LIFTER' and '1 CLUTCH', but not '12 VOLT BATTERY'
static HOW_MANY: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^(\d{1,3}) ?(?:\([A-Z](?:, ?[A-Z])*\) ?-? ?(?=[A-Z])|(?=[A-ZÀ-Ý]{3})(?!(?:AMP|MIN|VOLT|INCH|YEAR|YR|MONTH|MILE|PACK|PIECE|FEET|FOOT|WATT|COUNT|GAL|LIT|POINT|WAY|PIN|SPEED|CYL|QT|QUART|PSI)S?))"##,
        "",
    )
});

/// A code in front of several lines says what they belong to, and isn't the number of one thing.
fn is_shared(code: &str, lines: &[Line]) -> bool {
    lines.iter().filter(|l| l.text.starts_with(code)).nth(1).is_some()
}

static UNIT_END: LazyLock<Re> = LazyLock::new(|| Re::new(format!(r"[, ]+(?:per |by the )?({UNIT})\.?$"), "i"));
static UNIT_START: LazyLock<Re> = LazyLock::new(|| Re::new(format!(r"^({UNIT})\.? (?:of )?(?=\S)"), "i"));

fn main_text(item: &Item) -> &str {
    slice(&item.text, item.main.from as isize, Some(item.main.to as isize))
}

fn good_of(item: &Item, lines: &[Line], amounts: &[Amount]) -> Good {
    let main = main_text(item);
    let many = HOW_MANY.exec(main);
    let last = COUNTED_LAST.exec(main).and_then(|m| m.get(1));
    let count = count_of(item, lines, amounts).unwrap_or_else(|| number(many.as_ref().and_then(|m| m.get(1)).or(last).unwrap_or("1")));
    let first = BAR_CODE.replace(main.split('\t').next().unwrap_or_default(), " ");
    let start = first_sentence(trim(&re!(r" {2,}", "g").replace(&first, " ")));
    let name = re!(r"^N\/C (?=\S)", "i").replace(&start, "");
    let name = if let Some(m) = many {
        slice(&name, len(m.all()) as isize, None).to_owned()
    } else {
        re!(r#"^(?:\d{1,3} (?:of|x)\b:? ?|\d{1,3}(?:\.\d+)? (?!QT|QUART)(?=[A-Z\d-]*[A-Z\d]{3})|[•*·-] ?)"#).replace(&name, "").into_owned()
    };
    // 'FILTER 1.640' has the group of the maker behind its name.
    let name = if last.is_some() { re!(r#"\s\d{1,3}$"#).replace(&name, "") } else { name.into() };
    let name = re!(r#"[\s,;-]*\bpart ?(?:#|no\b\.?|number\b)\s*:?\s*(?=[A-Z\d])"#, "i").replace(&name, " ");
    let mut name = re!(r#"(?<=[A-Z]{3}) \d{1,2}\.\d{3}$"#).replace(&name, "").into_owned();
    let short = if is_fee(&name) { ahead_of(&name, is_fee).filter(|s| !s.is_empty()) } else { None };
    let short = TAIL.replace(short.as_deref().unwrap_or(&name), "");
    let short = TAIL.replace(&short, "");
    let short = re!(r" x ?\d{1,3}$", "i").replace(&short, "");
    let short = re!(r"[\s,;:-]+$").replace(&short, "");
    if !short.is_empty() {
        name = short.into_owned()
    }
    // '15400-PLM-A02 FILTER, OIL' stands in one column.
    let ahead = re!(r#"^(?!\d{1,2}W-)((?=\S*\d)[A-Z\d]+(?:-[A-Z\d]+)+|\d{5,8}) (?:- )?(?=[A-Z]{2}[A-Z\d]|[A-Z]-[A-Z]{2}|\d{1,2}W)"#)
        .exec(&name)
        .and_then(|m| m.get(1))
        .map(str::to_owned);
    if let Some(code) = &ahead {
        name = re!(r#"^[\s-]+"#).replace(&name[code.len()..], "").into_owned()
    }
    // 'Gear oil 75W-140, qt', or '5' in one column and 'qts 5W30' in the next
    let unit = UNIT_END.exec(&name).or_else(|| UNIT_START.exec(&name)).filter(|m| !re!(r#"(?<!\d{1,2}W ?-? ?\d)\d$"#, "i").test(&name[..m.start()]));
    let measured = unit.as_ref().map(|m| unit_of(m.or(1)));
    if let Some(m) = unit {
        name = if m.start() > 0 { re!(r#"[\s-]+$"#).replace(&name[..m.start()], "").into_owned() } else { name[m.end()..].to_owned() }
    }
    if re!(r#"^\d{1,2}W ?-? ?\d\d$"#, "i").test(&name) {
        name = format!("Oil {name}")
    }
    let code = ahead.as_deref().or_else(|| {
        item.text.split('\t').map(trim).enumerate().find_map(|(i, cell)| {
            (cell != name && NUMBER.test(cell) && !is_private(cell) && !name.contains(cell) && !cell.contains(&name) && !(i == 0 && is_shared(cell, lines)))
                .then_some(cell)
        })
    });
    let much = if let Some(unit) = measured {
        format!(", {} {unit}", Num(count))
    } else if count > 1. {
        format!(", {}", Num(count))
    } else {
        String::new()
    };
    let name = tidy(&name);
    let text = format!("{name}{}{much}", code.map_or_else(String::new, |n| format!(" {n}")));
    GoodOnPaper { item: item.clone(), count, name, text }.into()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Bought {
    items: Vec<Item>,
    told: Vec<Told>,
    zones: Zones,
    lines: Vec<Line>,
    amounts: Vec<Amount>,
    /// Everything a store sells is a good. On the bill of a workshop it needs to stand among the parts, or to have a number and no work in it.
    is_store: bool,
    /// A store that has also worked on the car: 'Wiper blades  24.99, installed free'.
    is_fitted: bool,
}
#[derive(Deserialize)]
struct Zones {
    #[serde(rename = "$map")]
    pairs: Vec<(Item, Zone)>,
}

/// What nobody would call anything but a thing for a car, with some of those who only make such things.
static THING: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "filter",
        "filters",
        "towel",
        "towels",
        "refrigerant",
        "freon",
        "r134a",
        "r 134a",
        "r1234yf",
        "bosch",
        "denso",
        "duralast",
        "dorman",
        "dayco",
        "moog",
        "kyb",
        "timken",
        "akebono",
        "raybestos",
        "brembo",
    ])
});
/// 'Rear struts are new' is no name.
fn is_sentence(item: &Item) -> bool {
    re!(r#"\b(?:you|your|we|they|them|are|was|were|has|have)\b"#, "i").test(&TAIL.replace(main_text(item), ""))
}

fn is_thing(item: &Item) -> bool {
    let text = &item.text;
    !is_sentence(item)
        && (is_for_car(text)
            || THING.test(&shape_of(text))
            || part_of(text).is_some()
            || is_small(main_text(item))
            || [&*KIT, &*COUNTED, &*COUNTED_LAST, &*FULL_NUMBER, re!(r#"(?<![\w-])\d{8}(?![\w-])"#)].iter().any(|r| r.test(text)))
}

/// How many lines can be between two things of a list.
const NEAR: usize = 4;

/// On a crooked photo a price can stand beside anything, also beside a name. But nobody writes one between the things on a bill and their sum.
fn things_in(items: &[Item], amounts: &[Amount]) -> Vec<Item> {
    let sum = amounts.iter().rfind(|a| matches!(a.kind, Kind::BeforeTax | Kind::Total | Kind::Balance)).map(|a| a.line.at);
    let mut things = vec![];
    let mut last: Option<&Line> = None;
    for item in items {
        if item.is_rule == Some(true) || item.price.is_none() {
            continue;
        }
        let line = &item.line;
        let thing = is_thing(item)
            || (item.is_charged == Some(true)
                && last.is_some_and(|l| l.page == line.page && line.at < l.at + NEAR)
                && sum.is_some_and(|s| line.at < s)
                && is_clear(item, None, None)
                && !is_sentence(item));
        if thing {
            things.push(item.clone())
        }
        last = if thing || mentions_deed(&item.text) { item.parts.last().map(|p| &p.place.line) } else { None };
    }
    things
}

pub fn goods_in(items: &[Item], told: &[Told], zones: &[(Item, Zone)], lines: &[Line], amounts: &[Amount], is_store: bool, is_fitted: bool) -> Vec<Good> {
    let charged: Vec<_> = told.iter().filter(|one| one.is == Meaning::Did).map(|one| &one.item).collect();
    let has_number = |text: &str| text.split('\t').any(|cell| NUMBER.test(trim(cell))) || NUMBER_INSIDE.test(text);
    let many = |item: &Item| count_of(item, lines, amounts).is_some();
    let has_labor = amounts.iter().any(|a| a.value > 0. && LABOR.test(&shape_of(&a.label)));
    let things = things_in(items, amounts);
    let zone_of = |item: &Item| zones.iter().find(|(i, _)| i == item).map(|(_, z)| *z);
    let good = |item: &Item| {
        let text = &item.text;
        let Some(price) = item.price else { return false };
        if item.is_rule == Some(true)
            || item.is_sum == Some(true)
            || item.is_charged == Some(false)
            || price < 0.
            || !charged.contains(&item)
            || (is_fee(text) && ahead_of(text, is_fee).is_none_or(|s| s.is_empty()))
            || HOURS.test(text)
            || NO_THING.test(text)
            || NO_THING.test(main_text(item))
            || NOTE_OF.test(text)
        {
            return false;
        }
        if re!(r#"\bwarranty\b"#, "i").test(text) && (COVER.test(text) || !names_part(text)) {
            return false;
        }
        // What it costs to get rid of the old oil.
        if re!(r#"^\W*(?:waste |used )?oil\W*$"#, "i").test(text) && price > 0. && price < 3. {
            return false;
        }
        // In print, the total can prove that somebody has paid for these words.
        if (item.is_charged != Some(true) || item.line.is_photo) && !things.contains(item) {
            return false;
        }
        if is_store || COUNTED.test(text) || (COUNTED_LAST.test(text) && price > 0.) || (FULL_NUMBER.test(text) && (price > 0. || many(item))) {
            return true;
        }
        let zone = zone_of(item);
        if is_start(item) || matches!(zone, Some(Zone::Checks | Zone::Money)) {
            return false;
        }
        if zone == Some(Zone::Parts) {
            return true;
        }
        // The code of a job isn't the number of a part.
        if item.is_job == Some(true) && !has_number(slice(text, item.main.from as isize, None)) {
            return false;
        }
        let installed = re!(r#"\binstalled\W*$"#, "i").test(text) && re!(r#"\d"#).test(text);
        let own = if installed { re!(r#"\binstalled\W*$"#, "i").replace(text, "").into_owned() } else { TAIL.replace(&first_sentence(text), "").into_owned() };
        if is_small(&own) && price > 0. && price < 40. {
            return true;
        }
        if (mentions_deed(&own) || DONE.test(&own) || is_done_to(&own)) && !KIT.test(&own) {
            return false;
        }
        // Whoever has a line for the labor sells everything else without a word about work as a part.
        if is_fitted
            || (item.is_charged == Some(true)
                && has_labor
                && zone != Some(Zone::Work)
                && !re!(r#"%"#).test(text)
                && !UNNAMED.test(&shape_of(&own))
                && !STRONG.test(&shape_of(&own)))
        {
            return true;
        }
        has_number(text) || FILTER.test(text) || ((names_part(text) || part_of(text).is_some() || KIT.test(text)) && (zone != Some(Zone::Work) || many(item)))
    };
    let mixed = is_store && has_food(items);
    let mut goods: Vec<_> =
        items.iter().filter(|item| good(item) && (!mixed || (is_for_car(&item.text) && !has_food(std::slice::from_ref(item))))).cloned().collect();
    // If nobody was paid for working, the names of the parts stand for the work: 'Front struts  640.00'.
    if !(is_store || is_fitted || is_labor_paid(items, &goods, amounts)) {
        goods.retain(|item| has_number(&item.text) || many(item) || COUNTED.test(&item.text) || is_small(&item.text) || zone_of(item) == Some(Zone::Parts))
    }
    // A name in two lines has its price below both of them.
    goods
        .iter()
        .enumerate()
        .filter_map(|(i, item)| {
            if item.is_below == Some(true) && i > 0 {
                let before = &goods[i - 1];
                if before.is_below == Some(true) && before.price == item.price && before.parts.last().is_some_and(|p| item.line.at == p.place.line.at + 1) {
                    return None;
                }
            }
            Some(good_of(item, lines, amounts))
        })
        .collect()
}

/// What was booked by mistake stands there once more with a minus.
pub fn without_returned(mut goods: Vec<Good>, items: &[Item]) -> Vec<Good> {
    for item in items {
        if let Some(price) = item.price
            && price < 0.
            && let Some(at) = goods.iter().position(|g| g.item.text == item.text && g.item.price == Some(-price))
        {
            goods.remove(at);
        }
    }
    goods
}

static LABOR: LazyLock<Re> = LazyLock::new(|| says(&["labor", "labour", "labor total", "total labor"]));
/// Whether somebody was paid for working on the car, and not only for the parts.
pub fn is_labor_paid(items: &[Item], bought: &[Item], amounts: &[Amount]) -> bool {
    amounts.iter().any(|a| a.value > 0. && LABOR.test(&shape_of(&a.label)))
        || items.iter().any(|i| i.price.unwrap_or_default() > 0. && !bought.contains(i) && mentions_deed(&i.text))
}

pub fn parts_of(goods: &[Good], told: &[Told]) -> Vec<Said<String>> {
    goods.iter().map(|g| Said::new(g.text.clone(), pieces_of(&g.item, None, None), is_clear(&g.item, None, None))).chain(oil_within(told, goods)).collect()
}

static KINDS: LazyLock<[(&Re, &str); 5]> = LazyLock::new(|| {
    [
        (re!(r#"\bhigh[ -]?mileage\b|\bHM\b"#, "i"), "high mileage"),
        (re!(r#"\bfull(?:y)?[ -]syn(?:thetic)?\b"#, "i"), "full synthetic"),
        (re!(r#"\bsyn(?:thetic)?[ -]?blend\b"#, "i"), "synthetic blend"),
        (re!(r#"\bsyn(?:thetic)?\b(?![ -]?blend)"#, "i"), "synthetic"),
        (re!(r#"\bconv(?:entional)?\b"#, "i"), "conventional"),
    ]
});
static QUARTS: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(up to )?(?<![\w.])(\d{1,2}(?:\.\d{1,2})?) ?q(?:ts?|uarts?)\b"##, "i"));
static FILTER: LazyLock<Re> =
    LazyLock::new(|| Re::new(r##"(?<!(?:air|cabin|fuel|pollen|trans)\s)\b(?:oil )?filter\s+(?:#\s?)?((?=[A-Z-]*\d)[A-Z\d][A-Z\d-]{2,})\b"##, "i"));
/// '26300-35505 oil filter'
static NUMBER_FILTER: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(?<![\w-])((?=[A-Z-]*\d)[A-Z\d][A-Z\d-]{3,})\s+(?:engine )?oil filter\b"##, "i"));

/// Who only sells the whole service writes the oil into its name: 'Oil Change - High Mileage 5W-30 (up to 5 qts)'.
fn oil_within(told: &[Told], goods: &[Good]) -> Vec<Said<String>> {
    if goods.iter().any(|g| VISCOSITY.test(&g.text)) {
        return vec![];
    }
    let changes = told.iter().enumerate().filter(|(_, one)| one.is == Meaning::Did && mentions_in(&one.text).iter().any(|m| m.job == "oil"));
    let Some((at, first)) = changes.min_by_key(|(_, one)| !VISCOSITY.test(&one.text)) else { return vec![] };
    let mut near = vec![first];
    near.extend(told[at.saturating_sub(2)..(at + 5).min(told.len())].iter().filter(|one| {
        *one != first
            && matches!(one.is, Meaning::Did | Meaning::Named)
            && one.item.price.is_none()
            && one.zone != Some(Zone::Advice)
            && one.item.line.page == first.item.line.page
    }));
    let said = |value: String, from: &[&Told]| {
        Said::new(
            value,
            from.iter().flat_map(|one| pieces_of(&one.item, Some(one.from), Some(one.to))).collect(),
            from.iter().all(|one| legibility_of(&one.item, Some(one.from), Some(one.to)) > 0.7),
        )
    };
    // 'Full synthetic oil change', and below it '5W-20  8.8 qts'
    let Some((named, grade)) = near.iter().find_map(|&one| Some((one, VISCOSITY.exec(&one.text)?))) else { return vec![] };
    let quarts = near.iter().find_map(|&one| Some((one, QUARTS.exec(&one.text)?)));
    let combined = format!("{} {}", first.text, named.text);
    let mut kinds: Vec<_> = KINDS.iter().filter_map(|(rule, kind)| rule.test(&combined).then_some(*kind)).collect();
    if kinds.contains(&"full synthetic") {
        kinds.retain(|&k| k != "synthetic")
    }
    let grade = format!("{}W-{}", grade.or(1), grade.or(2));
    let mut value = if kinds.is_empty() { format!("{grade} oil") } else { format!("{} {grade}", kinds.join(" ")) };
    let mut from = vec![first];
    if named != first {
        from.push(named)
    }
    if let Some((one, found)) = quarts {
        if !from.contains(&one) {
            from.push(one)
        }
        value += &format!(", {}{} qt", if found.get(1).is_some() { "up to " } else { "" }, Num(number(found.or(2))));
    }
    let mut parts = vec![said(sentence_of(&value), &from)];
    if !goods.iter().any(|g| re!(r#"\bfilter\b"#, "i").test(&g.text) && mentions_in(&g.text).iter().any(|m| m.job == "oil"))
        && let Some((filter, found)) = near.iter().find_map(|&one| Some((one, FILTER.exec(&one.text).or_else(|| NUMBER_FILTER.exec(&one.text))?)))
    {
        parts.push(said(format!("Oil filter {}", found.or(1)), &[filter]))
    }
    parts
}

/// So many quarts are for a change. Less of it only tops up what is in the car.
fn enough(job: &str) -> Option<f64> {
    match job {
        "oil" => Some(3.5),
        "coolant" => Some(7.),
        "hybrid-coolant" | "transmission-fluid" => Some(3.),
        "axle-fluid" => Some(1.9),
        "brake-fluid" | "steering-fluid" => Some(0.9),
        _ => None,
    }
}
static SIZES: LazyLock<[(&Re, f64); 6]> = LazyLock::new(|| {
    [
        (re!(r#"^g"#, "i"), 4.),
        (re!(r#"^q"#, "i"), 1.),
        (re!(r#"^oz"#, "i"), 1. / 32.),
        (re!(r#"^ml"#, "i"), 1. / 946.),
        (re!(r#"^p"#, "i"), 0.5),
        (re!(r#"^l"#, "i"), 1.06),
    ]
});
/// Oil that is sold by the quart isn't an oil change yet.
static OTHER_OIL: LazyLock<Re> = LazyLock::new(|| says(&["filter", "gear", "transmission", "fork", "chain", "bar"]));
static WHOLE_CHANGE: LazyLock<Re> = LazyLock::new(|| says(&["filter", "fltr", "change", "flter"]));

/// How many quarts it is all in all, or nothing if the paper doesn't tell.
fn quarts_of(good: &Good) -> Option<f64> {
    let text = re!(r#"\d+w-?\d+"#, "gi").replace(&good.item.text, " ");
    let text = re!(r#"(\d)([a-z])"#, "gi").replace(&text, "$1 $2");
    let found = re!(r#"(?:(?<![\w.])(\d+(?:[.,]\d+)?) ?)?\b(?<unit>gal(?:lons?)?|q(?:ts?|uarts?)?|oz|ml|l(?:iters?|tr)?|pts?|pints?)\b"#, "i").exec(&text)?;
    let unit = found.name("unit")?;
    let size = SIZES.iter().find(|(rule, _)| rule.test(unit))?.1;
    Some(size * number(&found.get(1).unwrap_or("1").replacen(',', ".", 1)) * good.count)
}

/// What somebody wants to do who has bought these. Rather nothing than something wrong.
pub fn meant_by(goods: &[Good]) -> Vec<String> {
    let mut much: IndexMap<String, f64> = IndexMap::new();
    let mut jobs = IndexSet::new();
    for good in goods {
        let text = &good.item.text;
        let shape = shape_of(text);
        let quarts = quarts_of(good);
        // Winter tires that were bought are new ones.
        let mut named: IndexSet<String> = mentions_in(&re!(r#"\t"#, "g").replace(text, " "))
            .iter()
            .filter(|m| m.is_vague != Some(true))
            .map(|m| if m.job == "tire-swap" && m.how != Deed::Swap { "new-tires".into() } else { m.job.clone() })
            .collect();
        if named.is_empty() && are_tires(&good.item) {
            named.insert("new-tires".into());
        }
        if named.is_empty() && quarts.is_some() && VISCOSITY.test(text) && !OTHER_OIL.test(&shape) && !mentions_deed(text) {
            named.insert("oil".into());
        }
        for job in named {
            if enough(&job).is_none() || (job == "oil" && WHOLE_CHANGE.test(&shape)) {
                jobs.insert(job);
            } else if let Some(q) = quarts {
                *much.entry(job).or_default() += q
            }
        }
    }
    for (job, q) in much {
        if enough(&job).is_some_and(|n| q >= n) {
            jobs.insert(job);
        }
    }
    if !jobs.contains("front-pads")
        && !jobs.contains("rear-pads")
        && let Some(side) = side_of(&goods.iter().map(|g| g.item.text.as_str()).collect::<Vec<_>>())
    {
        jobs.insert(side);
    }
    jobs.into_iter().collect()
}

static PADS: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:brake|brk|disc|ceramic|metallic)\b.*\bpads?\b|\bpads?\b.*\b(?:brake|brk)\b"##, "i"));
static BRAKES: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:brakes?|brk|rotors?|pads?|calipers?)\b"##, "i"));
/// 'Ceramic brake pads' and 'Brake rotor, front' are for the same wheels.
pub fn side_of(texts: &[impl AsRef<str>]) -> Option<String> {
    if !texts.iter().any(|t| PADS.test(t.as_ref())) {
        return None;
    }
    let mut sides = texts
        .iter()
        .filter(|t| BRAKES.test(t.as_ref()))
        .flat_map(|t| re!(r#"\b(f)(?:ront|rt)\b|\b(?:rear|rr)\b"#, "gi").all(t.as_ref()))
        .map(|m| if m.get(1).is_some() { "front-pads" } else { "rear-pads" });
    let first = sides.next()?;
    sides.all(|side| side == first).then(|| first.to_owned())
}

bridge! {
    "goodsIn" => |given| {
        let p: Bought = given.get(0)?;
        say(goods_in(&p.items, &p.told, &p.zones.pairs, &p.lines, &p.amounts, p.is_store, p.is_fitted))
    },
    "withoutReturned" => |given| say(without_returned(given.get(0)?, &given.get::<Vec<Item>>(1)?)),
    "isLaborPaid" => |given| say(is_labor_paid(&given.get::<Vec<Item>>(0)?, &given.all(1)?, &given.get::<Vec<Amount>>(2)?)),
    "partsOf" => |given| say(parts_of(&given.get::<Vec<Good>>(0)?, &given.get::<Vec<Told>>(1)?)),
    "meantBy" => |given| say(meant_by(&given.get::<Vec<Good>>(0)?)),
    "sideOf" => |given| or_undefined(side_of(&given.get::<Vec<String>>(0)?)),
}
