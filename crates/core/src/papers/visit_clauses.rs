//! Cuts a line where something new begins, but not where one word at the end goes for all: 'left and right struts', 'engine and transmission mounts'.
use crate::js::{Caps, Re, text::trim};
use std::sync::LazyLock;

static CUT: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?:,(?!\d)|[;\t])\s*|\s(?:and|&|\+|[-–—])\s", "gi"));
/// Which one of several it is. Alone, such a word names nothing.
static ENDS_IN_SIDE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<![a-z\d])(?:front|frt|rear|left|lft|right|rgt|upper|lower|inner|outer|driver(?:['’]?s)?|passenger(?:['’]?s)?|side|high|low|upstream|downstream|[lr][fr]|fr|[lr]h|[flr]|(?<!cylinder )head|tail|fog|cabin|interior|pollen|air|fuel|drive|timing|accessory)\W*$",
        "i",
    )
});
static IS_SIDE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:front|frt|rear|left|lft|right|rgt|upper|lower|inner|outer|driver(?:['’]?s)?|passenger(?:['’]?s)?|side|high|low|upstream|downstream|[lr][fr]|fr|[lr]h|[flr]|(?<!cylinder )head|tail|fog|cabin|interior|pollen|air|fuel|drive|timing|accessory)$",
        "i",
    )
});
/// What was done, and words that don't tell to what.
static FILLER: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:|[a-z]{2,}ed|re(?:place|pair|build|set|new)|install|change|swap|fit|put|took|off|out|on|in|new|used|oem|the|both|all|two|four|\d+|of|for|with|sets?|pairs?|we|i|tech|then|also|and)$",
        "i",
    )
});
static DEED: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^\W*(?:(?:then|also)\s+)?(?:[a-z]{2,}ed|re(?:place|pair|build|set|new|fill|charge)|install|change|clean|adjust|check|inspect|align|balance|rotate|flush|test|top|put|set|did|perform|r ?[&/+] ?[ri])\b",
        "i",
    )
});

