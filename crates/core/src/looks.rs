//! How a car is drawn. The cars are typical ones of their kind, not copies of real models.
use crate::{
    js::{num::number, text},
    records::{CarRecord, Drawn},
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::{collections::HashSet, sync::LazyLock};
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Body {
    Suv,
    Sedan,
    Coupe,
    Convertible,
    Hatchback,
    Wagon,
    Pickup,
    Minivan,
    Van,
}
impl Body {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Suv => "suv",
            Self::Sedan => "sedan",
            Self::Coupe => "coupe",
            Self::Convertible => "convertible",
            Self::Hatchback => "hatchback",
            Self::Wagon => "wagon",
            Self::Pickup => "pickup",
            Self::Minivan => "minivan",
            Self::Van => "van",
        }
    }
}
pub const BODIES: &[Body] = &[Body::Suv, Body::Sedan, Body::Coupe, Body::Convertible, Body::Hatchback, Body::Wagon, Body::Pickup, Body::Minivan, Body::Van];
/// Four cylinders in a row, a V6, a V8, or a four with motor and battery.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Engine {
    Four,
    Six,
    Eight,
    Hybrid,
}
impl Engine {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Four => "four",
            Self::Six => "six",
            Self::Eight => "eight",
            Self::Hybrid => "hybrid",
        }
    }
}
/// Engines that a body isn't drawn with. The picture then has the one that comes closest.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Power {
    Three,
    Four,
    StraightSix,
    Six,
    Eight,
    Diesel,
    Hybrid,
    PlugIn,
}
impl Power {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Three => "three",
            Self::Four => "four",
            Self::StraightSix => "straight-six",
            Self::Six => "six",
            Self::Eight => "eight",
            Self::Diesel => "diesel",
            Self::Hybrid => "hybrid",
            Self::PlugIn => "plug-in",
        }
    }
}
pub const POWERS: &[Power] = &[Power::Three, Power::Four, Power::StraightSix, Power::Six, Power::Eight, Power::Diesel, Power::Hybrid, Power::PlugIn];
#[skip_serializing_none]
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Looks {
    #[serde(default = "sedan")]
    pub body: Body,
    /// The one in the picture.
    pub engine: Engine,
    /// The one in the car, if the picture shows another.
    pub power: Option<Power>,
    /// As '#rrggbb'.
    #[serde(default)]
    pub paint: String,
    /// Runs on electricity alone. Drawn as a hybrid or whatever comes closest to one.
    pub electric: Option<bool>,
}
fn sedan() -> Body {
    Body::Sedan
}
impl From<Looks> for Drawn {
    fn from(l: Looks) -> Self {
        Self {
            body: l.body.as_str().into(),
            engine: l.engine.as_str().into(),
            paint: l.paint,
            electric: l.electric,
            power: l.power.map(|p| p.as_str().into()),
            ..Self::default()
        }
    }
}
/// What decides which parts it has.
pub type Kind = Looks;
/// What moves it.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Drive {
    Four,
    Six,
    Eight,
    Diesel,
    Hybrid,
    Electric,
}
impl Drive {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Four => "four",
            Self::Six => "six",
            Self::Eight => "eight",
            Self::Diesel => "diesel",
            Self::Hybrid => "hybrid",
            Self::Electric => "electric",
        }
    }
}
pub fn drive_of(car: &Kind) -> Drive {
    if car.electric == Some(true) {
        return Drive::Electric;
    }
    match car.power {
        Some(Power::Diesel) => Drive::Diesel,
        Some(Power::Hybrid | Power::PlugIn) => Drive::Hybrid,
        _ => match car.engine {
            Engine::Four => Drive::Four,
            Engine::Six => Drive::Six,
            Engine::Eight => Drive::Eight,
            Engine::Hybrid => Drive::Hybrid,
        },
    }
}
pub const WITH_ENGINE: &[Drive] = &[Drive::Four, Drive::Six, Drive::Eight, Drive::Diesel, Drive::Hybrid];
pub const WITH_SPARKS: &[Drive] = &[Drive::Four, Drive::Six, Drive::Eight, Drive::Hybrid];
/// What an owner can choose from.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Choice {
    Three,
    Four,
    StraightSix,
    Six,
    Eight,
    Diesel,
    Hybrid,
    PlugIn,
    Electric,
}
impl Choice {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Three => "three",
            Self::Four => "four",
            Self::StraightSix => "straight-six",
            Self::Six => "six",
            Self::Eight => "eight",
            Self::Diesel => "diesel",
            Self::Hybrid => "hybrid",
            Self::PlugIn => "plug-in",
            Self::Electric => "electric",
        }
    }
}
pub const CHOICES: &[Choice] =
    &[Choice::Three, Choice::Four, Choice::StraightSix, Choice::Six, Choice::Eight, Choice::Diesel, Choice::Hybrid, Choice::PlugIn, Choice::Electric];
