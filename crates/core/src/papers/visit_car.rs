//! Which car a paper is about, as far as it says so. Its VIN is in visit_vin.
use super::{
    job_words::{mentions_in, names_part},
    paper::{CarOnPaper as Car, RowOnPaper},
    visit_lines::*,
    visit_text::name_of,
    visit_words::{Speller, speller},
};
use crate::{
    js::{
        Re,
        text::{len, slice, upper_first},
    },
    makes::MODELS,
};
use std::{collections::HashMap, sync::LazyLock};
/// What dealers and the police write for them.
const SHORT_MAKES: &[(&str, &str)] = &[
    ("acur", "Acura"),
    ("buic", "Buick"),
    ("cadi", "Cadillac"),
    ("chev", "Chevrolet"),
    ("chevy", "Chevrolet"),
    ("chry", "Chrysler"),
    ("dodg", "Dodge"),
    ("hond", "Honda"),
    ("hyun", "Hyundai"),
    ("hyund", "Hyundai"),
    ("infi", "Infiniti"),
    ("lexs", "Lexus"),
    ("linc", "Lincoln"),
    ("mazd", "Mazda"),
    ("merz", "Mercedes-Benz"),
    ("mercedes", "Mercedes-Benz"),
    ("mits", "Mitsubishi"),
    ("mitsu", "Mitsubishi"),
    ("niss", "Nissan"),
    ("olds", "Oldsmobile"),
    ("pont", "Pontiac"),
    ("suba", "Subaru"),
    ("subar", "Subaru"),
    ("toyt", "Toyota"),
    ("toyo", "Toyota"),
    ("volk", "Volkswagen"),
    ("volks", "Volkswagen"),
    ("vw", "Volkswagen"),
    ("volv", "Volvo"),
];
fn squash(text: &str) -> String {
    text.to_lowercase().chars().filter(char::is_ascii_alphanumeric).collect()
}
struct Cars {
    makes: Names,
    models: Names,
    make_of: HashMap<&'static str, &'static str>,
}
static CARS: LazyLock<Cars> = LazyLock::new(|| {
    let mut makes = Names::new();
    let mut models = Names::new();
    let mut make_of = HashMap::new();
    for (&make, &its) in MODELS.iter() {
        makes.learn(make, make);
        for model in its.split(',') {
            models.learn(model, model);
            make_of.entry(model).or_insert(make);
        }
    }
    for &(short, make) in SHORT_MAKES {
        makes.learn(short, make)
    }
    Cars { makes, models, make_of }
});
/// Finds a name as it is written, or by the look of its letters: on a photo, an 'IS25O' is an 'IS250'.
struct Names {
    written: HashMap<String, &'static str>,
    seen: Speller,
}
impl Names {
    fn new() -> Self {
        Self { written: HashMap::new(), seen: speller(None) }
    }
    fn learn(&mut self, name: &str, means: &'static str) {
        let key = squash(name);
        // By its look, a 'GLI' would be a '911', and a 'CX-60' a 'CX-90'.
        if !name.contains('9') {
            self.seen.learn(&key, Some(means))
        }
        self.written.insert(key, means);
    }
    fn find(&self, text: &str) -> Option<(String, bool)> {
        let key = squash(text);
        if key.len() <= 1 {
            return None;
        }
        if let Some(&s) = self.written.get(&key) {
            return Some((s.into(), true));
        }
        let shape: String = key
            .chars()
            .map(|c| match c {
                '0' => 'o',
                '1' | 'i' => 'l',
                '5' => 's',
                '6' => 'g',
                '8' => 'b',
                '2' => 'z',
                _ => c,
            })
            .collect();
        if let Some(s) = self.seen.exact(&shape) { Some((s.into(), true)) } else { self.seen.almost(&shape).map(|s| (s, false)) }
    }
}
/// '1500 SILVERADO' is no Ram, and '95 CONTOUR' no Saab 9-5: these need their make.
fn is_number(model: &str) -> bool {
    re!(r"^[\d-]+$").test(model)
}
/// Models with the name of a town, or of something else that shops and streets are named after.
static WORDS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:Accent|Armada|Ascent|Atlas|Aura|Avalanche|Avalon|Aviator|Beetle|Blazer|Bolt|Breeze|Bronco|Caliber|Canyon|Caravan|Carnival|Century|Challenger|Charger|Cherokee|Clarity|Colorado|Commander|Compass|Continental|Cooper|Countryman|Dakota|Dart|Defender|Discovery|Durango|Echo|Eclipse|Edge|Element|Enclave|Encore|Eos|Escalade|Escape|Expedition|Explorer|Express|Fiesta|Fit|Flex|Focus|Forte|Frontier|Fusion|Gladiator|Golf|Grand Prix|Highlander|Hornet|Insight|Integra|Ion|Jimmy|Journey|Juke|Kicks|Kona|Lancer|Leaf|Legacy|Liberty|Magnum|Malibu|Mariner|Matrix|Maverick|Milan|Mirage|Montana|Monte Carlo|Mountaineer|Mustang|Nautilus|Navigator|Neon|Nitro|Optima|Outback|Outlook|Pacifica|Palisade|Passport|Pathfinder|Patriot|Pilot|Quest|Rabbit|Ram|Ranger|Regal|Relay|Renegade|Rio|Rodeo|Rogue|Sable|Santa Fe|Savana|Sedona|Sequoia|Sienna|Sierra|Sky|Solara|Solstice|Sonic|Soul|Spark|Stinger|Suburban|Summit|Sunfire|Tacoma|Tahoe|Telluride|Terrain|Titan|Town Car|Trailblazer|Transit|Traverse|Tribute|Trooper|Tucson|Tundra|Venture|Venue|Versa|Vibe|Volt|Voyager|Wrangler|Yukon|\d+)$",
        "i",
    )
});
static YEAR: LazyLock<Re> = LazyLock::new(|| Re::new(r"^['’]?(?:(?:19[89]|20[0-4])\d|\d\d)$", ""));
/// On a form these stand between the parts of a car: 'YEAR  2008  MAKE  PONTIAC'
static FIELD: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:year|yr|make|mk|model|mdl|mod|mfr|manufacturer|vehicle|veh)$", "i"));
static NAMED: LazyLock<Re> = LazyLock::new(|| says(&["vehicle", "veh", "make", "model", "make model", "year make model", "yr make model", "year"]));
static NAMED_LAST: LazyLock<Re> =
    LazyLock::new(|| says_last(&["vehicle", "veh", "car", "make", "model", "body", "vehicle description", "vehicle info", "vehicle information", "your"]));