/// Behind another mark, nothing goes on.
fn list(mark: &str) -> bool {
    re!(r"^(?:,|\s(?:and|&|\+)\s)", "i").test(mark)
}
fn only_side(words: &str) -> bool {
    ENDS_IN_SIDE.test(words)
        && re!(r"[^a-z\d'’]+", "i").split(&re!(r"\bengine (?=air\b)", "i").replace(words, "")).iter().all(|w| IS_SIDE.test(w) || FILLER.test(w))
}
/// What ends in one of the kinds could be a thing of its own. With others and one of the things behind it, it is only which one.
static SHARED: LazyLock<Vec<(Re, Re)>> = LazyLock::new(|| {
    vec![
        (
            Re::new(r"(?<![a-z])(?:engine|motor|transmission|trans|differential|diff|transfer|case|brake|power|steering|axle|gear)\W*$", "i"),
            Re::new(
                r"^(?:(?:front|rear|manual|automatic|auto|clutch|engine|motor|transmission|trans|differential|diff|transfer|case|brake|power|steering|axle|gear)(?:\s*,\s*(?:(?:and|&)\s+)?|\s+(?:and|&|\+)\s+|\s+))+(?:(?:fluid|oil|lube|lubricant)s?)(?![a-z])",
                "i",
            ),
        ),
        (Re::new(r"(?<![a-z])(?:clutch)\W*$", "i"), Re::new(r"^brake\s+(?:fluids?)(?![a-z])", "i")),
        (Re::new(r"(?<![a-z])(?:engine)\W*$", "i"), Re::new(r"^(?:cabin|pollen)\s+(?:(?:and|&|air|fuel|oil)\s+)*(?:filters?)(?![a-z])", "i")),
        (
            Re::new(r"(?<![a-z])(?:(?:cabin|pollen)(?: air)?, engine)\W*$", "i"),
            Re::new(r"^(?:(?:air|fuel|oil)(?:\s*,\s*(?:(?:and|&)\s+)?|\s+(?:and|&|\+)\s+|\s+))+(?:filters?)(?![a-z])", "i"),
        ),
        (
            Re::new(
                r"(?<![a-z])(?:brake|turn|signal|stop|marker|license|plate|dome|map|reverse|back ?up|parking|corner|light|lamp|beam|head ?lights?|tail ?lights?)\W*$",
                "i",
            ),
            Re::new(
                r"^(?:(?:front|frt|rear|left|lft|right|rgt|upper|lower|inner|outer|driver(?:['’]?s)?|passenger(?:['’]?s)?|side|high|low|upstream|downstream|[lr][fr]|fr|[lr]h|[flr]|(?<!cylinder )head|tail|fog|cabin|interior|pollen|air|fuel|drive|timing|accessory|brake|turn|signal|stop|marker|license|plate|dome|map|reverse|back ?up|parking|corner|light|lamp|beam|head ?lights?|tail ?lights?)(?:\s*,\s*(?:(?:and|&)\s+)?|\s+(?:and|&|\+)\s+|\s+))+(?:(?:bulb|light|lamp)s?)(?![a-z])",
                "i",
            ),
        ),
        // But 'alternator and drive belts' are an alternator and belts.
        (
            Re::new(r"(?<![a-z])(?:alternator|generator)\W*$", "i"),
            Re::new(r"^(?:(?:power steering|p\/s|a\/?c|fan)\s+(?:(?:and|&)\s+)?){1,2}(?:belts)(?![a-z])", "i"),
        ),
        // Of these, no job asks for more than the words of the paper.
        (
            Re::new(
                r"(?<![a-z])(?:engine|motor|transmission|trans|differential|diff|case|brake|clutch|steering|axle|radiator|heater|coolant|oil|battery|starter|alternator|doors?|windows?|trunk|hood|lift ?gate|tail ?gate|hatch|covers?|manifold|intake|exhaust|cam|crank|cam ?shaft|crank ?shaft|vacuum|a\/?c|condenser|evaporator|compressor|shifter|parking|oxygen|knock|abs|speed|temperature|temp|pressure|turbo|seat|mirror|sun ?roof|bumper|fender)\W*$",
                "i",
            ),
            Re::new(
                r"^(?:(?:front|frt|rear|left|lft|right|rgt|upper|lower|inner|outer|driver(?:['’]?s)?|passenger(?:['’]?s)?|side|high|low|upstream|downstream|[lr][fr]|fr|[lr]h|[flr]|(?<!cylinder )head|tail|fog|cabin|interior|pollen|air|fuel|drive|timing|accessory|engine|motor|transmission|trans|differential|diff|transfer|case|brake|power|steering|axle|gear|radiator|heater|coolant|oil|doors?|windows?|trunk|hood|intake|exhaust|cam ?shaft|crank ?shaft|vacuum)(?:\s*,\s*(?:(?:and|&)\s+)?|\s+(?:and|&|\+)\s+|\s+))*(?:(?!(?:and|with|for|new|(?!speed)[a-z]{2,}ed|re(?:place|pair|build|set)|install|change|clean|adjust|check|inspect|test)\s)[a-z\d/'’-]+\s+){1,3}(?:(?:line|hose|cable|wire|mount|seal|gasket|switch|sensor|motor|handle|hinge|strut|spring|bushing|bearing|boot|latch|lock|pan|bracket|pipe|tube|pump|cap|actuator|regulator|solenoid|module|cooler|shield|panel|glass|relay|connector|harness)(?:e?s)?)(?![a-z])",
                "i",
            ),
        ),
    ]
});
/// The words on both sides of a mark.
fn around<'a>(m: &Caps<'a>) -> (&'a str, &'a str) {
    (&m.input()[..m.start()], &m.input()[m.end()..])
}
fn shared(m: &Caps) -> bool {
    let (before, behind) = around(m);
    list(m.all())
        && SHARED.iter().any(|(kind, rest)| {
            let Some(own) = kind.exec(before) else { return false };
            let Some(found) = rest.exec(behind) else { return false };
            // 'Replaced transmission and transmission fluid'
            !re!("[^a-z]+").split(&found.all().to_lowercase()).contains(&trim(own.all()).to_lowercase().as_str())
        })
}
/// 'Engine and transmission mounts' and 'radiator and heater hoses' are neither about an engine nor about a radiator.
pub fn is_pair(text: &str) -> bool {
    CUT.all(text).any(|m| shared(&m))
}
pub fn clauses_in(text: &str) -> Vec<String> {
    let mut out = vec![];
    let mut start = 0;
    for m in CUT.all(text) {
        let (before, behind) = around(&m);
        // And 'struts left and right'
        if list(m.all())
            && ENDS_IN_SIDE.test(before)
            && !DEED.test(behind)
            && (CUT.split(before).last().is_some_and(|s| only_side(s)) || !m.all().starts_with(',') && CUT.split(behind).first().is_some_and(|s| only_side(s)))
            || shared(&m)
        {
            continue;
        }
        out.push(text[start..m.start()].into());
        start = m.end()
    }
    out.push(text[start..].into());
    out
}
/// 'Replaced front'
pub fn names_no_thing(clause: &str) -> bool {
    only_side(clause) && re!(r"\b(?:replac|install|chang|swapp?)", "i").test(clause)
}
bridge! {
"isPair"=>|g|say(is_pair(&g.get::<String>(0)?)),
"clausesIn"=>|g|say(clauses_in(&g.get::<String>(0)?)),
"namesNoThing"=>|g|say(names_no_thing(&g.get::<String>(0)?)),
}
