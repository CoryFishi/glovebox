//! Goes through a paper sentence by sentence and tells what was done from what was only talked about.
use super::{
    job_words::{Deed, Mention, Span, jobs_wanted, last_named, mentions_in, names_any_part, names_part, parts_named},
    visit_headings::Zone,
    visit_items::{Item, goes_on_behind, is_start},
    visit_lines::{says, shape_of},
    visit_moods::{Mood, Moods, Refusal, is_greeting, moods_of, refusal_in},
    visit_past::{Stay, without_past},
};
use crate::sort::InOrder;
use crate::{
    js::{
        Re,
        text::{len, lower_first, slice, trim, trim_start},
    },
    same::Same,
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::{collections::HashSet, sync::LazyLock};
/// Did: it was done or charged. Looked: it was only looked at. Wants: it is worn, recommended or declined. Next: when to come back.
/// Named: nothing tells but the place where it stands. None: small print, what the customer said, or what wasn't there.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Meaning {
    Did,
    Looked,
    Wants,
    Next,
    Named,
    None,
}
use Meaning::{Did, Looked, Named, Next, None as Nothing, Wants};
pub type Told = Same<Sentence>;
#[skip_serializing_none]
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Sentence {
    pub item: Item,
    /// The part of the item's text it is about.
    pub from: usize,
    pub to: usize,
    pub text: String,
    pub is: Meaning,
    #[serde(with = "set")]
    pub moods: Moods,
    pub zone: Option<Zone>,
    /// Which part of the invoice it is in: 'JOB# 2', or 'B' with everything below it.
    pub section: usize,
    /// That part names the mechanic who has worked on it.
    pub is_worked: bool,
}
mod set {
    use super::*;
    #[derive(Deserialize)]
    struct Set {
        #[serde(rename = "$set")]
        moods: Moods,
    }
    pub fn deserialize<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Moods, D::Error> {
        Ok(Set::deserialize(d)?.moods)
    }
    pub fn serialize<S: serde::Serializer>(m: &Moods, s: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeMap;
        let mut map = s.serialize_map(Some(1))?;
        map.serialize_entry("$set", m)?;
        map.end()
    }
}
/// After these, a dot is no end: 'No. 5', 'approx. 5 qt.'
static SHORT: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?:^|[\s(.])(?:nos?|dr|mrs?|ms|st|ave|rd|blvd|ln|approx|appr|qts?|gal|ft|lbs?|oz|pts?|ea|pcs?|pkg|qty|sz|est|incl|inc|vs|cust|veh|trans|eng|sync|syn|synth|conv|prem|std|rec|repl|insp|chk|adj|temp|max|min|fl|fwd|frt|pass|drv|hrs?|sec|mi|ext|int|assy|w|(?<!\d\s?)[a-z])$|(?:^|\s)\d{1,2}$|[,-] ?(?:[lr]\.? ?)?(?:fr|rr)$",
        "i",
    )
});
/// Also without the space behind it: 'dying.If it cranks' and 'TOPPED OFF FLUIDS.REAR TIRES 4/32'.
static ENDS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r##"[.!?](?=["”’)]?\s+[^a-z\s]|(?<=[a-z]{2}[.!?]{1,2})[A-Z][a-z]|(?<=[A-Z]{4}\.)[A-Z]{3})|(?<=\S)\s+[•·]\s|;\s|\t(?=[-•*]\s)"##, "g")
});
static ADDRESS: LazyLock<Re> = LazyLock::new(|| Re::new(r"@|\/|www|\.(?:com|net|org|biz|info|example|us|ca|de)\b", "i"));
/// Without a thing behind it, that's no sentence: 'ROTATE TIRES, INSPECT.FRONT AND REAR BRAKES'.
static UNDONE: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?:^|[,;&]|\band)\W*(?:inspect|check|test|install|remove|rotate|balance)$", "i"));
/// The last letter of a word can stand alone: 'dyin g. If it cranks', '3 m m. Have them checked'.
static TORN: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?:[a-z]{3}|\d ?m) [a-z]$", ""));
/// What is said about the thing in front of it: 'tires need to be replaced', 'new tires recommended', 'front pads worn'.
static ABOUT_IT: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\s(?=(?:(?:will|may|might|would|could|should|must|do|does|still|also|both|all|are|is|was|were|has|have|had|not|now|to|be|been|about|at|very)\s)*(?:needs?|recommended|suggested|advised|required|due|overdue|declined|refused|deferred|worn|low|dirty|dark|black|brown|contaminated|bad|weak|leaking|leaks|cracked|torn|bald|noisy|replaced|changed|rotated|done|\d+(?:\.\d+)? ?(?:mm|%|\/ ?32))(?![a-z]))",
        "gi",
    )
});
static WANTED: LazyLock<Re> = LazyLock::new(|| Re::new(r"\s(?=(?:needs?|declined|refused|recommend(?:ed)?|due for)\s)", "gi"));
/// What belongs to the name of the thing behind it.
static SIDES: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?:\b(?:both|all|the|its|two|four|\d{1,2}|new|old|existing|front|rear|left|right|upper|lower|inner|outer|driver|passenger|side|frt|[lr][fr]|[lr]h|cabin|engine)\s+)*$",
        "i",
    )
});
static BRAKES: LazyLock<Re> = LazyLock::new(|| Re::new(r"\b(?:brakes?|pads?|rotors?|dis[ck]s?|shoes?|drums?|calipers?)\b", "i"));
/// 'Repair exhaust leak' and 'Replace cracked hose': what was wrong only tells what to repair.
static REPAIR: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^\W*(?:repair|replace|fix|weld|patch|plug|re-?seal|seal|install|resurface|rebuild|overhaul|straighten|r ?[&/+] ?[ri])\s", "i"));
/// These are only about their own half of a sentence. 'Not needed' and 'N/A' are about what stands before them.
static ITSELF: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "no charge for",
        "not covered",
        "unable to",
        "not tested",
        "not checked",
        "not inspected",
        "not accessible",
        "not visible",
        "not measured",
        "not seen",
        "not available",
    ])
});
/// Where one half of a sentence ends and the other begins.
static SEAMS: LazyLock<Re> =
    LazyLock::new(|| Re::new(r",\s|\s[-–—]\s(?!(?:no|nope|not yet|next(?: time)?|later|n\/?a)\W*$)|\t|\sbut\s|\s(?=(?:and|recommend|no charge for)\s)", "gi"));