impl From<Power> for Choice {
    fn from(p: Power) -> Self {
        match p {
            Power::Three => Self::Three,
            Power::Four => Self::Four,
            Power::StraightSix => Self::StraightSix,
            Power::Six => Self::Six,
            Power::Eight => Self::Eight,
            Power::Diesel => Self::Diesel,
            Power::Hybrid => Self::Hybrid,
            Power::PlugIn => Self::PlugIn,
        }
    }
}
impl From<Engine> for Choice {
    fn from(p: Engine) -> Self {
        match p {
            Engine::Four => Self::Four,
            Engine::Six => Self::Six,
            Engine::Eight => Self::Eight,
            Engine::Hybrid => Self::Hybrid,
        }
    }
}
impl From<Drive> for Choice {
    fn from(p: Drive) -> Self {
        match p {
            Drive::Four => Self::Four,
            Drive::Six => Self::Six,
            Drive::Eight => Self::Eight,
            Drive::Diesel => Self::Diesel,
            Drive::Hybrid => Self::Hybrid,
            Drive::Electric => Self::Electric,
        }
    }
}
pub fn choice_of(car: &Kind) -> Choice {
    if car.electric == Some(true) { Choice::Electric } else { car.power.map(Choice::from).unwrap_or_else(|| car.engine.into()) }
}

#[skip_serializing_none]
#[derive(Clone, Copy, Debug, Serialize)]
pub struct Picture {
    pub engine: Engine,
    pub power: Option<Power>,
    pub electric: Option<bool>,
}
impl Picture {
    fn painted(self, body: Body, paint: String) -> Looks {
        Looks { body, paint, engine: self.engine, power: self.power, electric: self.electric }
    }
}
/// How a car with this engine is drawn.
pub fn drawn_as(body: Body, choice: Choice) -> Picture {
    let closest = match choice {
        Choice::Three | Choice::Four => Engine::Four,
        Choice::StraightSix | Choice::Six => Engine::Six,
        Choice::Eight => Engine::Eight,
        Choice::Diesel => {
            if body == Body::Pickup {
                Engine::Eight
            } else {
                Engine::Four
            }
        }
        Choice::Hybrid | Choice::PlugIn | Choice::Electric => Engine::Hybrid,
    };
    let engine = drawn_with(body, closest);
    let power = POWERS.iter().copied().find(|&p| Choice::from(p) == choice && p.as_str() != engine.as_str());
    Picture { engine, power, electric: (choice == Choice::Electric).then_some(true) }
}
/// What it says about hybrids is for hybrids and electric cars only. That always
/// stands in sentences of its own, so that the rest makes sense without it.
pub fn advice_for(text: &str, car: &Kind) -> String {
    if matches!(drive_of(car), Drive::Hybrid | Drive::Electric) {
        text.into()
    } else {
        re!(r"(?<=\.) ").split(text).into_iter().filter(|s| !re!(r"\bhybrids?\b", "i").test(s)).collect::<Vec<_>>().join(" ")
    }
}
/// Only these are drawn, the most common one first.
pub fn engines(body: Body) -> &'static [Engine] {
    match body {
        Body::Suv => &[Engine::Four, Engine::Six, Engine::Hybrid],
        Body::Sedan => &[Engine::Four, Engine::Six, Engine::Hybrid],
        Body::Coupe => &[Engine::Four, Engine::Six, Engine::Hybrid],
        Body::Convertible => &[Engine::Four, Engine::Six, Engine::Hybrid],
        Body::Hatchback => &[Engine::Four, Engine::Hybrid],
        Body::Wagon => &[Engine::Four, Engine::Six, Engine::Hybrid],
        Body::Pickup => &[Engine::Eight, Engine::Six],
        Body::Minivan => &[Engine::Six, Engine::Hybrid],
        Body::Van => &[Engine::Six, Engine::Hybrid],
    }
}
#[derive(Debug, Serialize)]
pub struct Paint {
    pub name: &'static str,
    pub color: &'static str,
}
/// A car without a color in its name gets one of the first eight. Their order decides which, so it has to stay.
const USUAL: usize = 8;
pub const PAINTS: &[Paint] = &[
    Paint { name: "Silver", color: "#b4b8bb" },
    Paint { name: "White", color: "#e9e9e4" },
    Paint { name: "Black", color: "#17191b" },
    Paint { name: "Gray", color: "#5b6065" },
    Paint { name: "Red", color: "#8d1b1f" },
    Paint { name: "Blue", color: "#1f3f66" },
    Paint { name: "Green", color: "#2f4a3c" },
    Paint { name: "Beige", color: "#a08d6c" },
    Paint { name: "Burgundy", color: "#4d1220" },
    Paint { name: "Orange", color: "#b8481a" },
    Paint { name: "Yellow", color: "#d3a514" },
    Paint { name: "Gold", color: "#8f7436" },
    Paint { name: "Brown", color: "#47301f" },
    Paint { name: "Navy", color: "#131f3a" },
    Paint { name: "Light blue", color: "#6f93ad" },
    Paint { name: "Purple", color: "#3d2650" },
];
/// Other words for them.
fn paint_word(word: &str) -> &str {
    match word {
        "grey" => "gray",
        "sand" | "tan" => "beige",
        "champagne" => "gold",
        "maroon" => "burgundy",
        _ => word,
    }
}