static CAR: LazyLock<Re> = LazyLock::new(|| says_only(&["car", "auto"]));
/// Whatever else is said about a car in the same breath.
static TRIM: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:4dr|2dr|5dr|sdn|sedan|suv|cpe|coupe|hatch(?:back)?|wagon|van|truck|awd|fwd|rwd|4wd|2wd|4x4|4x2|v ?[68]|i4|l4|\d\.\d.*|\d ?cyl.*|wht|white|blk|black|slv|silver|gr[ae]y|gry|red|blue|blu|green|grn|gold|tan|brown|beige|maroon|orange|yellow|vin|lic.*|plate|color|engine|eng|mileage|odo.*|miles)$",
        "i",
    )
});
/// 'Mirage Truck Stop', '100 Civic Center Plaza' and 'Tacoma, WA 98402' are no cars.
static NO_CAR: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:auto(?:motive|body)?|body|car|cars|cent(?:er|re)|ctr|chevrolet|collision|dealer\w*|ford|fuels?|garage|gas|honda|hotel|inn|ins(?:urance)?|lube|market|mart|mazda|motors?|nissan|oil|parts|plaza|repairs?|sales|service|shop|station|stop|store|subaru|tires?|tow\w*|toyota|travel|truck|county|city|springs|park|st|street|ave?|avenue|rd|road|blvd|dr|drive|ln|lane|way|pkwy|hwy|ct|court|cir|circle|loop|trail|trl|pl)$",
        "i",
    )
});
/// Behind a year and a model, these are what was done: '2008 Torrent, oil change'.
static TRADE: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:oil|tires?|service|repairs?|parts|body)$", "i"));
static STATE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^\s*,?\s*(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]|[A-Z][a-z]+)\.?\s+\d{5}(?!\d)",
        "",
    )
});
/// 'Unit 12: ' and '1) ' can stand in front of a car.
static BEFORE_CAR: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:[^A-Za-z]|\b(?:unit|vehicle|veh|car|truck|van|no|nr|stock|make|model|year)\b)*$", "i"));
/// What stands before the year of a day: '3/14/' and 'March 14,'
static IN_A_DAY: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r"(?:(?<!\d)\d{1,2} ?\/ ?|(?<![a-z])(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?,? (?:\d{1,2}(?:st|nd|rd|th)?,? )?)$", "i")
});
static DATED: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^\W*(?:\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.? \d{1,2}(?:st|nd|rd|th)?(?:,? \d{4})?|\d{1,2} (?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?(?:,? \d{4})?)\W*$",
        "i",
    )
});
static DRIVEN: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\W*\d{1,3},?\d{3} ?(?:miles?|mi|kms?)\b", "i"));