/// What a repair puts an end to.
static SYMPTOM: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\b(?:leak|nois|squeal|squeak|grind|rattl|clunk|dead|inop|not work|won['’]?t|doesn['’]?t|low\b|vibrat|shak|pull|smell|smok|overheat|stuck|seiz|jam|no (?:heat|start|crank|power|sound)|intermittent|flicker|dim\b|drag|not (?:cool|cold|heat|charg|hold|start|clos|open|latch|spray|blow)|a\/?c (?:is |was )?(?:weak|warm|blow|out)|corro|(?:[a-z]*lights?|lamps?|beams?|signals?|blinkers?) (?:(?:is|are|was|were) )?(?:out|burn(?:ed|t) out|on)\b)",
        "i",
    )
});
/// When to come back is no small print, whatever else the sentence says.
static NEXT: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "next service",
        "next oil",
        "next visit",
        "next maintenance",
        "next scheduled",
        "next rotation",
        "next tire",
        "next lube",
        "next change",
        "next appointment",
        "next inspection",
        "next due",
        "service due",
        "service is due",
        "service due at",
        "come back at",
        "come back after",
        "come back on",
        "return at",
        "return by",
        "see you again",
        "see you at",
        "see you in",
        "see you on",
        "return after",
    ])
});
/// 'Air filter dirty, next oil change' is about the filter.
pub const NEXT_TIME_SOURCE: &str =
    r"[,;–-]?\s*\b(?:(?:at|with|by|on|until|before) )?(?:the |your )?next (?:oil change|service|visit|rotation|time|appointment|lube)\b.*$";
