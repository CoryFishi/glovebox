//! What the comments in a report about a used car say.
use super::{
    history_heads::Bit,
    table_work::work_in,
    visit_text::sentence_of,
    visit_words::{Speller, alike, speller},
};
use crate::{
    js::text::{slice, trim, without_accents},
    vin::without_vin,
};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

/// Two lines like that, and a paper is such a report.
pub static OF_REPORT: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:carfax|autocheck|vehicle history report|vehicle serviced|vehicle offered for sale|motor vehicle dep\w*|(?:title|registration) (?:issued|or registration|event)|titled or registered|odometer reading reported|purchase reported|owner reported|(?:accident|damage) reported)\b",
        "i",
    )
});
/// `serviced`: a shop did something, but nobody knows what. `harm`: accidents, damage and thefts. `rollback`: the mileage may be a lie.
/// `filed`: titles, owners and sales. `aside`: what the service tells everybody. `other`: nobody could say.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Topic {
    Work,
    Serviced,
    Harm,
    Recall,
    Rollback,
    Filed,
    Aside,
    Other,
}
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Item {
    pub text: String,
    pub sure: f64,
    pub topic: Topic,
}

static BULLET: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^[\s•·*▪◦‣+–—.-]+(?=\S)", ""));
/// Pages from the web leave the names of their pictures behind.
pub static PICTURE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\S+\.(?:svg|png|gif|jpe?g)\b", "gi"));
pub fn is_picture(text: &str) -> bool {
    trim(&PICTURE.replace(text, "")).is_empty()
}
/// One letter is what is left of the picture beside it: 'X Vehicle serviced'
static ICON: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^\S (?=(?:vehicle|accident|damage|title|registration|manufacturer|salvage|odometer)\b)", "i"));
/// '(Title #:12345)'
static REFERENCE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\((?:[^()]*#[^()]*|leased vehicle)\)", "gi"));
/// Below a theft stands whom to call.
static PHONE: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*(?:\d{3}\W{1,2})?\d{3}[-. ]\d{4}(?: ?(?:x|ext)\.? ?\d+)?\W*$", "i"));

/// The comments about one day. Many of them take more than one line.
pub fn items_in(lines: &[Bit]) -> Vec<Item> {
    let mut items: Vec<Bit> = vec![];
    for line in lines {
        let text = without_accents(&without_vin(&line.text));
        let text = PICTURE.replace(&text, "");
        let text = REFERENCE.replace(&text, " ");
        let text = re!(r"\b[QO0]il\b", "g").replace(&text, "Oil");
        let text = re!(r"(?<=[a-z]{2})\.(?= [a-z])", "g").replace(&text, "");
        let text = re!(r"\s+", "g").replace(&text, " ");
        let text = ICON.replace(trim(&text), "");
        // Three letters are what is left of a logo.
        if !re!(r"[a-z]{2}|\d", "i").test(&text) || re!(r"^[A-Z]{1,3}$").test(&text) || PHONE.test(&text) {
            continue;
        }
        if let Some(last) = items.last_mut().filter(|last| goes_on(&last.text, &text)) {
            if !last.text.ends_with('/') {
                last.text.push(' ')
            }
            last.text.push_str(&text);
            last.sure = last.sure.min(line.sure);
        } else {
            items.push(Bit { text: BULLET.replace(&text, "").into_owned(), sure: line.sure })
        }
    }
    items
        .into_iter()
        .map(|bit| {
            // A long text is cut off somewhere: '… STEERING WHEEL (V'
            let text = re!(r" ?\(\w{0,3}$").replace(&bit.text, "").into_owned();
            Item { topic: topic_of(&text), text, sure: bit.sure }
        })
        .collect()
}
static IN_CAPITALS: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^[^a-z]+$", ""));
/// In capitals, 'Recall #7Q2 REPLACE WIPER' goes on with 'MOTOR', and 'REGISTRATION' with 'EVENT/RENEWAL'.
fn goes_on(text: &str, next: &str) -> bool {
    !BULLET.test(next)
        && (re!(r"^[a-z(]").test(next)
            || re!(r"(?:[,/&-]|\b(?:and|or|with|of|for|the|to|in|on|a|at|by|from|as|satisfaction))$", "i").test(text)
            || (IN_CAPITALS.test(next) && (re!(r"#\w+[^a-z]*$").test(text) || (IN_CAPITALS.test(text) && re!(r"^\S+$").test(next)))))
}
const WORDS: &[&str] = &[
    "vehicle",
    "serviced",
    "title",
    "titled",
    "registration",
    "registered",
    "issued",
    "updated",
    "reported",
    "accident",
    "damage",
    "collision",
    "emissions",
    "emission",
    "inspection",
    "performed",
    "completed",
    "replace",
    "replaced",
    "repair",
    "repaired",
    "check",
    "checked",
    "change",
    "changed",
    "rotate",
    "rotated",
    "balance",
    "balanced",
    "mounted",
    "service",
    "maintenance",
    "recommended",
    "manufacturer",
    "recall",
    "retail",
    "safety",
    "odometer",
    "reading",
    "purchase",
    "offered",
    "listed",
    "auction",
    "inventory",
    "rollback",
    "potential",
    "mileage",
    "flushed",
    "cleaned",
    "drained",
    "aligned",
    "adjusted",
    "installed",
    "inspected",
    "tested",
    "passed",
    "failed",
    "available",
    "location",
    "severity",
];
static SPELLING: LazyLock<Speller> = LazyLock::new(|| {
    let mut spelling = speller(None);
    for word in WORDS {
        spelling.learn(word, None)
    }
    spelling
});
/// Small letters, and one of them can have been misread: 'Titied or registered'
fn mended(text: &str) -> String {
    re!(r"[a-z|!\d]{5,}", "g")
        .replace_by(&text.to_lowercase().replace('’', "'"), |m| {
            let shape = alike(m.all());
            SPELLING.exact(&shape).map(str::to_owned).or_else(|| SPELLING.almost(&shape)).unwrap_or_else(|| m.all().into())
        })
        .into_owned()
}
static ASIDE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^[\W\d]*(?:click|call|learn|leam|locate|looks like|get (?:this|your)|avoid|there (?:is|are)|tell us|view|status|original window|(?:low|high) mileage|damage (?:severity|location)|have questions|manufacturer recommended|maintenance schedules?|please|or by|carf ?ax|auto ?check|accident (?:&|and) damage$|information$)\b|\btips$",
        "",
    )
});
/// What a picture of the damage is labeled with.
static SCALE: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*(?:(?:mi ?nor|moderate|s ?e ?vere|front|rear|left|right)\b\W*)+$", ""));
static TO_ALL: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:may|can|will|should|would|usually|you|your|you're|we|i|carfax|autocheck)\b", ""));
static IS_SO: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:is|are|has been|have been)\b", ""));
static ROLLBACK: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\broll ?back\b|\bnot actual mile|\bmileage inconsisten|\bodometer (?:discrepancy|problem|tamper)", ""));
static RECALL: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\brecall?s?\b|\bnhtsa\b|\b(?:satisfaction|service) (?:program|campaign)\b|\b(?:program|campaign) #", ""));
/// Sure to be about harm, even if somebody 'inspected' or 'repaired' it.
static LOSS: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:total(?:ed)?|insurance) loss\b|\bprior damage\b|\brepairs? found\b", ""));
static FILED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\bexempt\b|\btitle[ds]?\b|\bregist(?:ration|ered)\b|\bliens?\b|\bowner (?:reported|change)|\b(?:new|first|second|third) owner\b|\bcolor noted\b|\bfor sale\b|\bsold\b|\bpurchase reported\b|\bretail price\b|\bmanufacturer's suggested\b",
        "",
    )
});
static DEED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:replaced|repaired|fixed|checked|changed|exchanged|rotated|balanced|mounted|performed|completed|flushed|cleaned|reset|serviced|aligned|adjusted|installed|inspected|lubricated|greased|tested|(?:re)?programmed|updated|upgraded|(?:re)?charged|evacuated|resurfaced|machined|drained|(?:re)?filled|topped|bled|tightened|torqued|washed|waxed|polished|detailed|removed|patched|plugged|welded|calibrated|measured|overhauled|(?<=[a-z)] )rebuilt|(?:re)?painted|refinished|tinted|etched|treated|applied|diagnosed|scanned|sealed|secured|swapped|passed|failed)\b",
        "",
    )
});
static ONLY_SERVICED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*(?:(?:vehicle|car|truck) )?serviced\W*$", ""));
static HARM: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:accidents?|damaged?|collisions?|collided|impact(?:ed)?|air ?bags?|towed|stolen|theft|recovered|flood(?:ed)?|fire|hail|vandali\w+|struck|rollover|overturned|disabling|disabled|drivable)\b",
        "",
    )
});
static ALSO_FILED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:auctions?|inventory|leas(?:e|ed|ing)|rental|fleet|salvaged?|junk\w*|scrap\w*|dismantled|rebuil\w+|reconstructed|manufactured|shipped|export\w*|import\w*|repossess\w*|certified|mechanical limits|correct\w*|odometer|mileage reported|plates?|purchased?|offered|listed|dealer vehicle|donated|abandoned|commercial|taxi|police|government|corporate|lemon|buyback|duplicate|to record)\b",
        "",
    )
});