/// What most cars of a model have, for the US market since about 1995. To
/// correct one, move it to another line. Years are for models that changed:
/// 'Sienna 2021-' only counts if the name has such a year in it.
///
/// A model that comes in several bodies stands with the most common one, and
/// a V8 outside a pickup is drawn as a V6.
static MODELS: LazyLock<Vec<Model>> = LazyLock::new(|| {
    read(&[
        (
            Body::Suv,
            Drive::Four,
            "Ascent, Bronco Sport, Captiva, Compass, Corsair, Countryman, CR-V, Crosstrek, CX-3, CX-30, CX-5, CX-50, CX-7, CX-9 2016-, C-HR, Corolla Cross, E-Pace, Eclipse Cross, EcoSport, Element, Encore, Endeavor 2012-, Envision, Envista, Equinox, Escape, Evoque, Explorer 2020-, F-Pace, Forester, GLA, GLB, GLC, Grand Vitara, Highlander 2023-, HR-V, Journey, Kicks, Kona, Mariner, MKC, NX, Outback, Outlander, Patriot, Q3, Q5, RAV4, RDX, Renegade, Rogue, Santa Fe, Seltos, Sorento, Sportage, Stelvio, Taos, Terrain, Tiguan, Tracker, Trailblazer 2020-, Trax, Tribute, Tucson, Venue, Venza, Vue, X1, X2, X3 2012-, XC40, XC60, XC70, XC90, XT4",
        ),
        (
            Body::Suv,
            Drive::Six,
            "4Runner, Acadia, Armada, Ascender, Aspen, Atlas, Aviator, Axiom, Aztek, Blazer, Bravada, Bronco, Cayenne, Cherokee, Commander, Crosstour, CX-9, CX-90, Defender, Discovery, Durango, Edge, Enclave, Endeavor, Envoy, Equinox 1995-2009, Escalade, Excursion, Expedition, Explorer, EX35, FJ Cruiser, Flex, Freestyle, FX35, GLE, GLK, GLS, Grand Cherokee, GV80, GX, H2, H3, Highlander, Jimmy, JX35, Land Cruiser, Liberty, LX, Macan, MDX, MKT, MKX, ML, Montero, Mountaineer, Murano, Nautilus, Navigator, Nitro, Outlook, Pacifica 1995-2008, Palisade, Passport, Pathfinder, Pilot, QX, Range Rover, Rendezvous, Rodeo, RX, Sequoia, Sorento 1995-2010, SRX, Suburban, Tahoe, Telluride, Torrent, Touareg, Trailblazer, Traverse, Tribeca, Trooper, Veracruz, Wrangler, X3, X5, X6, X7, Xterra, XT5, XT6, Yukon, ZDX",
        ),
        (Body::Suv, Drive::Hybrid, "Crown Signia, Land Cruiser 2024-, Niro, RAV4 2026-, UX, Venza 2021-"),
        (
            Body::Suv,
            Drive::Electric,
            "Ariya, bZ, bZ4X, C-HR 2026-, C40, e-tron, EC40, EQB, Escalade IQ, EV3, EV5, EV6, EV9, EX30, EX40, EX90, Gravity, GV60, I-Pace, ID.4, Ioniq 5, Ioniq 9, iX, iX3, Lyriq, Mach-E, Model X, Model Y, Mustang Mach-E, Nexo, Optiq, Polestar 3, Polestar 4, Prologue, R1S, Recon, RZ, Solterra, Trailseeker, Uncharted, VF 8, VF 9, Vistiq, Wagoneer S, XC40 Recharge, ZDX 2024-",
        ),
        (
            Body::Sedan,
            Drive::Four,
            "626, A3, A4, A5, Accent, Accord, Altima, Arteon, ATS, Aura, Avenger, Aveo, C-Class, C230, C250, C300 2015-, Camry, Cavalier, CC, Cirrus, Civic, CLA, Cobalt, Contour, Corolla, Cruze, CT4, CT5, Dart, Echo, Elantra, Escort, Focus, Forenza, Forte, Fusion, G5, Galant, ILX, Impreza, Ion, Jetta, K4, K5, Kizashi, Lancer, Legacy, Malibu, Mazda3, Mazda6, Milan, Mirage G4, Neon, Optima, Passat, Prizm, Protege, Regal 2011-, Rio, S40, S60, S90, Sebring, Sentra, Sonata, Sonic, Spectra, Stratus, Sunfire, Tercel, TLX, TSX, Verano, Versa, WRX, 200, 320i, 9-3, 9-5",
        ),
        (
            Body::Sedan,
            Drive::Six,
            "300, 300C, 300M, A6, A7, A8, Alero, Amanti, Avalon, Azera, Bonneville, Cadenza, Catera, Century, Charger, Concorde, Crown Victoria, CTS, Cutlass, Diamante, E-Class, Five Hundred, G35, G6, G8, G70, G80, G90, Genesis, Grand Am, Grand Marquis, Grand Prix, I30, I35, Impala, Intrepid, Intrigue, LaCrosse, LeSabre, Lucerne, Lumina, Marauder, Maxima, Park Avenue, Q50, Q70, Regal, RL, RLX, S-Class, S80, Sable, SHO, Stinger, Taurus, TL",
        ),
        (Body::Sedan, Drive::Hybrid, "Camry 2025-, Clarity, Crown, Insight"),
        (
            Body::Sedan,
            Drive::Electric,
            "A6 e-tron, Celestiq, Charger Daytona 2024-, e-tron GT, EQE, EQS, EV4, i4, i5, i7, Ioniq 6, Mirai, Model 3, Model S, Taycan",
        ),
        (Body::Coupe, Drive::Four, "86, BRZ, Celica, CR-Z, Eclipse, FR-S, GR86, Prelude, RSX, Scion tC, TT, 240SX"),
        (
            Body::Coupe,
            Drive::Six,
            "350Z, 370Z, 911, Camaro, Cayman, Challenger, Crossfire, Firebird, G37, Monte Carlo, Mustang, Nissan Z, Q60, RC, Solara, Supra",
        ),
        (Body::Coupe, Drive::Eight, "Corvette, GTO, LC, Trans Am, Viper"),
        (Body::Coupe, Drive::Hybrid, "i8, Polestar 1"),
        (Body::Convertible, Drive::Four, "Miata, MX-5, S2000, Sky, Solstice"),
        (Body::Convertible, Drive::Six, "Boxster, Eos, Prowler, SLK, Thunderbird, Z3, Z4"),
        (
            Body::Hatchback,
            Drive::Four,
            "Aerio, Astra, Beetle, C30, Caliber, Clubman, Corolla iM, Cube, Elantra GT, Esteem, Fiesta, Fit, Golf, GTI, HHR, Integra, Juke, Matrix, Mazda2, Metro, Mirage, PT Cruiser, Rabbit, Soul, Spark, SX4, Veloster, Versa Note, Vibe, xA, xB, xD, Yaris",
        ),
        (Body::Hatchback, Drive::Hybrid, "A3 e-tron, C-Max, CT 200h, Insight 1995-2014, Ioniq, Prius, Volt"),
        (Body::Hatchback, Drive::Electric, "500e, Bolt, Cooper SE, e-Golf, i-MiEV, i3, Leaf"),
        (Body::Wagon, Drive::Four, "Allroad, Alltrack, V50, V60, V70, V90"),
        (Body::Wagon, Drive::Six, "Magnum"),
        (
            Body::Pickup,
            Drive::Eight,
            "Avalanche, C10, C1500, Escalade EXT, F-150, F-250, F-350, F-450, F-Series, K1500, Lightning 1993-2004, Mark LT, Ram, Sierra, Silverado, SSR, Super Duty, Titan, Tundra",
        ),
        (
            Body::Pickup,
            Drive::Six,
            "B2300, B2500, B3000, B4000, Baja, Canyon, Colorado, Dakota, Explorer Sport Trac, Frontier, Gladiator, Hombre, Maverick, Raider, Ranger, Ridgeline, S-10, Santa Cruz, Sonoma, Sport Trac, Tacoma, Tundra 2022-",
        ),
        (Body::Pickup, Drive::Electric, "Cybertruck, Lightning, R1T"),
        (
            Body::Minivan,
            Drive::Six,
            "Aerostar, Astro, Caravan, Carnival, Entourage, Freestar, Grand Caravan, Mazda5, Montana, MPV, Odyssey, Pacifica, Previa, Quest, Relay, Routan, Safari, Sedona, Sienna, Silhouette, Terraza, Town & Country, Town and Country, Uplander, Venture, Villager, Voyager, Windstar",
        ),
        (Body::Minivan, Drive::Hybrid, "Sienna 2021-"),
        (Body::Minivan, Drive::Electric, "ID. Buzz"),
        (Body::Van, Drive::Six, "E-150, E-250, E-350, Econoline, E-Series, Express, NV200, NV1500, NV2500, ProMaster, Savana, Transit, City Express"),
        (Body::Van, Drive::Four, "Metris, ProMaster City, Transit Connect"),
        (Body::Van, Drive::Diesel, "Sprinter"),
        (Body::Van, Drive::Electric, "E-Transit, eSprinter"),
    ])
});
/// Only for names without a model from above, such as 'My Jeep': what the make sells most of.
static MAKES: LazyLock<Vec<Model>> = LazyLock::new(|| {
    read(&[
        (Body::Suv, Drive::Four, "Subaru"),
        (Body::Suv, Drive::Six, "Hummer, Jeep, Land Rover"),
        (Body::Suv, Drive::Electric, "Rivian"),
        (Body::Sedan, Drive::Four, "Saturn"),
        (Body::Sedan, Drive::Six, "BMW, Buick, Cadillac, Chrysler, Infiniti, Jaguar, Lexus, Lincoln, Mercedes, Oldsmobile, Porsche"),
        (Body::Sedan, Drive::Electric, "Lucid, Polestar, Tesla"),
        (Body::Hatchback, Drive::Four, "Fiat, Mini, Scion, Smart"),
        (Body::Pickup, Drive::Eight, "GMC"),
    ])
});
/// Words that say more than the model. The first one that fits counts.
const BODY_WORDS: &[(Body, &[&str])] = &[
    (Body::Pickup, &["truck", "pickup"]),
    (Body::Minivan, &["minivan"]),
    (Body::Van, &["van"]),
    (Body::Wagon, &["wagon", "sportwagen", "estate"]),
    (Body::Hatchback, &["hatchback", "hatch"]),
    (Body::Convertible, &["convertible", "cabrio", "cabriolet", "roadster", "spyder", "spider"]),
    (Body::Coupe, &["coupe"]),
    (Body::Sedan, &["sedan"]),
    (Body::Suv, &["suv", "crossover"]),
];
fn drive_words(text: &str) -> Option<Choice> {
    if re!(r"\b(plug in|phev|prime|energi|4xe)\b").test(text) {
        return Some(Choice::PlugIn);
    }
    // Lexus writes it as the letter after the number: RX 450h.
    if re!(r"\b(hybrid|hev|rex|[a-z]{0,2}\d{3}h)\b").test(text) {
        return Some(Choice::Hybrid);
    }
    // 'Electric blue' is a paint.
    if re!(r"\b(ev\d?|bev|electrified|electric(?! (blue|green|lime|red|violet|purple|orange|yellow)))\b").test(text) {
        return Some(Choice::Electric);
    }
    if re!(r"\b(diesel|tdi|bluetec|duramax|cummins|power ?stroke|ecodiesel)\b").test(text) {
        return Some(Choice::Diesel);
    }
    if re!(r"\b(v8|hemi)\b").test(text) {
        return Some(Choice::Eight);
    }
    if re!(r"\b(i6|inline 6|straight 6)\b").test(text) {
        return Some(Choice::StraightSix);
    }
    if re!(r"\b(v6|vr6)\b").test(text) {
        return Some(Choice::Six);
    }
    if re!(r"\b(i4|4cyl)\b").test(text) {
        return Some(Choice::Four);
    }
    if re!(r"\b(i3|3cyl)\b").test(text) {
        return Some(Choice::Three);
    }

    None
}
fn words_of(text: &str) -> Vec<String> {
    re!(r"[^a-z0-9]+").split(&text::without_accents_or_forms(text).to_lowercase()).into_iter().filter(|s| !s.is_empty()).map(String::from).collect()
}
struct Model {
    body: Body,
    drive: Drive,
    /// Without spaces and dashes, because owners write F-150, F150 and F 150.
    key: String,
    years: Option<(f64, f64)>,
}
fn read(table: &[(Body, Drive, &str)]) -> Vec<Model> {
    table
        .iter()
        .flat_map(|&(body, drive, names)| {
            names.split(',').filter_map(move |entry| {
                let m = re!(r"^\s*(.*?)(?:\s(\d{4})-(\d{4})?)?\s*$", "s").exec(entry)?;
                Some(Model { body, drive, key: words_of(m.or(1)).concat(), years: m.get(2).map(|first| (number(first), number(m.get(3).unwrap_or("9999")))) })
            })
        })
        .collect()
}
/// The longest name of the list in the text, so a Grand Cherokee isn't taken for a Cherokee.
fn longest_in<'a>(words: &[String], list: &'a [Model]) -> Option<&'a Model> {
    let year = words.iter().map(|w| number(w)).find(|n| (1950.0..2100.0).contains(n));
    let mut written = HashSet::new();
    for (from, word) in words.iter().enumerate() {
        for to in from + 1..=words.len().min(from + 4) {
            written.insert(words[from..to].concat());
        }
        // RX350 is an RX.
        if let Some(m) = re!(r"^([a-z]{2,})\d{3}[a-z]?$").exec(word) {
            written.insert(m.or(1).into());
        }
    }
    let mut best: Option<&Model> = None;
    for model in list {
        if !written.contains(&model.key) {
            continue;
        }
        if let Some((first, last)) = model.years
            && year.is_none_or(|y| y < first || y > last)
        {
            continue;
        }
        if best.is_none_or(|b| model.key.len() > b.key.len() || (model.key.len() == b.key.len() && model.years.is_some())) {
            best = Some(model)
        }
    }
    best
}
/// What the car most likely looks like, from its name alone.
pub fn guess_looks(name: &str) -> Looks {
    let words = words_of(name);
    let model = longest_in(&words, &MODELS).or_else(|| longest_in(&words, &MAKES));
    let body = BODY_WORDS
        .iter()
        .find(|(_, wanted)| wanted.iter().any(|w| words.iter().any(|s| s == w)))
        .map(|p| p.0)
        .or_else(|| model.map(|m| m.body))
        .unwrap_or(Body::Sedan);
    let said = drive_words(&words.join(" "));
    // The i4 of BMW has no four cylinders.
    let choice = if model.is_some_and(|m| m.drive == Drive::Electric) && !matches!(said, Some(Choice::Hybrid | Choice::PlugIn)) {
        Choice::Electric
    } else {
        said.or_else(|| model.map(|m| m.drive.into())).unwrap_or_else(|| engines(body)[0].into())
    };
    drawn_as(body, choice).painted(body, paint_for(&words))
}
/// What to draw if a body doesn't come with an engine.
fn drawn_with(body: Body, drive: Engine) -> Engine {
    use Engine::*;
    let nearest: &[_] = match drive {
        Four => &[Four, Six],
        Six => &[Six, Four],
        Eight => &[Eight, Six, Four],
        Hybrid => &[Hybrid, Six],
    };
    nearest.iter().copied().find(|e| engines(body).contains(e)).unwrap_or(engines(body)[0])
}
/// The color in the name, or else one that stays the same for this name.
fn paint_for(words: &[String]) -> String {
    let text = format!(" {} ", words.iter().map(|w| paint_word(w)).collect::<Vec<_>>().join(" "));
    // 'Light blue' says more than 'blue'.
    let said = PAINTS.iter().filter(|p| text.contains(&format!(" {} ", p.name.to_lowercase()))).min_by_key(|p| std::cmp::Reverse(p.name.len()));
    // The prime number spreads names that look alike over all paints.
    let hash = words.join(" ").bytes().fold(0usize, |h, c| (h * 31 + c as usize) % 9973);
    said.unwrap_or(&PAINTS[hash % USUAL]).color.into()
}
/// What the owner chose, or else a guess. Always one that can be drawn.
pub fn looks_of(car: &CarRecord) -> Looks {
    selected(&car.name, car.looks.as_ref())
}
fn selected(name: &str, looks: Option<&Drawn>) -> Looks {
    let guess = guess_looks(name);
    let Some(l) = looks else { return guess };
    let body = BODIES.iter().copied().find(|b| b.as_str() == l.body).unwrap_or(guess.body);
    let power = POWERS.iter().copied().find(|p| Some(p.as_str()) == l.power.as_deref());
    let chosen = engines(body).iter().copied().find(|e| e.as_str() == l.engine);
    let paint = if re!(r"^#[0-9a-f]{6}$", "i").test(&l.paint) { l.paint.clone() } else { guess.paint };
    if let Some(p) = power
        && l.electric != Some(true)
    {
        return drawn_as(body, p.into()).painted(body, paint);
    }
    let closest = drawn_with(body, Engine::Hybrid);
    // Cars from older versions were saved without it.
    let electric = l.electric.unwrap_or(guess.electric == Some(true) && chosen.unwrap_or(closest) == closest);
    Looks {
        body,
        engine: if electric { closest } else { chosen.unwrap_or_else(|| drawn_with(body, guess.engine)) },
        paint,
        electric: electric.then_some(true),
        power: None,
    }
}
#[derive(Deserialize)]
struct Named {
    name: String,
    looks: Option<Drawn>,
}
bridge! {
"BODIES"=>|_g|say(BODIES),
"POWERS"=>|_g|say(POWERS),
"WITH_ENGINE"=>|_g|say(WITH_ENGINE),
"WITH_SPARKS"=>|_g|say(WITH_SPARKS),
"CHOICES"=>|_g|say(CHOICES),
"ENGINES"=>|_g|say(BODIES.iter().map(|&b|(b,engines(b))).collect::<indexmap::IndexMap<_,_>>()),
"PAINTS"=>|_g|say(PAINTS),
"driveOf"=>|g|say(drive_of(&g.get(0)?)),
"choiceOf"=>|g|say(choice_of(&g.get(0)?)),
"drawnAs"=>|g|say(drawn_as(g.get(0)?,g.get(1)?)),
"adviceFor"=>|g|say(advice_for(&g.get::<String>(0)?,&g.get(1)?)),
"guessLooks"=>|g|say(guess_looks(&g.get::<String>(0)?)),
"looksOf"=>|g|{let car:Named=g.get(0)?;say(selected(&car.name,car.looks.as_ref()))},
}