pub static NEXT_TIME: LazyLock<Re> = LazyLock::new(|| Re::new(NEXT_TIME_SOURCE, "i"));
/// A form with marks: 'Rotate tires  YES', '[X] Oil change'.
static TICKED: LazyLock<Re> = LazyLock::new(|| Re::new(r"\t\W*(?:yes|y|x|done|[✓✔☑])\W*$|^\W*[[(] ?[x✓✔] ?[\])]\s|^\s*[☑☒✓✔]\s", "i"));
/// 'Customer approved replacement.'
static AGREED: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^\W*(?:called|contacted|texted|spoke\s+(?:to|with)|talked\s+(?:to|with))\s+(?:the\s+)?(?:customer|cust|owner|client|guest)\b|^\W*(?:the\s+)?(?:customer|cust|owner|client|guest)\.?\s+(?:has\s+)?(?:approved|agreed|ok(?:['’]?d|ayed)?|okay|authorized|accepted|said\s+(?:yes|ok|go\s+ahead))\b",
        "i",
    )
});
static EMPTY: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\s*(?:\[ ?_?\]|\( ?_?\)|[☐□])\s", ""));
static COLORED: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*(?<color>red|yellow|amber|orange|green)\s*[:\-–»\t]", "i"));
/// Nobody wrote these into a price list by accident.
static DECLINED: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*(?:decl(?:ined)?|deferred|recommended?|rec|sugg(?:ested)?|quoted?|future|not done)\b", "i"));
/// 'TECH(S): 1067': somebody has worked on this part of the invoice.
static WORKED: LazyLock<Re> = LazyLock::new(|| Re::new(r"\btech(?:nician)?(?:\(s\)|s)?\s*[:#]\s*\S|tech ?\(s.{0,3}\d{3}", "i"));
/// 'Your battery took a beating' was not sold for 0.00.
static YOURS: LazyLock<Re> = LazyLock::new(|| Re::new(r"\byour [a-z]+ (?:is|are|was|were|took|needs?|has|have|looks?|will|may)\b", "i"));
/// Not today, whatever has a price.
static LATER_ON: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\bnext (?:visit|time|service|appointment|oil change|week|month|year|spring|summer|fall|winter)\b|\bwithin (?:the next )?\d|\bsoon\b|\bwill need\b|\b(?:before|by|in) (?:the )?(?:spring|summer|fall|autumn|winter)\b|\b(?:in|after) (?:about )?(?:\d[\d,.]*|a few|a couple of|two|three|six) ?(?:k|thousand|miles?|mi|months?|weeks?)\b",
        "i",
    )
});
/// Somebody was paid for working on it: 'Front pads and rotors, labor only'.
static LABOR: LazyLock<Re> = LazyLock::new(|| says(&["labor", "labour"]));
/// 'Replace the cracked hose' is an order, and it was charged.
static DEEDS: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "replace",
        "replacement",
        "repl",
        "remove",
        "install",
        "installation",
        "instl",
        "repair",
        "fix",
        "reseal",
        "resurface",
        "clean",
        "flush",
        "service",
        "adjust",
        "align",
        "balance",
        "rotate",
        "rebuild",
        "overhaul",
        "diagnose",
        "diagnosis",
        "diagnostic",
        "diagnostics",
        "diag",
        "find",
        "find out",
        "inspect",
        "inspection",
        "check",
        "test",
        "scan",
        "program",
        "programming",
        "reprogram",
        "calibrate",
        "calibration",
        "update",
        "wash",
        "detail",
        "detailing",
        "shampoo",
        "wax",
        "polish",
        "tow",
        "towing",
        "winch",
        "storage",
        "store",
        "jump start",
        "lockout",
        "labor",
        "labour",
        "paint",
        "refinish",
        "blend",
        "weld",
        "mount",
        "mounting",
        "plug",
        "patch",
        "charge",
        "recharge",
        "evacuate",
        "bleed",
        "drain",
        "fill",
        "reconnect",
        "tighten",
        "lubricate",
        "grease",
        "treatment",
        "undercoat",
        "undercoating",
        "rustproofing",
        "tint",
        "tinting",
        "swap",
        "changeover",
        "restoration",
        "restore",
        "cleaning",
        "removal",
        "adjustment",
        "lubrication",
        "respray",
        "reattach",
        "reattached",
        "extraction",
        "extract",
        "reconditioning",
        "recondition",
        "refurbish",
        "conversion",
        "retrofit",
        "modification",
        "fabrication",
        "fabricate",
        "winterize",
        "summerize",
        "sanitize",
        "disinfect",
        "deodorize",
        "duplicate",
        "cut",
        "cutting",
        "straighten",
        "solder",
        "splice",
        "rewire",
        "relocate",
        "reupholster",
        "coating",
        "repaint",
        "repainted",
        "tire hotel",
    ])
});
/// 'R&R' is out with the old and in with the new, but 'RR' is the right rear.
pub const SWAPPED_SOURCE: &str = r"(?<![a-z])r ?[&/+] ?[ri](?![a-z])";
pub static SWAPPED: LazyLock<Re> = LazyLock::new(|| Re::new(SWAPPED_SOURCE, "i"));
/// Things with the name of a deed in them: 'Drain plug', 'synthetic blend', 'GREASE, BRAKE'.
static NO_DEED: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\b(?:hold|holding|take|taking) (?:a |its |any )?charge\b|\b(?:drain|spark|glow|freeze|fill|oil|heater) plugs?\b|\bdrain (?:pan|bolt)s?\b|\bsyn(?:th(?:etic)?)?\.?[ -]?blend\b|\btow (?:strap|hook|rope|bar)s?\b|\b(?:motor|engine|strut|trans(?:mission)?|shock) mounts?\b|\bcharge (?:pipe|air)\b|\bcheck (?:valve|engine)\b|\bgrease(?= ?,)|\b(?:brake|brk|silicone|sil|dielectric|lithium|ceramic|bearing|white|moly|synthetic|caliper|assembly) grease\b",
        "gi",
    )
});
/// 'Replaced.', 'We replaced them.' and 'Fixed it and drove the car.': only the sentence before tells what.
static LONE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^\W*(?:(?:and|then|so|we|i|have|has|had|was|were|been|all|both)\s+)*[a-z&/-]+(?:\s+(?:off|up|out|in|on)\b)?(?:\s+(?:it|them|both|all|same|those|these|(?:(?:an?|the|two|three|four|five|six|eight|\d)\s+)?(?:brand\s+)?new\s+ones?|(?:(?:an?|one|two|some|half\s+an?|\d[\d./]*)\s+)?(?:quarts?|qts?|gallons?|gal|pints?|oz))\b|\s*(?:[.,;!]|$)|\s+(?:and|with|as|today|under|per|for|at|by)\b)",
        "i",
    )
});
static SIDE: LazyLock<Re> = LazyLock::new(|| Re::new(r"\b(?:front|rear|left|right|upper|lower|inner|outer|frt|[lr][fr])\b", "i"));
/// 'Replaced them, and the rotors too'
static THEM: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*(?:(?:and|then|so|we|i|have|has|had)\s+)*[a-z]+(?:\s+(?:off|up|out|in|on))?\s+(?:it|them)\b", "i"));
/// 'Removed the old battery. Installed a new one.'
static TAKEN_OFF: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*(?:we\s+)?(?:removed|took\s+(?:off|out)|pulled|dismounted|disconnected)\b", "i"));
static NEW_ONE: LazyLock<Re> = LazyLock::new(|| Re::new(r"\bnew\s+ones?\b", "i"));
/// 'Valet declined' is about the valet, and 'customer declined' about what stands above.
static OTHER_THING: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\b(?!(?:customer|cust|owner|guest|client|driver|they|he|she|all|both|it|this|that|these|those|above|following|services?|work|jobs?|repairs?|items?|lines?|recommendations?|has|have|had|was|were|is|are|been|and|but|also|again|today|now|then|time)\b)[a-z]{3,} (?:(?:was|were|is|are|has been) )?(?:declined|refused|deferred|cancell?ed|postponed|skipped)\b",
        "i",
    )
});

