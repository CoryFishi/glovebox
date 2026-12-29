use super::{
    job_words::names_part,
    visit_lines::{says, says_only, shape_of},
    visit_moods::{Mood, is_greeting, is_office, moods_of},
};
use crate::js::{
    Re,
    text::{len, trim},
};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;
/// What the headings of a paper say about everything that stands below them.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Zone {
    Work,
    Parts,
    Advice,
    Checks,
    Said,
    Terms,
    Money,
    /// It is a bare name in what somebody wrote down for themselves.
    Note,
    /// Nobody could read the heading, or it stands below a sum that doesn't add up.
    Unclear,
}
use Zone::*;
static RULES: LazyLock<Vec<(Zone, [Re; 2])>> = LazyLock::new(|| {
    vec![
        (
            Advice,
            [
                says(&[
                    "recommendations",
                    "recommendation",
                    "recommended",
                    "recommended services",
                    "recommend",
                    "suggestions",
                    "suggested",
                    "suggest",
                    "suggests",
                    "future",
                    "upcoming",
                    "needs attention",
                    "attention needed",
                    "attention",
                    "we suggest",
                    "we recommend",
                    "declined",
                    "deferred",
                    "not done",
                    "said no",
                    "no thanks",
                    "next visit",
                    "next time",
                    "not today",
                    "not yet",
                    "can wait",
                    "could wait",
                    "next service",
                    "due soon",
                    "coming up",
                    "also bought",
                    "see you again",
                    "decline jobs",
                    "decline services",
                    "decline work",
                    "decline repairs",
                    "decline items",
                    "needs work",
                    "please remember",
                    "please note",
                    "think about",
                    "for your safety",
                    "follow up",
                    "open items",
                    "to do",
                    "still needed",
                    "work needed",
                    "needed repairs",
                    "needs repair",
                    "maintenance due",
                    "services due",
                    "due now",
                    "overdue",
                    "keep an eye",
                    "watch list",
                    "when you come back",
                    "come back",
                    "optional services",
                    "optional work",
                    "optional repairs",
                    "proposed",
                    "proposal",
                    "awaiting approval",
                    "waiting for approval",
                    "waiting on approval",
                    "needs approval",
                    "on hold",
                    "outstanding items",
                    "outstanding work",
                    "outstanding repairs",
                    "outstanding services",
                    "remaining work",
                    "remaining repairs",
                    "remaining items",
                    "unsold",
                    "unfinished",
                    "not performed",
                    "not approved",
                    "not authorized",
                    "refused",
                    "services waived",
                    "waived services",
                    "postponed",
                    "back ordered",
                    "backordered",
                    "on order",
                    "wish list",
                    "when you are ready",
                    "when you re ready",
                    "customer to schedule",
                    "call to schedule",
                    "schedule soon",
                    "urgent",
                    "further work",
                    "further repairs",
                    "also needed",
                    "also needs",
                    "vehicle needs",
                    "car needs",
                    "truck needs",
                    "not included in total",
                    "not included in the total",
                    "advisories",
                    "recommends",
                    "should be done",
                    "to be done",
                    "safety concerns",
                    "items of concern",
                    "service alerts",
                    "health alerts",
                    "no thank you",
                ]),
                says_only(&[
                    "quoted",
                    "quoted today",
                    "quoted work",
                    "quoted services",
                    "quoted repairs",
                    "we quoted",
                    "also quoted",
                    "offered",
                    "offered today",
                    "services offered",
                    "offered services",
                    "also offered",
                    "pending",
                    "pending work",
                    "pending repairs",
                    "pending services",
                    "pending items",
                    "pending approval",
                    "options",
                    "red",
                    "yellow",
                    "amber",
                    "red items",
                    "yellow items",
                    "needs",
                    "watch",
                    "monitor",
                    "caution",
                    "later",
                    "high priority",
                    "priority",
                    "soon",
                ]),
            ],
        ),
        (
            Said,
            [
                says(&[
                    "customer concern",
                    "customer concerns",
                    "customer states",
                    "customer request",
                    "customer requests",
                    "customer comments",
                    "reason for visit",
                    "problem description",
                    "you told us",
                    "what you told us",
                    "service requested",
                    "services requested",
                    "work requested",
                    "requested",
                ]),
                says_only(&[
                    "concern",
                    "concerns",
                    "complaint",
                    "complaints",
                    "symptom",
                    "symptoms",
                    "problem",
                    "cause",
                    "ause",
                    "cuse",
                    "case",
                    "caue",
                    "caus",
                    "request",
                    "state",
                    "reason",
                ]),
            ],
        ),
        (
            Checks,
            [
                says(&[
                    "multi point",
                    "checklist",
                    "check list",
                    "what we checked",
                    "we checked",
                    "checked for you",
                    "courtesy check",
                    "courtesy inspection",
                    "vehicle health",
                    "health check",
                    "health report",
                    "safety items",
                    "emissions items",
                    "report card",
                    "tire pressures",
                    "tread depth",
                    "fluids checked",
                    "under the hood",
                    "under the car",
                    "under the vehicle",
                    "under hood",
                    "under vehicle",
                    "fluid levels",
                    "brakes and tires",
                    "tires and brakes",
                    "points checked",
                    "we looked at",
                    "test results",
                    "inspection results",
                    "inspection report",
                    "vehicle inspection",
                    "inspected",
                    "life percentages",
                    "lights wipers",
                    "inside and",
                    "interior exterior",
                    "what we saw",
                    "what we found",
                    "findings",
                ]),
                says_only(&[
                    "inspection",
                    "inspections",
                    "lights",
                    "fluids",
                    "tires",
                    "brakes",
                    "checks",
                    "results",
                    "interior",
                    "exterior",
                    "inside",
                    "outside",
                    "comments",
                    "notes",
                    "remarks",
                    "technician notes",
                    "tech notes",
                ]),
            ],
        ),
        (
            Work,
            [
                says(&[
                    "services performed",
                    "service performed",
                    "work performed",
                    "work done",
                    "done today",
                    "work completed",
                    "completed work",
                    "services completed",
                    "today s services",
                    "todays services",
                    "services today",
                    "what we did",
                    "what was done",
                    "what i did",
                    "services rendered",
                    "service rendered",
                    "labor performed",
                    "repairs performed",
                    "repairs made",
                    "description of work",
                    "description of service",
                    "description of services",
                    "description of repair",
                    "description of repairs",
                    "service description",
                    "work description",
                    "job description",
                    "labor description",
                    "description of labor",
                    "in the car today",
                    "labor and services",
                    "operations performed",
                ]),
                says_only(&[
                    "service includes",
                    "this service includes",
                    "package includes",
                    "correction",
                    "corrections",
                    "resolution",
                    "labor",
                    "labour",
                    "services",
                    "service",
                    "repairs",
                    "repair",
                    "work",
                    "job",
                    "jobs",
                    "completed",
                    "performed",
                    "today",
                    "operations",
                    "operation",
                    "we did",
                    "service items",
                    "maintenance",
                ]),
            ],
        ),
        (
            Parts,
            [
                says(&["parts used", "parts installed", "parts list", "parts and materials", "parts description", "part description", "parts fitted"]),
                says_only(&["parts", "part", "materials", "products", "merchandise", "part number", "part no", "parts what", "part what"]),
            ],
        ),
        (
            Money,
            [
                says(&["totals", "summary of charges", "payment summary", "payment details", "how you paid"]),
                says_only(&["payment", "payments", "summary", "charges"]),
            ],
        ),
        (
            Terms,
            [
                says(&["terms and conditions", "disclaimer", "warranty information", "return policy", "terms of"]),
                says_only(&["authorization", "terms", "conditions", "warranty", "warranties", "limited warranty", "notice", "important"]),
            ],
        ),
    ]
});
/// 'Failed state inspection for:'
pub fn is_failure(text: &str) -> bool {
    re!(r"^\W*(?:failed\b.*\b(?:for|because of|due to)|(?:reasons? for|cause of) (?:failure|rejection)|failed items|items failed)\W*$", "i").test(text)
}
/// 'Customer states it rattles' and 'Reason for visit: pulls left' are what somebody said, and no headings for the work below them.
static SPOKEN: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\b(?:states?\W+|(?:concerns?|requests?|requested|comments?|visit|description|us)\s*:\s*|requests?\s+(?=(?:an?|that|to|us)\s))(?!(?:and|or|the following|following|these|below|requests?|concerns?|comments?)\b)[a-z]",
        "i",
    )
});
/// It points to what stands below it.
static POINTS: LazyLock<Re> = LazyLock::new(|| Re::new(r"\b(?:these|following|below|items|things|services|repairs|what)\b|:\s*$", "i"));