#[derive(Clone, Copy)]
struct Word<'a> {
    text: &'a str,
    from: usize,
    to: usize,
}
/// A car, and where its name stands.
struct Found {
    car: Car,
    place: Place,
}
/// The year, the make and the model, as far as the paper has them. Shop is who wrote it.
pub fn car_on(lines: &[Line], shop: Option<&str>) -> Option<Car> {
    let worth = |c: &Car| usize::from(c.year.is_some()) * 2 + usize::from(c.make.is_some()) + usize::from(c.model.is_some()) * 2;
    let best = lines.iter().flat_map(|l| cars_in(lines, l, shop.unwrap_or_default())).min_by_key(|f| std::cmp::Reverse(worth(&f.car)))?;
    Some(completed(best.car, lines, &best.place.line))
}
fn is_trim(w: &str) -> bool {
    TRIM.test(w.trim_end_matches(['.', ':']))
}
fn known(make: &str, model: &str) -> bool {
    MODELS.get(make).is_some_and(|s| s.split(',').any(|m| m == model))
}
fn cars_in(lines: &[Line], line: &Line, shop: &str) -> Vec<Found> {
    let words: Vec<_> = re!(r##"(?<![^\s,;|/()•·“”"])(?:19[89]|20[0-4])\d(?=[A-Z]{3})|[^\s,;|/()•·“”"]+"##, "g")
        .all(&line.text)
        .filter_map(|m| {
            let text = &m.all()[..re!(r"(?:['’][sS])?[.:!?]*$").search(m.all()).unwrap_or(m.all().len())];
            let from = len(&line.text[..m.start()]);
            text.bytes().any(|b| b.is_ascii_alphanumeric()).then_some(Word { text, from, to: from + len(text) })
        })
        .collect();
    let mut found = vec![];
    for (index, w) in words.iter().enumerate() {
        let make = make_at(&words, index);
        let start = make.as_ref().map_or(index, |m| skipped(&words, m.next, 1));
        // In print, a 'GLK350' is no 'GLE350' that was hard to read.
        let model = model_at(&words, start).filter(|m| m.exact || line.is_photo || !re!(r"\d").test(&m.name));
        if make.is_none() && model.as_ref().is_none_or(|m| is_number(&m.name)) {
            continue;
        }
        let (past, year) = year_at(&line.text, &words, index, model.as_ref().map(|m| m.next));
        let Some(last) = model.as_ref().or(make.as_ref()) else { continue };
        let p = place(line, w.from, last.to);
        let rest = words.get(last.next);
        if year.is_none() && STATE.test(slice(&line.text, p.to as isize, None)) {
            continue;
        }
        let named = named_car(lines, &p);
        let well = if let Some(m) = &model {
            make.is_some() || car_alone(line, &words, index, m, year.is_some(), shop)
        } else {
            year.is_some() && !re!(r"©|\((?:c|C)\)|since|est", "i").test(slice(&line.text, 0, Some(w.from as isize)))
        };
        if !named && !well {
            continue;
        }
        let its = past < index && len(words[past].text) == 4 || noted(line, w.from, p.to);
        if make.is_none() && !named && rest.is_some_and(|r| NO_CAR.test(r.text) && !(its && TRADE.test(r.text))) {
            continue;
        }
        // On a photo, a 'Ford Fuso N' is no new model, and neither is a 'Ram 200'.
        let misread = line.is_photo && make.as_ref().is_some_and(|k| !model.as_ref().is_some_and(|m| known(&k.name, &m.name)));
        let whole = place(line, words[past].from.min(w.from), p.to.max(words[past].to));
        let name = if misread { None } else { model.map(|m| m.name).or_else(|| strange(&words, start, line)) };
        let car = Car { year, make: make.map(|m| m.name), model: name, from: pieces_at(&whole) };
        found.push(Found { car, place: whole })
    }
    found
}
fn same_name(a: &Option<String>, b: &Option<String>) -> bool {
    let (a, b) = (squash(a.as_deref().unwrap_or_default()), squash(b.as_deref().unwrap_or_default()));
    a.starts_with(&b) || b.starts_with(&a)
}
fn same_car(a: &Car, b: &Car) -> bool {
    same_name(&a.make, &b.make) && same_name(&a.model, &b.model)
}
/// The car that a line begins with. Behind a make can stand anything: '08 Pontiac - rotate tires'
fn first_car(line: &Line) -> Option<Found> {
    let mut f = cars_in(std::slice::from_ref(line), line, "").into_iter().find(|f| BEFORE_CAR.test(slice(&line.text, 0, Some(f.place.from as isize))))?;
    if let Some(make) = &f.car.make {
        if f.car.model.as_ref().is_some_and(|m| known(make, m)) {
            return Some(f);
        }
        f.car.model = None
    }
    f.car.year.is_some().then_some(f)
}
/// Whether one of these lines begins with another car than the one the paper is about: '2015 Ford Escape  Front brake pads'.
pub fn name_other(lines: &[Line], car: &Car) -> bool {
    lines.iter().any(|l| first_car(l).is_some_and(|f| !same_car(&f.car, car)))
}
fn one_line(text: &str) -> Line {
    lines_of(&[RowOnPaper { text: text.into(), ..Default::default() }.into()]).pop().unwrap_or_default()
}
/// What is left of a line that begins with its car: 'Alternator replacement' of '2008 Pontiac Torrent - alternator replacement'. The log knows the car.
pub fn behind_car(text: &str, car: Option<&Car>) -> String {
    let Some(car) = car else { return text.into() };
    let found = first_car(&one_line(text));
    let word = re!(r"[\s:,]").split(text).first().copied().unwrap_or_default();
    let own = if car.model.as_ref().is_some_and(|s| !s.is_empty() && squash(word) == squash(s)) { len(word) } else { 0 };
    let to = found.filter(|f| same_car(&f.car, car)).map_or(own, |f| f.place.to);
    let rest = re!(r"^(?:[\s,.:;|–—-]|(?:\d\.\d ?l|v ?[468]|awd|fwd|rwd|[24]wd|4x4|hybrid)(?![a-z\d]))+", "i").replace(slice(text, to as isize, None), "");
    if to > 0 && re!("[a-z]{3}", "i").test(&rest) && !re!(r"^(?:and|or|for|with)\b", "i").test(&rest) { upper_first(&rest) } else { text.into() }
}
/// Whether words only say which car it is: '2008 Pontiac Torrent AWD, 3.4L V6, white'. Car is the one the paper is about.
pub fn is_only_car(text: &str, car: Option<&Car>) -> bool {
    let line = one_line(text);
    let own = car
        .map(|c| [&c.year, &c.make, &c.model].into_iter().map(|w| w.as_deref().unwrap_or_default()).collect::<Vec<_>>().join(" ").to_lowercase())
        .unwrap_or_default();
    let places = cars_in(std::slice::from_ref(&line), &line, "");
    let words: Vec<_> = re!(r##"[^\s,;|/()•·“”"]+"##, "g").all(text).collect();
    let mut any = false;
    for (j, m) in words.iter().enumerate() {
        let word = m.all();
        let at = len(&text[..m.start()]);
        let letters = re!("[a-z]{3}", "i").test(word);
        if places.iter().any(|f| f.place.from <= at && at < f.place.to) || letters && own.split(' ').any(|w| w == word.to_lowercase()) {
            any = true;
            continue;
        }
        // Its plate is one of the words with a number. An 'ENGINE 3.4L' is in the car, and a '3.4L ENGINE' can have been sold.
        if re!(r"\d").test(word)
            || !letters
            || FIELD.test(&re!(r"\W+$").replace(word, ""))
            || is_trim(word) && (!re!("^eng", "i").test(word) || words.get(j + 1).is_some_and(|n| re!(r"\d").test(n.all())))
        {
            continue;
        }
        return false;
    }
    any
}
struct Name {
    name: String,
    to: usize,
    next: usize,
    exact: bool,
}
/// A make can also be in two words: 'Land Rover'
fn make_at(words: &[Word], i: usize) -> Option<Name> {
    let w = words.get(i)?;
    if let Some(other) = words.get(i + 1)
        && re!(r"[a-z\d]", "i").test(other.text)
        && let Some((name, exact)) = CARS.makes.find(&format!("{}{}", w.text, other.text))
    {
        return Some(Name { name, to: other.to, next: i + 2, exact });
    }
    let (name, exact) = CARS.makes.find(w.text)?;
    Some(Name { name, to: w.to, next: i + 1, exact })
}
/// The longest known name of a model that begins at a word: 'Grand Cherokee'
fn model_at(words: &[Word], index: usize) -> Option<Name> {
    let rest = words.get(index..)?;
    for count in [3, 2, 1] {
        let Some(some) = rest.get(..count) else { continue };
        if !re!(r"[a-z\d]", "i").test(some[count - 1].text) {
            continue;
        }
        let written = some.iter().map(|w| w.text).collect::<String>();
        let Some((mut name, exact)) = CARS.models.find(&written) else { continue };
        // 'YEAR/MAKE/MODEL  23/FORD/ESCAPE' is no Tesla.
        if name.starts_with("Model ") && !exact {
            continue;
        }
        let mut next = index + count;
        if name == "Civic"
            && let Some(j) = rest.iter().skip(1).take(2).position(|w| re!("^hybr", "i").test(w.text))
        {
            next += j + 1;
            name = "Civic Hybrid".into()
        }
        return Some(Name { name, to: words.get(next - 1)?.to, next, exact });
    }
    None
}
fn skipped(words: &[Word], mut i: usize, step: isize) -> usize {
    // 'Tesla Model 3' has such a word in its name.
    while words.get(i).is_some_and(|w| FIELD.test(w.text)) && model_at(words, i).is_none() {
        i = i.wrapping_add_signed(step)
    }
    i
}
/// In front of the make, or behind the model: 'TORRENT 2008'
fn year_at(text: &str, words: &[Word], index: usize, next: Option<usize>) -> (usize, Option<String>) {
    for at in [skipped(words, index.wrapping_sub(1), -1), next.unwrap_or(usize::MAX)] {
        let Some(w) = words.get(at) else { continue };
        let year = w.text.replace(['O', 'o'], "0");
        if !YEAR.test(&year) || Some(at) == next && len(&year) < 4 || IN_A_DAY.test(slice(text, 0, Some(w.from as isize))) {
            continue;
        }
        let digits: String = year.chars().filter(char::is_ascii_digit).collect();
        return (at, Some(if digits.len() == 4 { digits } else { format!("{}{digits}", if digits.as_str() > "80" { 19 } else { 20 }) }));
    }
    (index, None)
}
/// Behind 'Vehicle:' or below it.
fn named_car(lines: &[Line], p: &Place) -> bool {
    if before(p).is_some_and(|l| (NAMED_LAST.test(&l.shape) || CAR.test(&l.shape)) && p.from.saturating_sub(l.place.to) < 3) {
        return true;
    }
    above(lines, p).is_some_and(|l| len(&l.text) < 25 && (NAMED.test(&l.shape) || CAR.test(&l.shape)))
}
/// What owners write down for themselves: '6/7/2026 Torrent oil change', 'Torrent, 151,102 miles'
fn noted(line: &Line, from: usize, to: usize) -> bool {
    let start = slice(&line.text, 0, Some(from as isize));
    DATED.test(start) || !re!(r"\w").test(start) && DRIVEN.test(slice(&line.text, to as isize, None))
}
/// Whether a model is a car without its make: '2026 Civic', 'Jetta - black'. Shops and streets have such names too.
fn car_alone(line: &Line, words: &[Word], index: usize, model: &Name, year: bool, shop: &str) -> bool {
    // Without a year, 'Status' isn't a Stratus.
    if !year && !model.exact {
        return false;
    }
    let rest = words.get(model.next);
    let from = words[index].from;
    let Some(cell) = line.cells.iter().find(|c| c.from <= from && from <= c.to) else { return false };
    // '2021 YUKON' with nothing else in its column is a car, and so is '2015 Escape - brakes', but '2021 Yukon Street' is none.
    let whole = re!(r"^\W*(?:19[89]|20[0-4])\d ?[A-Z][A-Za-z]{3,}(?:\W*$|:\s| [-–—] )").test(&cell.text);
    if len(&model.name) < 4 || WORDS.test(&model.name) && !whole || squash(shop).contains(&squash(&model.name)) {
        return false;
    }
    year || rest.is_some_and(|r| is_trim(r.text)) || noted(line, from, model.to) || line.at > 1 && from - cell.from < 2 && rest.is_none_or(|r| r.from > cell.to)
}
/// Up to two words behind the make, if they aren't about its doors, its engine or its color.
fn strange(words: &[Word], index: usize, line: &Line) -> Option<String> {
    let some = words.get(index..words.len().min(index + 2))?;
    // 'KIA FRONT BRAKES' is what was done to one.
    let both = some.iter().map(|w| w.text).collect::<Vec<_>>().join(" ");
    if names_part(&both) || !mentions_in(&both).is_empty() {
        return None;
    }
    let mut name = vec![];
    for w in some {
        let text = w.text;
        if is_trim(text)
            || !re!(r"^[A-Za-z\d][\w-]*$").test(text)
            || NO_CAR.test(text)
            || STATE.test(&format!("{text} 00000"))
            || re!(r"\t|[,:;]| [-–—] ").test(slice(&line.text, words[index - 1].to as isize, Some(w.from as isize)))
        {
            break;
        }
        // 'GLI' and 'SE' aren't words.
        name.push(if text.len() < 4 { text.into() } else { name_of(text) })
    }
    (!name.is_empty()).then(|| name.join(" "))
}
/// How many lines away from each other the parts of a car can stand.
const NEAR: usize = 4;
static LABELS: LazyLock<[Re; 3]> = LazyLock::new(|| {
    [
        says_last(&["year", "yr", "model year"]),
        says_last(&["make", "mk", "mfr", "manufacturer"]),
        says_last(&["model", "mod", "mdl", "model body", "model name"]),
    ]
});
/// Some forms have a line for each: 'Year: 2014', 'Model: COROLLA LE'
fn completed(mut car: Car, lines: &[Line], line: &Line) -> Car {
    for other in lines.iter().take(line.at.saturating_add(NEAR + 1)).skip(line.at.saturating_sub(NEAR)) {
        let words: Vec<_> = re!(r"[^\s,;|/()]+", "g")
            .all(&other.text)
            .map(|m| {
                let from = len(&other.text[..m.start()]);
                Word { text: m.all(), from, to: from + len(m.all()) }
            })
            .collect();
        for (i, &w) in words.iter().enumerate() {
            let p = place(other, w.from, w.to);
            let labeled = |r: &Re| before(&p).is_some_and(|l| r.test(&l.shape)) || above(lines, &p).is_some_and(|l| r.test(&l.shape));
            if car.year.is_none()
                && let Some(year) = year_at(&other.text, &[w, w], 1, None).1
                && labeled(&LABELS[0])
            {
                car.year = Some(year);
                car.from.extend(pieces_at(&p))
            }
            if car.model.is_none()
                && let Some(m) = model_at(&words, i)
            {
                let its = if is_number(&m.name) {
                    car.make.is_some()
                } else {
                    car.make.is_none() || CARS.make_of.get(m.name.as_str()).copied() == car.make.as_deref()
                };
                if its && labeled(&LABELS[2]) {
                    car.model = Some(m.name);
                    car.from.extend(pieces_at(&place(other, w.from, m.to)))
                }
            }
            if car.make.is_none()
                && let Some(m) = make_at(&words, i)
                && labeled(&LABELS[1])
            {
                car.make = Some(m.name);
                car.from.extend(pieces_at(&p))
            }
        }
    }
    // 'Your Civic’s report card' from 'Ocotillo Flats Honda'
    if car.make.is_none()
        && let Some(&k) = car.model.as_deref().and_then(|m| CARS.make_of.get(m))
        && lines.iter().any(|l| re!("[^A-Za-z]+").split(&l.text).iter().any(|w| CARS.makes.find(w).is_some_and(|(s, _)| s == k)))
    {
        car.make = Some(k.into())
    }
    car
}
bridge! {
"carOn"=>|g|or_undefined(car_on(&g.get::<Vec<Line>>(0)?,g.get::<Option<String>>(1)?.as_deref())),
"nameOther"=>|g|say(name_other(&g.get::<Vec<Line>>(0)?,&g.get(1)?)),
"behindCar"=>|g|say(behind_car(&g.get::<String>(0)?,g.get::<Option<Car>>(1)?.as_ref())),
"isOnlyCar"=>|g|{let text=g.get::<String>(0)?;let mut v=g.get::<Option<serde_json::Value>>(1)?;if let Some(serde_json::Value::Object(o))=&mut v{o.entry("from").or_insert_with(||serde_json::json!([]));}let car=v.map(serde_json::from_value::<Car>).transpose().map_err(|e|e.to_string())?;say(is_only_car(&text,car.as_ref()))},
}