/// The same text without what comes behind its first full stop.
pub fn first_sentence(text: &str) -> String {
    let end = re!(r"[.!?](?=\s+\S)", "g").all(text).find(|m| !SHORT.test(&text[..m.start()]));
    text[..end.map_or(text.len(), |m| m.start())].into()
}
/// Whether a dot belongs to a short word or an address, and ends nothing.
fn inside(text: &str, at: usize) -> bool {
    let (before, behind) = text.split_at(at);
    if re!(r"^\.[A-Za-z]").test(behind) {
        let word = format!("{}{}", re!(r"\S*$").exec(before).map_or("", |m| m.all()), re!(r"^\S*").exec(behind).map_or("", |m| m.all()));
        return UNDONE.test(before) || re!(r"^\.(?:and|or|of|with)\b", "i").test(behind) || ADDRESS.test(&word) || SHORT.test(before);
    }
    SHORT.test(before) && !(TORN.test(before) && re!(r"^\.\s+[A-Z][a-z]").test(behind))
}
fn has(moods: &Moods, some: &[Mood]) -> bool {
    some.iter().any(|m| moods.contains(m))
}
/// In a note, 'cabin filter later' can stand below 'changed the oil' without a dot between them.
fn says_its_own(before: &str, line: &str) -> bool {
    if !re!("^[a-z]").test(line) || goes_on_behind(before) || !names_part(line) {
        return false;
    }
    let last = moods_of(before);
    let own = moods_of(line);
    if has(&last, &[Mood::Terms, Mood::Said]) {
        return false;
    }
    // Above it stands only when it was and what it cost.
    if last.is_empty() && !names_part(before) && (re!(r"\d").test(before) || re!(r"^\W*(?:spent|paid|cost)\b", "i").test(before)) {
        return true;
    }
    let open = |m| has(m, &[Mood::Wish, Mood::Not, Mood::Never]);
    if open(&own) {
        return !open(&last);
    }
    names_part(before) && (open(&last) || last.contains(&Mood::Fine) && own.contains(&Mood::Done))
}
fn sub(text: &str, from: usize, to: usize) -> &str {
    slice(text, from as isize, Some(to as isize))
}
fn part(text: &str, s: Span) -> &str {
    sub(text, s.from, s.to)
}
/// Where the sentences of a text begin and end.
fn sentences_of(item: &Item, text: &str) -> Vec<Span> {
    // 'TIRE PACKAGE - MOUNT. VALVE STEM, BALANCE  80.00': one thing with one price, and the dot was a comma.
    if item.price.is_some() && item.parts.len() == 1 && !re!("[a-z]{2}").test(text) && moods_of(text).is_empty() {
        return vec![Span { from: 0, to: len(text) }];
    }
    let mut ends: Vec<_> = ENDS.all(text).filter(|m| !m.all().starts_with('.') || !inside(text, m.start())).map(|m| len(&text[..m.start()]) + 1).collect();
    // 'CUSTOMER STATES NOISE FROM FRONT' has no full stop, but what the mechanic did begins in a new line. So does what was found under 'INSPECTION'.
    for (i, p) in item.parts.iter().enumerate().skip(1) {
        let start = p.start;
        let past = ends.iter().copied().filter(|&e| e < start).max().unwrap_or(0);
        let before = sub(text, past, start);
        let said = is_deed_first(slice(text, start as isize, None)) && moods_of(before).contains(&Mood::Said);
        if said
            || says_its_own(sub(text, past.max(item.parts[i - 1].start), start), slice(text, start as isize, item.parts.get(i + 1).map(|p| p.start as isize)))
            || matches!(mentions_in(before).as_slice(),[m] if m.job=="look-over")
        {
            ends.push(start)
        }
    }
    spans(text, ends, 0)
}
fn spans(text: &str, mut ends: Vec<usize>, base: usize) -> Vec<Span> {
    ends.extend([0, len(text)]);
    ends.order();
    ends.dedup();
    ends.windows(2)
        .filter_map(|w| {
            let part = sub(text, w[0], w[1]);
            let lead = len(part) - len(trim_start(part));
            let clean = trim(part);
            if clean.is_empty() {
                return None;
            }
            let from = base + w[0] + lead;
            Some(Span { from, to: from + len(clean) })
        })
        .collect()
}
/// 'Replaced', 'Was replaced' and '5214 REPLACED' at the very beginning.
pub fn is_deed_first(text: &str) -> bool {
    re!(
        r"^\W*(?:\d+\s+)?(?:(?:we|was|were|has been|have been)\s+)?[A-Za-z&/]+(?:\s+(?:a\s+new|(?:it|them|all|both)\s+(?:up|to)|off|up|out|in|on|drove|to))?",
        "i"
    )
    .exec(text)
    .is_some_and(|m| moods_of(m.all()).contains(&Mood::Done))
}
struct Clause {
    span: Span,
    is: Meaning,
    moods: Moods,
}
/// What a sentence is about when it sounds like this.
fn meaning(m: &Moods, priced: bool) -> Meaning {
    if has(m, &[Mood::Said, Mood::Never, Mood::Before]) || m.contains(&Mood::Terms) && !priced {
        Nothing
    } else if m.contains(&Mood::Not) {
        Wants
    } else if m.contains(&Mood::Done) {
        Did
    } else if has(m, &[Mood::Wish, Mood::Bad]) {
        Wants
    } else if has(m, &[Mood::Looked, Mood::Fine]) {
        Looked
    } else {
        Named
    }
}
/// Where something new begins although no comma tells: 'CHANGED OIL TIRES NEED TO BE REPLACED', 'Replaced left bearing needs alignment'.
fn apart_at(text: &str, done: fn(&str) -> bool) -> Option<usize> {
    for m in ABOUT_IT.all(text) {
        if moods_of(&text[m.start()..]).contains(&Mood::Done) {
            continue;
        }
        let before = &text[..m.start()];
        let Some(named) = last_named(before) else { continue };
        let between = slice(before, named.to as isize, None);
        if re!(r"\s+").split(trim(between)).len() > 2
            || re!(r"\b(?:and|customer|cust|owner)\b", "i").test(between)
            || moods_of(slice(before, named.from as isize, None)).contains(&Mood::Done)
        {
            continue;
        }
        let start = slice(text, 0, Some(named.from as isize));
        let work = &start[..SIDES.search(start).unwrap_or(start.len())];
        if !work.is_empty() && done(work) && (names_any_part(work) || !mentions_in(work).is_empty()) {
            return Some(len(work));
        }
    }
    WANTED.all(text).find(|m| moods_of(&text[..m.start()]).contains(&Mood::Done) && named(&text[m.start()..])).map(|m| len(&text[..m.start()]))
}
fn named(text: &str) -> bool {
    names_part(text) || !mentions_in(text).is_empty()
}
fn sound_of(words: &str) -> Moods {
    let moods = moods_of(words);
    if moods.len() == 1 && moods.contains(&Mood::Bad) && REPAIR.test(words) { Moods::new() } else { moods }
}
/// Whether two halves of a line are about different things.
fn apart(one: &str, other: &str) -> bool {
    if BRAKES.test(one) && BRAKES.test(other) {
        return false;
    }
    let (mine, theirs) = (mentions_in(one), mentions_in(other));
    if !mine.is_empty() && !theirs.is_empty() {
        return !theirs.iter().any(|o| mine.iter().any(|m| m.job == o.job));
    }
    let words = last_words(one);
    !last_words(other).iter().any(|w| words.contains(w))
}
fn halves(text: &str, rule: &Re, done: Option<fn(&str) -> bool>) -> Vec<Span> {
    let ends = rule.all(text).map(|m| len(&text[..m.start()]) + 1).collect();
    spans(text, ends, 0)
        .into_iter()
        .flat_map(|s| {
            let words = part(text, s);
            if let Some(half) = done.and_then(|f| apart_at(words, f)) { spans(words, vec![half], s.from) } else { vec![s] }
        })
        .collect()
}
/// 'Oil change, tires should be replaced': only the second half is a wish, because it has a thing of its own.
/// If the line was charged, that also goes for 'Water pump, belt worn' and 'Recommend new tires - replace left mirror'.
fn beside_work(text: &str, priced: bool, charged: bool) -> Option<Vec<Clause>> {
    let rule = if charged {
        re!(r",\s|\s[-–—]\s|\t|\sbut\s|\s(?=(?:and\s+)?(?:recommend|due for|needs)\s)", "gi")
    } else {
        re!(r",\s|\s[-–—]\s|\t|\sbut\s", "gi")
    };
    let parts: Vec<_> = halves(text, rule, charged.then_some(mentions_deed))
        .into_iter()
        .map(|s| {
            let w = part(text, s);
            (s, w, sound_of(w))
        })
        .collect();
    let at = parts.iter().position(|p| !p.2.is_empty())?;
    let (_, wish, moods) = &parts[at];
    let first = parts[0].1;
    let itself = charged && ITSELF.test(&shape_of(wish));
    let want = has(moods, &[Mood::Wish, Mood::Bad, Mood::Not, Mood::Before]) && (named(wish) || charged && NEXT.test(&shape_of(wish)));
    if !want && !itself {
        return None;
    }
    let paid = |w: &str| charged && (named(w) || names_any_part(w)) && apart(w, wish);
    let work_first = at > 0 && (mentions_deed(first) && !mentions_in(first).is_empty() || paid(first));
    let next = if work_first {
        at
    } else if at == 0 {
        parts.iter().position(|(_, w, m)| m.is_empty() && mentions_deed(w) && paid(w))?
    } else {
        return None;
    };
    let a = Span { from: 0, to: parts[next.checked_sub(1)?].0.to };
    let b = Span { from: parts[next].0.from, to: len(text) };
    let work = |span| Clause { span, is: Named, moods: Moods::new() };
    let rest = |span| {
        let moods = moods_of(part(text, span));
        Clause { span, is: meaning(&moods, priced), moods }
    };
    Some(if work_first { vec![work(a), rest(b)] } else { vec![rest(a), work(b)] })
}
/// 'LF noisy, replaced today' says two things. What says nothing belongs to what stands before it.
fn clauses_of(text: &str, priced: bool, charged: bool) -> Vec<Clause> {
    let all = moods_of(text);
    // 'Changed the oil, cabin filter later': some words only count if nothing else is said beside them.
    let mixed = (priced || !all.contains(&Mood::Terms) || all.contains(&Mood::Said))
        && (has(&all, &[Mood::Wish, Mood::Bad, Mood::Not, Mood::Said, Mood::Never, Mood::Before])
            || all.contains(&Mood::Done) && SEAMS.split(text).iter().any(|&s| s != text && moods_of(s).contains(&Mood::Wish)));
    let whole = || vec![Clause { span: Span { from: 0, to: len(text) }, is: meaning(&all, priced), moods: all.clone() }];
    if !mixed {
        return whole();
    }
    if !all.contains(&Mood::Done) {
        return beside_work(text, priced, charged).unwrap_or_else(whole);
    }
    let parts: Vec<_> = halves(text, &SEAMS, Some(|s| moods_of(s).contains(&Mood::Done)))
        .into_iter()
        .enumerate()
        .map(|(j, mut span)| {
            if j > 0 {
                span.from += re!(r"^(?:and\s+)?", "i").exec(part(text, span)).map_or(0, |m| len(m.all()))
            }
            let moods = sound_of(part(text, span));
            Clause { span, is: meaning(&moods, priced), moods }
        })
        .collect();
    let Some(first) = parts.iter().find(|p| !p.moods.is_empty()) else { return whole() };
    if parts.iter().any(|p| p.moods.contains(&Mood::Never) && !names_part(part(text, p.span)) && !ITSELF.test(&shape_of(part(text, p.span)))) {
        return whole();
    }
    // What a customer said goes on until somebody has done something.
    if all.contains(&Mood::Said) {
        let said = parts.iter().position(|p| p.moods.contains(&Mood::Said)).unwrap_or(0);
        return parts
            .into_iter()
            .enumerate()
            .filter_map(|(j, mut p)| {
                if j == said {
                    p.is = Nothing;
                    Some(p)
                } else if p.is == Did && is_deed_first(part(text, p.span)) {
                    Some(p)
                } else {
                    None
                }
            })
            .collect();
    }
    let mut joined: Vec<Clause> = vec![];
    for (j, p) in parts.iter().enumerate() {
        // 'Bought plugs but didn’t install them yet'
        let is = if !p.moods.is_empty() {
            p.is
        } else if names_part(part(text, p.span))
            && parts.get(j + 1).is_some_and(|q| {
                q.is == Wants && !q.moods.contains(&Mood::Bad) && !names_any_part(part(text, q.span)) && mentions_in(part(text, q.span)).is_empty()
            })
        {
            Wants
        } else {
            joined.last().map_or(first.is, |q| q.is)
        };
        if let Some(last) = joined.last_mut().filter(|q| q.is == is) {
            last.span.to = p.span.to;
            last.moods.extend(p.moods.iter().copied())
        } else {
            joined.push(Clause { span: p.span, is, moods: p.moods.clone() })
        }
    }
    // 'Wheel bearings: LF noisy, replaced today'. The deed takes along what it was done to.
    let mut out = vec![];
    let mut it = joined.into_iter().peekable();
    while let Some(p) = it.next() {
        if let Some(next) = it.peek_mut()
            && next.is == Did
            && p.is == Wants
            && !p.moods.contains(&Mood::Not)
            && answer(part(text, p.span), part(text, next.span), p.moods.contains(&Mood::Wish))
        {
            next.span.from = p.span.from;
            continue;
        }
        out.push(p)
    }
    out
}
fn last_words(text: &str) -> Vec<String> {
    parts_named(text).iter().map(|p| p.rsplit(' ').next().unwrap_or("").into()).collect()
}
/// Whether something was done about what the words before it say.
fn answer(before: &str, deed: &str, wish: bool) -> bool {
    if !wish && (!names_any_part(deed) || THEM.test(deed)) {
        return true;
    }
    // 'Timing belt due, replaced complete kit', but not 'needs alignment, replaced front struts'
    let asked = jobs_wanted(before);
    let own = last_words(before);
    let other = names_any_part(deed) && !last_words(deed).iter().any(|w| own.contains(w));
    let requested = |m: &Mention| m.past && asked.contains(&m.job);
    if !other && mentions_in(&format!("{before} {deed}")).iter().any(requested) && !mentions_in(deed).iter().any(requested) {
        return true;
    }
    // 'Coolant leaking, replaced water pump'
    !wish && SYMPTOM.test(before) && !re!(r",\s*\S").test(before) && re!(r"\s+").split(before).len() <= 6
}

