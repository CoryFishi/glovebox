use crate::js::Re;
use std::sync::LazyLock;

/// What can stand before the same word, and that word: 'engine and transmission mounts' are the mounts of both.
const PAIRS: &[(&str, &str)] = &[
    (r"engine|motor|trans(?:mission)?|transfer case|diff(?:erential)?|brake|clutch|(?:power )?steering", r"fluids?|oils?"),
    (r"engine|motor|trans(?:mission)?|shock|strut", r"mounts?"),
    (r"radiator|heater|coolant|vacuum|fuel|brake|ac|a\/c|(?:power )?steering", r"hoses?|lines?"),
    (r"water|fuel|oil|vacuum|(?:power )?steering", r"pumps?"),
    (r"crank(?:shaft)?|cam(?:shaft)?|o2|oxygen|abs|maf|map|knock|speed|tps", r"sensors?"),
    (r"crank(?:shaft)?|cam(?:shaft)?|axle|pinion|transfer case|door|trunk|hood|window", r"seals?"),
    (r"valve cover|oil pan|intake|exhaust|head|timing cover|trans(?:mission)? pan|thermostat", r"gaskets?"),
    (r"head|tail|brake|fog|turn|marker|dome|reverse|back-?up|license plate|plate", r"(?:lights?|lamps?)(?: bulbs?)?|bulbs?"),
    (r"ac|a\/c|alternator|fan|(?:power )?steering|p\/s", r"belts?"),
    (r"timing|serpentine|drive|accessory|fan|balance(?: shaft)?", r"belts?"),
    (r"oil|air|cabin(?: air)?|fuel|gas|trans(?:mission)?", r"filters?"),
    (r"door|trunk|hood|window|(?:tail|lift) ?gate", r"locks?|hinges?|latch(?:es)?|handles?|motors?|switch(?:es)?|regulators?"),
];
static RULES: LazyLock<Vec<(Re, Re)>> = LazyLock::new(|| {
    PAIRS
        .iter()
        .map(|(before, word)| {
            (
                Re::new(format!(r"\b((?:(?:{before}), ?)*(?:{before}) ?(?:and|&|/) ?)(?=({before}) ({word})\b)"), "gi"),
                Re::new(format!(r"\b(?:{before})(?= ?(?:,|and\b|&|/))"), "gi"),
            )
        })
        .collect()
});

/// Says a word that several things share with each of them: 'engine mounts and transmission mounts'.
pub fn spelled_out(words: &str) -> String {
    let mut text = words.to_owned();
    for (rule, each) in RULES.iter() {
        if let std::borrow::Cow::Owned(next) = rule.replace_by(&text, |found| {
            let (list, last, word) = (found.all(), found.or(2), found.or(3));
            // 'Radiator and radiator hoses'
            if list.to_lowercase().contains(&last.to_lowercase()) {
                return list.to_owned();
            }
            each.replace_by(list, |m| {
                let one = m.all();
                let what = if re!("^(?:engine|motor)$", "i").test(one) && re!("^fluids?$", "i").test(word) { "oil" } else { word };
                format!("{one} {what}")
            })
            .into_owned()
        }) {
            text = next
        }
    }
    text
}
bridge! {
    "spelledOut" => |given| say(spelled_out(&given.get::<String>(0)?)),
}