/// Any other word can be a 'not' that was misread, or tell that it is about something else: 'Recommended by a friend'.
/// 'Recommended repairs' and nothing else.
pub fn is_wish_list(words: &str) -> bool {
    re!(r"^\W*(?:(?:we|the|your|all|other|additional|factory|manufacturer(?:['’]?s)?|maker(?:['’]?s)?|dealer|shop|tech(?:nician)?|services?|repairs?|work|maintenance|items?|jobs?|and|or|of|for|this|vehicle|car|visit|today|now|recommend(?:ed|s|ations?)?|suggest(?:ed|s|ions?)?|needed|needs|required|overdue|due|proposed|advised|optional)(?![a-z])\W*)+$","i").test(words)&&re!(r"\b(?:recommend(?:ed|s|ations?)?|suggest(?:ed|s|ions?)?|needed|needs|required|overdue|due|proposed|advised|optional)\b","i").test(words)
}
/// 'Recommended services performed today'
fn is_settled(words: &str) -> bool {
    re!(r"^\W*(?:(?:we|the|your|all|other|additional|factory|manufacturer(?:['’]?s)?|maker(?:['’]?s)?|dealer|shop|tech(?:nician)?|services?|repairs?|work|maintenance|items?|jobs?|and|or|of|for|this|vehicle|car|visit|today|now|recommend(?:ed|s|ations?)?|suggest(?:ed|s|ions?)?|needed|needs|required|overdue|due|proposed|advised|optional|performed|completed|done|accepted|approved)(?![a-z])\W*)+$","i").test(words)&&re!(r"\b(?:performed|completed|done|accepted|approved)\b","i").test(words)
}
/// What a few words say if they are a heading.
pub fn zone_of(text: &str, is_estimate: bool) -> Option<Zone> {
    let words = re!(r"[-=_*]{3,}.*$").replace(text, "");
    let words = trim(&words);
    if len(words) < 3 || re!(r"\s+").split(words).len() > 9 {
        return None;
    }
    if is_failure(words) {
        return Some(Advice);
    }
    let shape = shape_of(words);
    // An offer in the middle of an invoice is about something else than what was done.
    if !is_estimate && re!(r"^(?:estimate|quote|quotation|estlmate)(?![a-z])").test(&shape) && !shape.contains("total") {
        return Some(Advice);
    }
    let zone = RULES.iter().find(|(_, rules)| rules.iter().any(|r| r.test(&shape)))?.0;
    if zone == Advice && is_settled(words) {
        return Some(Work);
    }
    // 'Loaner declined' and 'Come back soon' stand on many bills, and nothing below them is only recommended.
    if zone == Said && SPOKEN.test(words) || zone == Advice && (is_greeting(words) || is_office(words)) { None } else { Some(zone) }
}
/// 'Your maker suggests these at your mileage. You said no thanks today.'
pub fn opens_advice(text: &str) -> bool {
    if len(text) > 110 || !POINTS.test(text) || names_part(text) || re!(r"\d{3}").test(text) {
        return false;
    }
    let moods = moods_of(text);
    !moods.contains(&Mood::Terms)
        && !moods.contains(&Mood::Said)
        && (moods.contains(&Mood::Not) || moods.contains(&Mood::Wish))
        && !re!(r"\b(?:all|above)\b", "i").test(text)
}
/// Whether these words stand above something, and aren't the first half of 'We recommend replacing it'.
pub fn is_above(text: &str) -> bool {
    !names_part(text) && !re!(r"^(?!\W*what\b).*(?:recommend|suggest|advise)\W*$", "i").test(text) && (zone_of(text, true).is_some() || opens_advice(text))
}
bridge! {
"isFailure"=>|g|say(is_failure(&g.get::<String>(0)?)),
"isWishList"=>|g|say(is_wish_list(&g.get::<String>(0)?)),
"zoneOf"=>|g|or_undefined(zone_of(&g.get::<String>(0)?,g.get(1)?)),
"opensAdvice"=>|g|say(opens_advice(&g.get::<String>(0)?)),
"isAbove"=>|g|say(is_above(&g.get::<String>(0)?)),
}

#[test]
fn work_already_done_is_no_wish_list() {
    assert!(is_wish_list("Recommended maintenance"));
    assert!(!is_wish_list("Recommended services performed today"));
}