/// The number of the part of the invoice each item is in.
fn sections_of(items: &[Item]) -> Vec<usize> {
    let mut section = 0;
    items
        .iter()
        .map(|i| {
            if if i.is_rule == Some(true) { re!(r"\*{4}").test(&i.line.text) } else { is_start(i) } {
                section += 1
            }
            section
        })
        .collect()
}
/// All sentences of the items in their order, and what each of them comes to.
pub fn told_in(items: &[Item], zones: &[(Item, Zone)], headings: &[Item], stay: &Stay) -> Vec<Told> {
    let sections = sections_of(items);
    let worked: HashSet<_> = items.iter().zip(&sections).filter(|(i, _)| WORKED.test(&i.text)).map(|(_, s)| *s).collect();
    let mut all = vec![];
    for (item, section) in items.iter().zip(sections) {
        if item.is_rule == Some(true) || headings.contains(item) && !NEXT.test(&shape_of(&item.text)) {
            continue;
        }
        let is_worked = section > 0 && worked.contains(&section);
        let zone = zones.iter().find(|(i, _)| i == item).map(|p| p.1);
        let priced = item.price.is_some_and(|v| v != 0. || !YOURS.test(&item.text)) || item.is_paid == Some(true);
        let color = COLORED.exec(&item.text).and_then(|m| m.name("color")).map(str::to_lowercase);
        let words = without_past(item, stay);
        let mut own = vec![];
        for sentence in sentences_of(item, &words) {
            let clauses = clauses_of(part(&words, sentence), priced, item.is_charged == Some(true));
            let original = |span: Span| sub(&item.text, sentence.from + span.from, sentence.from + span.to);
            let paid_for =
                clauses.iter().any(|c| c.is == Did || c.is == Named && clauses.len() > 1 && (item.is_charged == Some(true) || mentions_deed(original(c.span))));
            for Clause { span, is, moods } in clauses {
                let text = original(span);
                let mut told = Sentence {
                    item: item.clone(),
                    from: sentence.from + span.from,
                    to: sentence.from + span.to,
                    text: text.into(),
                    moods,
                    zone,
                    section,
                    is_worked,
                    is,
                };
                // 'Transmission fluid service, due at your mileage  189.99' is an offer.
                if NEXT.test(&shape_of(text)) && !told.moods.contains(&Mood::Said) && item.price.unwrap_or(0.) == 0. && !is_greeting(text) {
                    told.is = if told.moods.contains(&Mood::Bad) && !re!(r"\d").test(text) && names_part(&NEXT_TIME.replace(text, "")) { Wants } else { Next }
                } else if color.as_deref().is_some_and(|c| c != "green") && is != Nothing {
                    told.is = Wants
                } else if AGREED.test(text) && !names_any_part(text) {
                    told.is = Nothing
                } else if is == Named
                    && let Some((meaning, moods)) = mark_of(&item.text, text)
                {
                    told.is = meaning;
                    told.moods = moods
                } else {
                    // 'Changed oil, front pads worn  59.95': the price is for the oil.
                    let place = placed(&told, priced && (is != Wants || !paid_for));
                    told.is = if place == Named && is_worked && mentions_deed(text) { Did } else { place }
                }
                own.push(told)
            }
        }
        if item.is_charged == Some(true)
            && let [one] = own.as_mut_slice()
        {
            charged(one)
        }
        all.extend(own)
    }
    let mut told = brought_together(all);
    looked_back(&mut told);
    told.into_iter().map(Told::new).collect()
}
/// The total is made of its price. What sounds like advice or a wish only says why it was done: 'Battery failed, needs replacement'.
fn charged(one: &mut Sentence) {
    // 'Battery replaced 12/02/2025  175.00' in March: which of the two is wrong?
    if one.is == Nothing && one.moods.contains(&Mood::Before) && one.moods.contains(&Mood::Done) {
        one.is = Did;
        one.zone = Some(Zone::Unclear);
        one.moods = Moods::from([Mood::Before]);
        return;
    }
    let talk = one.is == Wants && one.zone != Some(Zone::Advice) || one.is == Nothing && one.moods.contains(&Mood::Said);
    if !talk || refusal_in(&one.text) == Some(Refusal::No) {
        return;
    }
    // 'Rear pads 3 mm, replace within 3,000 miles  175.00': paid, but not done?
    if one.is == Wants && LATER_ON.test(&one.text) {
        one.is = Did;
        one.zone = Some(Zone::Unclear);
        return;
    }
    one.is = if mentions_deed(&one.text) {
        Did
    } else if one.is == Wants {
        Named
    } else {
        Nothing
    }
}
fn mark_of(row: &str, text: &str) -> Option<(Meaning, Moods)> {
    if EMPTY.test(row) {
        return Some((Nothing, Moods::new()));
    }
    if !TICKED.test(row) || !mentions_deed(text) {
        return None;
    }
    if mentions_in(text).iter().any(|m| !matches!(m.how, Deed::Named | Deed::Check)) {
        Some((Did, Moods::from([Mood::Done])))
    } else {
        Some((Looked, Moods::from([Mood::Looked])))
    }
}
/// What stands under 'Recommended' was not done, and what has a price was.
fn placed(t: &Sentence, priced: bool) -> Meaning {
    let item = &t.item;
    let text = &t.text;
    let m = &t.moods;
    let zone = t.zone;
    if item.price.is_some_and(|v| v < 0.) {
        return Nothing;
    }
    let told = || t.is == Did && m.contains(&Mood::Done) && !m.contains(&Mood::Not) && is_deed_first(text);
    match zone {
        Some(Zone::Terms | Zone::Money) => return if priced && zone == Some(Zone::Money) { Named } else { Nothing },
        Some(Zone::Said) => return if told() { Did } else { Nothing },
        Some(Zone::Advice) => {
            return if t.is == Nothing {
                if m.contains(&Mood::Terms) && names_part(text) { Wants } else { Nothing }
            } else if told() {
                Did
            } else {
                Wants
            };
        }
        _ => {}
    }
    // 'WHEEL NOISE 238.00' tells what was charged for, and the lines below it what was done.
    if t.is == Wants && priced && !has(m, &[Mood::Not, Mood::Wish]) && !DECLINED.test(&item.text) && zone != Some(Zone::Checks) {
        return if mentions_deed(text) || zone == Some(Zone::Parts) {
            Did
        } else if !mentions_in(text).is_empty() {
            Wants
        } else {
            Named
        };
    }
    if t.is == Looked && priced && zone != Some(Zone::Checks) {
        return Did;
    }
    // 'Diagnose coolant loss' below 'Services performed'
    if t.is == Named
        && (priced
            || (zone == Some(Zone::Work) || zone == Some(Zone::Unclear) && len(text) < 50) && mentions_deed(text)
            || LABOR.test(&shape_of(text)) && names_part(text))
    {
        return Did;
    }
    t.is
}
pub fn mentions_deed(text: &str) -> bool {
    DEEDS.test(&shape_of(&NO_DEED.replace(text, " "))) || SWAPPED.test(text) || mentions_in(text).iter().any(|m| m.how != Deed::Named)
}
/// A look at the car belongs to every visit, and nothing else is in the sentence.
fn look(text: &str) -> bool {
    let jobs = mentions_in(text);
    !jobs.is_empty() && jobs.iter().all(|m| m.job == "look-over")
}
/// 'Air filter dirty. Replaced.' is one thing that was done, also if the second half stands in the next line.
fn brought_together(all: Vec<Sentence>) -> Vec<Sentence> {
    let mut told: Vec<Sentence> = vec![];
    for one in all {
        // 'Front pads worn. Customer agreed. Replaced.'
        let Some(at) =
            told.iter().rposition(|t| t.item != one.item || !matches!(t.is, Nothing | Named) || t.moods.contains(&Mood::Said) || names_part(&t.text))
        else {
            told.push(one);
            continue;
        };
        let last = &told[at];
        // What they cost says nothing about two halves of the same line.
        let priced = last.item != one.item && (one.item.price.is_some() || last.item.price.is_some());
        let lone = one.is == Did
            && one.moods.contains(&Mood::Done)
            && !priced
            && is_deed_first(&one.text)
            && (THEM.test(&one.text) || LONE.test(&one.text) && !SIDE.test(&one.text) && !named(&one.text));
        // On a line that was paid, looking counts as done, and so does what was only named.
        let seen = last.is == Did
            && if last.moods.contains(&Mood::Done) {
                TAKEN_OFF.test(&last.text) && NEW_ONE.test(&one.text)
            } else {
                has(&last.moods, &[Mood::Looked, Mood::Bad]) || !mentions_deed(&last.text)
            };
        let named = last.section == one.section
            && last.item.line.page == one.item.line.page
            && (matches!(last.is, Wants | Named | Looked) || seen)
            && !has(&last.moods, &[Mood::Not, Mood::Said, Mood::Fine])
            && (last.moods.contains(&Mood::Bad) || names_part(&last.text));
        if !lone || !named || last.item != one.item && !right_below(&one.item, &last.item) {
            told.push(one);
            continue;
        }
        let mut last = told.remove(at);
        let after = if re!("^[A-Z][a-z]").test(&one.text) { lower_first(&one.text) } else { one.text };
        last.text = format!("{}, {after}", re!(r"[.!]\s*$").replace(&last.text, ""));
        last.is = Did;
        last.moods.extend(one.moods);
        if last.item == one.item {
            last.to = one.to
        }
        told.push(last)
    }
    told
}
fn right_below(item: &Item, over: &Item) -> bool {
    over.parts.last().is_some_and(|p| p.place.line.at.checked_add(1) == Some(item.line.at)) && (item.left - over.left).abs() < 0.03
}
/// 'CUSTOMER DECLINED ALL' and 'Not done today' are about what stands before them.
fn looked_back(told: &mut [Sentence]) {
    for at in 0..told.len() {
        let (before, rest) = told.split_at_mut(at);
        let one = &mut rest[0];
        let refusal = refusal_in(&one.text);
        // 'New wiper blades, set. Offered, customer said no  34.00': on a crooked photo that is the price of another line.
        let alone = !named(&one.text) && (one.item.price.unwrap_or(0.) == 0. || before.last().is_some_and(|p| p.item == one.item)) && len(&one.text) < 70;
        let elsewhere = re!(r"\belsewhere\b", "i").test(&one.text);
        if !alone || refusal.is_none() && !elsewhere || one.zone == Some(Zone::Said) {
            continue;
        }
        one.is = Nothing;
        let all = re!(r"\b(?:all|these|following|above|items|services|work|both)\b", "i").test(&one.text);
        // The passage it is in, or else the one above.
        let near = before.last().map(|t| t.item.clone());
        let mut found = false;
        for other in before.iter_mut().rev() {
            if other.section != one.section || other.moods.contains(&Mood::Done) && other.is == Did || !all && Some(&other.item) != near.as_ref() {
                break;
            }
            if !matches!(other.is, Did | Wants | Named) {
                continue;
            }
            // Nobody declines what was free, unless the same line says so.
            if other.is == Did && other.item.price.unwrap_or(0.) == 0. && other.item != one.item || look(&other.text) {
                continue;
            }
            if other.item.is_charged == Some(true) {
                if found {
                    break;
                }
                // Nobody pays for what they have declined, so one of the two isn't true.
                if refusal == Some(Refusal::No) && other.is == Did && !OTHER_THING.test(&one.text) {
                    other.zone = Some(Zone::Unclear)
                }
                continue;
            }
            other.is = if elsewhere { Nothing } else { Wants };
            found = true
        }
    }
}
bridge! {
"NEXT_TIME"=>|g|say(serde_json::json!({"$regex":[NEXT_TIME_SOURCE,"i"]})),
"SWAPPED"=>|g|say(serde_json::json!({"$regex":[SWAPPED_SOURCE,"i"]})),

"firstSentence"=>|g|say(first_sentence(&g.get::<String>(0)?)),
"isDeedFirst"=>|g|say(is_deed_first(&g.get::<String>(0)?)),
"toldIn"=>|g|say(told_in(&g.get::<Vec<Item>>(0)?,&g.all(1)?,&g.all(2)?,&g.get(3)?)),
"mentionsDeed"=>|g|say(mentions_deed(&g.get::<String>(0)?)),
}
