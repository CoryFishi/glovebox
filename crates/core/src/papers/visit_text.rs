//! Makes what shops print in capitals pleasant to read.
use crate::js::{
    Re,
    text::{len, trim},
};
use std::{
    collections::{HashMap, HashSet},
    sync::LazyLock,
};
/// These stay as they are, in any text.
static SHORT: LazyLock<HashSet<&str>> = LazyLock::new(|| {
    r"A/C ABS AC AGM API ASE ATF AWD BMW CCA CV CVT DCT DOHC DOT DTC ECM ECU EGR EV EVAP FR FWD GM GMC HD HEPA HID HP HVAC II III IV LED LF LH LLC LLP LR LT MAF NAPA NGK NTB O2 OBD OE OEM PCM PCV PDI PSI PTU R&R RF RH RL RO RPM RR RV RWD
  SRS SUV TCM TPMS TSB USA USB UV V6 V8 VIN VTEC VTM VW WD WD-40 XL AAA BG BFG KYB MGP TRQ".split_ascii_whitespace().collect()
});
static PROPER_NAMES: LazyLock<HashMap<String, &str>> = LazyLock::new(|| {
    r"Acura Audi Bentley Buick Cadillac Chevrolet Chevy Chrysler Dodge Fiat Ford Genesis Honda Hyundai Infiniti Isuzu Jaguar Jeep Kia Lexus Lincoln Mazda Mercedes Mercury Mini Mitsubishi Nissan Oldsmobile Pontiac Porsche
  Saturn Scion Subaru Suzuki Tesla Toyota Volkswagen Volvo ACDelco Akebono Autolite BFGoodrich Bilstein Bosch Brembo Bridgestone Castrol Champion Continental Cooper Dayco Denso Dexcool Dexron DieHard Dunlop Duracell Duralast
  Duralife Energizer Everstart Exide Falken Firestone Fram Gates Geolandar Goodyear Hankook Havoline Interstate Kendall Kumho Lucas Mercon Michelin Mobil Monroe Moog Motorcraft Nokian Optima Pennzoil Pirelli Prestone Purolator
  Quaker QuickStop Raybestos Shell Supertech SuperTech Toyo Valvoline Wagner Wix Yokohama Zerex Freon Phillips Torx January February March April June July August September October November December Monday Tuesday Wednesday
  Thursday Friday Saturday Sunday".split_ascii_whitespace().map(|s|(s.to_lowercase(),s)).collect()
});
static SMALL: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:a|an|and|at|by|de|for|in|of|on|or|the|to|with|y)$", ""));
fn is_loud(text: &str) -> bool {
    let letters = text.bytes().filter(u8::is_ascii_alphabetic).count();
    letters > 2 && text.bytes().filter(u8::is_ascii_uppercase).count() * 4 > letters * 3
}
/// '10MM' and '5QT', but '5W30' and 'H6' are names.
fn measured(word: &str) -> String {
    re!(r"^(\d+(?:[.,/]\d+)?)(MM|CM|IN|FT|LBS?|QTS?|GAL|OZ|MI|PSI|MO|YR)$", "i")
        .replace_by(word, |m| format!("{} {}", m.or(1), if m.or(2).eq_ignore_ascii_case("psi") { "PSI".into() } else { m.or(2).to_ascii_lowercase() }))
        .into_owned()
}
fn words_of(text: &str, change: impl Fn(&str, usize) -> String) -> String {
    let mut i = 0;
    re!(r##"[^\s,;:()"“”]+"##, "g")
        .replace_by(text, |m| {
            i += 1;
            change(m.all(), i - 1)
        })
        .into_owned()
}
fn calm(word: &str, _: usize) -> String {
    let bare = word.trim_end_matches(['.', '!', '?', '*']);
    let end = &word[bare.len()..];
    if SHORT.contains(bare.to_uppercase().as_str()) {
        return word.into();
    }
    if bare.bytes().any(|c| c.is_ascii_digit()) {
        return measured(bare) + end;
    }
    let lower = bare.to_lowercase();
    PROPER_NAMES.get(&lower).copied().unwrap_or(&lower).to_owned() + end
}
/// The code of a fault begins with a letter and a zero: 'Po171' is one that was read wrong.
fn coded(text: &str) -> String {
    re!(r"\b([PBCU])[Oo](\d{3})\b", "g").replace(text, "$10$2").into_owned()
}
fn upper(text: &str) -> String {
    re!(r"^[^A-Za-z\d]*[a-z]").replace_by(text, |m| m.all().to_uppercase()).into_owned()
}
fn clean(text: &str) -> String {
    trim(&re!(r"\s+", "g").replace(text, " ")).replace('\'', "’")
}
/// 'REPLACED LEFT FRONT WHEEL HUB' becomes 'Replaced left front wheel hub'. What isn't in capitals stays as it is.
pub fn sentence_of(text: &str) -> String {
    let clean = coded(&clean(text));
    if is_loud(&clean) { upper(&re!(r"([.!?] +)([a-z])", "g").replace_by(&words_of(&clean, calm), |m| m.all().to_uppercase())) } else { upper(&clean) }
}
/// 'BIG BUCK OIL & LUBE' becomes 'Big Buck Oil & Lube', and 'Ocotillo Flats HONDA' has its make in larger letters only on paper.
pub fn name_of(text: &str) -> String {
    let clean = clean(text);
    if !is_loud(&clean) {
        return re!(r"(?<![\w-])[A-Z]{3,}(?![\w-])", "g")
            .replace_by(&clean, |m| PROPER_NAMES.get(&m.all().to_lowercase()).copied().unwrap_or(m.all()))
            .into_owned();
    }
    words_of(&clean, |word, i| {
        let small = word.to_lowercase();
        if re!(r"^\d+(?:st|nd|rd|th)$").test(&small) {
            return small;
        }
        if word.bytes().any(|c| c.is_ascii_digit()) {
            return re!(r"(?<=\d-)[A-Z]{4,}$").replace_by(word, |m| name_of(m.all())).into_owned();
        }
        if SHORT.contains(word) || (len(&small) < 4 && !re!(r"[aeiouy]").test(&small)) {
            return word.into();
        }
        if i > 0 && SMALL.test(&small) {
            return small;
        }
        PROPER_NAMES.get(&small).map_or_else(|| re!(r"(^|[-/.])([a-z])", "g").replace_by(&small, |m| m.all().to_uppercase()).into_owned(), |n| (*n).into())
    })
}
/// 'DISK, FR. BRAKE', 'SHOCK ABSORBER UNIT, L. RR.' and 'STRUT ASSY-FR,RH' are names from a catalog.
static CATALOG: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?!(?:tires?|wheels?)\b)[a-z/&. ]{3,}[,-].*\b(?:FR|RR)\b", "i"));
static AXLE: LazyLock<Re> = LazyLock::new(|| Re::new(r"\b([RL])\.? ?(?=(?:FR|RR)\b)|\b(FR|RR)\b\.?(?: ([RL])\b(?!\/)\.?)?", "gi"));
/// Brakes are done on both sides, and two shocks don’t fit into one corner.
static BOTH_SIDES: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\b()(FR|RR)\b\.?(?= (?:(?:disc|disk|drum|wheel|brake|brk|shock|strut|axle|suspension|coil|leaf) )*(?:brakes?|brk|pads?|shoes?|rotors|discs|disks|drums|shocks|struts|absorbers|tires|wheels|calipers|springs|hoses|bearings|hubs|axles|links|sensors|bushings|mounts)\b)",
        "gi",
    )
});
/// 'FR' and 'RR' are only the front and the rear there, and next to each other. Beside 'LF' or 'LR' they are corners.
pub fn axles_out(name: &str) -> String {
    if re!(r"\b(?:LF|RF|LR|FL|RL)\b").test(name) {
        return name.into();
    }
    let pair = re!(r"\b(?:FR|FRT|FRONT)\b.*\bRR\b|\bRR\b.*\b(?:FR|FRT|FRONT)\b", "i").test(name);
    // As loud as the rest, so that sentence_of still sees that all of it is in capitals.
    let loud = is_loud(name);
    let rule = if pair || CATALOG.test(name) { &AXLE } else { &BOTH_SIDES };
    rule.replace_by(name, |m| {
        let side = if m.get(1).filter(|s| !s.is_empty()).unwrap_or(m.or(3)).eq_ignore_ascii_case("r") { "right" } else { "left" };
        let words = if let Some(axle) = m.get(2) {
            let place = if axle.eq_ignore_ascii_case("fr") { "front" } else { "rear" };
            if m.get(3).is_some() { format!("{place} {side}") } else { place.into() }
        } else {
            format!("{side} ")
        };
        if loud { words.to_uppercase() } else { words }
    })
    .into_owned()
}
/// 'LF wheel bearing' becomes 'left front wheel bearing'.
pub fn sides_out(text: &str) -> String {
    let loud = is_loud(text);
    re!(r"\b(?:LF|RF|LR|RR|FL|FR|RL|LH|RH|FRT)\b", "g")
        .replace_by(&axles_out(text), |m| {
            let side = match m.all() {
                "LF" => "left front",
                "RF" => "right front",
                "LR" => "left rear",
                "RR" => "right rear",
                "FL" => "front left",
                "FR" => "front right",
                "RL" => "rear left",
                "LH" => "left",
                "RH" => "right",
                "FRT" => "front",
                other => other,
            };
            if loud { side.to_uppercase() } else { side.into() }
        })
        .into_owned()
}
bridge! {"sentenceOf"=>|g|say(sentence_of(&g.get::<String>(0)?)),
"nameOf"=>|g|say(name_of(&g.get::<String>(0)?)),
"axlesOut"=>|g|say(axles_out(&g.get::<String>(0)?)),
"sidesOut"=>|g|say(sides_out(&g.get::<String>(0)?)),}