fn topic_of(text: &str) -> Topic {
    use Topic::*;
    let said = mended(text);
    let s = said.as_str();
    let is_long = s.split(' ').count() > 5;
    if ASIDE.test(s) || SCALE.test(s) || (is_long && (TO_ALL.test(s) || (IS_SO.test(s) && !HARM.test(s)))) {
        return Aside;
    }
    if ROLLBACK.test(s) {
        return Rollback;
    }
    if RECALL.test(s) {
        return if DEED.test(s) { Work } else { Recall };
    }
    if LOSS.test(s) {
        return Harm;
    }
    if FILED.test(s) {
        return Filed;
    }
    if ONLY_SERVICED.test(s) {
        return Serviced;
    }
    if DEED.test(s) {
        return Work;
    }
    if HARM.test(s) {
        return Harm;
    }
    if ALSO_FILED.test(s) {
        return Filed;
    }
    if !work_in(text).jobs.is_empty() { Work } else { Other }
}

#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recall {
    /// The number that the manufacturer gave it, and the one of the agency.
    pub numbers: Vec<String>,
    /// 'Recall 7Q2: replace wiper motor. NHTSA 26V000.'
    pub text: String,
}

/// What has to be fixed. `null` if there is no number to ask a dealer about.
pub fn recall_in(items: &[Item]) -> Option<Recall> {
    let texts: Vec<_> = items.iter().map(|i| i.text.as_str()).collect();
    let found = texts.iter().find_map(|t| re!(r"\brecall?\W*(?:(?:no|number)\b\W*)?#\W*([a-z\d-]+)\W*(.*)$", "i").exec(t));
    let number = found.as_ref().and_then(|m| m.get(1));
    let words = found.as_ref().map_or("", |m| m.or(2));
    let all = texts.join("\n");
    let campaign = re!(r"\bnhtsa\b\D{0,12}?(\d\d[a-z]-?\d{3})", "i").exec(&all).and_then(|m| m.get(1));
    if number.is_none() && campaign.is_none() {
        return None;
    }
    // '2020-2022MY OUTBACK' only says which cars have it.
    let words = re!(r"(?<=\b(?:19|20)\d\d) ?MY\b", "g").replace(words, "");
    let mut parts = re!(r", *").split(&words);
    if parts.len() > 1 {
        parts.retain(|p| !re!(r"^(?:19|20)\d\d\b").test(p));
    }
    let what = sentence_of(&parts.join(", "));
    let what = re!(r"^[A-Z](?=[a-z])").replace_by(&what, |m| m.all().to_lowercase());
    // Most of them have 'Status: Remedy Available'.
    let status =
        texts.iter().filter_map(|t| re!(r"^\W*status\W+(.*)$", "i").exec(t)?.get(1)).find(|s| !s.is_empty() && !re!(r"^remedy (?:is )?available", "i").test(s));
    let mut title = String::from("Recall");
    if let Some(n) = number {
        title.push(' ');
        title.push_str(n)
    }
    if !what.is_empty() {
        title.push_str(": ");
        title.push_str(&what)
    }
    let mut phrases = vec![title];
    if let Some(c) = campaign {
        phrases.push(format!("NHTSA {c}"))
    }
    if let Some(s) = status {
        phrases.push(sentence_of(s))
    }
    let text = phrases.iter().map(|s| re!(r"\.*$").replace(s, ".")).collect::<Vec<_>>().join(" ");
    Some(Recall { numbers: [number, campaign].into_iter().flatten().map(str::to_uppercase).collect(), text: slice(&text, 0, Some(500)).into() })
}

bridge! {
    "isPicture" => |given| say(is_picture(&given.get::<String>(0)?)),
    "itemsIn" => |given| say(items_in(&given.get::<Vec<Bit>>(0)?)),
    "recallIn" => |given| say(recall_in(&given.get::<Vec<Item>>(0)?)),

    "OF_REPORT" => |given| say(serde_json::json!({"$regex":[r"\b(?:carfax|autocheck|vehicle history report|vehicle serviced|vehicle offered for sale|motor vehicle dep\w*|(?:title|registration) (?:issued|or registration|event)|titled or registered|odometer reading reported|purchase reported|owner reported|(?:accident|damage) reported)\b","i"]})),
    "PICTURE" => |given| say(serde_json::json!({"$regex":[r"\S+\.(?:svg|png|gif|jpe?g)\b","gi"]})),
}
