//! What the columns of a table are called. Every app and every owner has other words for the same few things.
use super::table_numbers::{Distance, Volume, distance_in, volume_in};
use crate::js::{Re, text::trim};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::sync::LazyLock;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Field {
    Day,
    Date,
    Month,
    Year,
    Until,
    Due,
    Every,
    Odometer,
    Start,
    Trip,
    Volume,
    Price,
    Cost,
    /// A part of the cost: labor, parts, tax.
    Share,
    Economy,
    Full,
    Partial,
    Missed,
    Status,
    What,
    Kind,
    Notes,
    Shop,
    By,
    Parts,
    Grade,
    /// Whose gas it was. Many exports have the address of the station next to it.
    Station,
    /// Whether the row is about money that came in, or about a model for later rows.
    Income,
    Template,
    Car,
    Make,
    Model,
    CarYear,
    DistanceUnit,
    VolumeUnit,
    Currency,
    /// Named after one kind of work, with a mark or its price below.
    Job,
    /// Something about the visit that has no field of its own.
    Detail,
    /// Only a computer needs it, or it follows from the others.
    Nothing,
}
#[skip_serializing_none]
#[derive(Clone, Default, Debug, PartialEq, Deserialize, Serialize)]
pub struct ColumnHead {
    /// As it stands there: 'Price/gal'
    pub text: String,
    /// 'price per gal'
    pub words: String,
    /// What it can mean, the likeliest first. What stands below it decides. Empty if nobody knows the words.
    #[serde(default)]
    pub means: Vec<Field>,
    pub distance: Option<Distance>,
    pub volume: Option<Volume>,
}
pub type Head = crate::same::Same<ColumnHead>;
const UNIT: &str = r"(?:gallons?|gals?|g|lit(?:er|re)s?|ltrs?|l|units?|kwh)";
/// The first line that fits counts, so what only sounds like another heading stands before it.
const HEADS: &[(&[Field], &str)] = &[
    (&[Field::Day], r"date ?(?:& |and )?time|date ?stamp|arrival day|trip date"),
    (
        &[Field::Odometer],
        r"(?:odo(?:meter|metre)?|meter|mileage|milage|miles?|mi|kms?|k s|kilomet(?:er|re)s?|(?:odometer |mileage )?reading|speedometer) at(?: .*)?",
    ),
    (&[Field::Month], r"arrival month"),
    (&[Field::Year], r"arrival year"),
    (&[Field::Income], r"is income"),
    (&[Field::Template], r"is template"),
    (&[Field::Car], r"(?:vehicle|car|truck|unit|fleet|asset) (?:#|no|nr|id)"),
    (
        &[Field::Car],
        r"vehicle(?: name| description)?|car(?: name)?|auto(?:mobile)?|truck|(?:which|what|whose|who s) (?:car|vehicle|truck)|whose|(?:car|vehicle|truck) (?:used|driven)",
    ),
    (&[Field::Make], r"(?:car |vehicle )?make|manufacturer|car brand"),
    (&[Field::Model], r"(?:car |vehicle )?model"),
    (&[Field::CarYear], r"(?:model|mod|car|vehicle) year"),
    (
        &[Field::Nothing],
        r"#|index|row(?: number)?|(?:[a-z]+ )*(?:id|guid|uuid)|id r|(?:[a-z]+ )*(?:latitude|longitude|latitiude|lat|lon|lng|path)|gps.*|coordinates|pictures?|photos?|images?|attachments?|flags?|colou?r|read|reset|exclude distance|tank (?:#|calc|count)|currency rate|value km|departure (?:day|month|year)|(?:city|highway)(?: driving)? (?:percentage|percent|%)",
    ),
    (
        &[Field::Nothing],
        r"(?:date |time |last )*(?:added|created|modified|updated|edited)(?: (?:on|at|date))?|(?:[a-z]+ )*(?:time|hours?|hrs?|min|minutes?)|vin(?: #)?|(?:license |licence |# )?plate(?: #)?|lic(?:ense)?(?: #)?|insurance #|policy #|(?:starting|ending) soc",
    ),
    (
        &[Field::Nothing],
        r"running .*|cumulative.*|.*\bto date|ytd.*|.* ytd|balance|(?:total )?(?:cost|price|\$|cents|fuel cost) per (?:mile|mi|km|day|month|year)|(?:avg|average) (?:cost|price|miles|\$).*|(?:days|weeks|months|years|time) (?:since|between).*|miles per (?:day|month|year)|currency rate",
    ),
    (&[Field::DistanceUnit], r"(?:distance|odometer|mileage) units?|dist ?unit"),
    (&[Field::VolumeUnit], r"(?:volume|fuel|fill|quantity) units?"),
    (&[Field::DistanceUnit, Field::VolumeUnit], r"units?"),
    (&[Field::Currency], r"currency(?: code)?"),
    (
        &[Field::Economy],
        r"(?:[a-z]+ )*(?:mpgs?|mpge)(?: .*)?|(?:avg |average )?(?:gas|fuel) (?:mileage|economy|efficiency|consumption|usage|eff)|(?:avg |average )?(?:economy|efficiency|eff|consumption|usage)|(?:miles?|mi|kms?|kilometers?) per (?:gallon|gal|g|l|lit(?:er|re)|kwh)|(?:l|lit(?:er|re)s?|gal|gallons|kwh) per 100 ?(?:km|mi|miles)?|bc .*",
    ),
    (
        &[Field::Day],
        r"date ?(?:out|closed)|out date|(?:close[sd]?|completion|pick(?:ed)?[- ]?up) date|date (?:picked up|returned)|(?:date ?in|in date|(?:open(?:ed)?|drop(?:ped)?[- ]?off|check[- ]?in) date|date (?:opened|dropped off))",
    ),
    (&[Field::Until], r"(?:end(?:ing)?|arrival|return) (?:date|day)"),
    (
        &[Field::Due],
        r"next.*|.*\bdue\b.*|due.*|remind(?:er)?s?(?: (?:date|odo.*|at|me|mileage|miles|on))?|expir.*|(?:valid|good|lasts?) (?:until|till?|thru|through)|renew(?:al)? (?:date|by)|(?:do|change|replace|repeat) (?:it )?again.*",
    ),
    (
        &[Field::Every],
        r"(?:[a-z]+ )*(?:intervals?|frequency)(?: .*)?|every(?: .*)?|how often|repeat .*|recurring|reminder distance|notification .*|miles between.*",
    ),
    (
        &[Field::Price, Field::Cost],
        r"(?:[a-z$]+ )*(?:price|cost|\$|rate|paid|usd|dollars?|amount|total) (?:[a-z]+ )?per (?:gallons?|gals?|g|lit(?:er|re)s?|ltrs?|l|units?|kwh)|per (?:gallons?|gals?|g|lit(?:er|re)s?|ltrs?|l|units?|kwh)(?: (?:price|cost|rate))?|\$ per (?:gallons?|gals?|g|lit(?:er|re)s?|ltrs?|l|units?|kwh)|ppg|unit (?:price|cost|\$)|volume price|price (?:an? )?(?:gallons?|gals?|g|lit(?:er|re)s?|ltrs?|l|units?|kwh)|(?:gallons?|gals?|g|lit(?:er|re)s?|ltrs?|l|units?|kwh) (?:price|cost|rate|\$)|(?:gas|fuel|pump) (?:price|rate)|price (?:of (?:the )?(?:gas|fuel)|at (?:the )?pump)|(?:price|cost) each|each|rate",
    ),
    (
        &[Field::Start],
        r"(?:start(?:ing)?|initial|begin(?:ning)?|departure|previous|prev|old|from) (?:odo(?:meter|metre)?|meter|mileage|milage|miles?|mi|kms?|k s|kilomet(?:er|re)s?|(?:odometer |mileage )?reading|speedometer)(?: .*)?|(?:odo(?:meter|metre)?|meter|mileage|milage|miles?|mi|kms?|k s|kilomet(?:er|re)s?|(?:odometer |mileage )?reading|speedometer) (?:start|begin\w*|before|previous|from)|last odo(?:meter)?",
    ),
    (&[Field::Start, Field::Day, Field::Detail], r"start(?:ing)?|begin(?:ning)?|from"),
    (&[Field::Until, Field::Odometer, Field::Detail], r"end(?:ing)?|stop|to"),
    (
        &[Field::Trip, Field::Odometer],
        r"trip(?: .*)?|distance(?: .*)?|(?:odo(?:meter|metre)?|meter|mileage|milage|miles?|mi|kms?|k s|kilomet(?:er|re)s?|(?:odometer |mileage )?reading|speedometer) (?:driven|travell?ed|since.*|on (?:this |the )?tank|per tank|this tank|gone|between.*)|(?:driven|tank) (?:odo(?:meter|metre)?|meter|mileage|milage|miles?|mi|kms?|k s|kilomet(?:er|re)s?|(?:odometer |mileage )?reading|speedometer)|driven|difference|delta|travell?ed",
    ),
    (
        &[Field::Volume],
        r"(?:total |fuel |gas |fill |added |purchased )?(?:gallons|gals?|lit(?:er|re)s?|ltrs?|l)(?: .*)?|volume|fuel (?:amount|volume|qty|quantity|added|purchased|used|consumed|filled|in|pumped)|(?:fill|pump|purchased) (?:amount|volume)|amount of (?:fuel|gas)|how (?:much|many) (?:gas|fuel|gallons)(?: .*)?|kwh(?: .*)?|energy(?: .*)?",
    ),
    (
        &[Field::Odometer, Field::Trip, Field::Economy],
        r"(?:current |end(?:ing)? |final |arrival |vehicle |car |truck |van |engine |actual |total |service |new |at |approx |the )?(?:odo(?:meter|metre)?|meter|mileage|milage|miles?|mi|kms?|k s|kilomet(?:er|re)s?|(?:odometer |mileage )?reading|speedometer)(?: (?:on|in|when|reading|of|end|now|approx).*)?|odo ?reading|(?:odo(?:meter|metre)?|meter|mileage|milage|miles?|mi|kms?|k s|kilomet(?:er|re)s?|(?:odometer |mileage )?reading|speedometer) (?:per )?(?:odo(?:meter|metre)?|meter|mileage|milage|miles?|mi|kms?|k s|kilomet(?:er|re)s?|(?:odometer |mileage )?reading|speedometer)|clock",
    ),
    (&[Field::Odometer, Field::Price, Field::Shop], r"at"),
    (&[Field::Volume, Field::Cost, Field::Grade, Field::What], r"fuel"),
    (&[Field::Volume, Field::Cost, Field::Shop, Field::Grade], r"gas(?:oline)?|petrol|diesel"),
    (&[Field::Volume, Field::Detail], r"qty|quantity"),
    (&[Field::Kind, Field::What], r"cost (?:type|category)"),
    (&[Field::What], r"cost title|(?:parts?|work|services?|repairs?) (?:(?:&|and|or) )?(?:services?|work|repairs?|parts?)"),
    (
        &[Field::Detail],
        r"(?:invoice|receipt|ticket|ro|wo|repair order|work order|order|ref|reference|confirmation|claim|check)(?: (?:(?:or|and|&) )?(?:invoice|receipt|ticket|ro|wo|repair order|work order|order|ref|reference|confirmation|claim|check))?(?: (?:#|no|nr|id))?|bill (?:#|no|nr|id)",
    ),
    (
        &[Field::Full],
        r"(?:is )?(?:full|fill(?:ed)?)(?: (?:tank|up|fill|fill up|to full|to the top|completely))?|(?:is )?fill to full|full or partial|full partial|tank full|top(?:ped)? ?off|to the top|full tank or .*|fill ?up type",
    ),
    (&[Field::Partial], r"(?:is )?(?:partial|partly|not full)(?: .*)?"),
    (&[Field::Missed], r"(?:is )?(?:previous(?:ly)? )?(?:missed|skipped)(?: .*)?|forg[eo]t(?:ten)? last|missed fuel ?up"),
    (&[Field::Grade], r"octane(?: .*)?|(?:fuel|gas)(?:oline)? (?:type|grade|kind|octane)|grade|type of (?:fuel|gas)|tank type"),
    (
        &[Field::Share, Field::Parts, Field::Notes],
        r"(?:total )?(?:(?:spare )?parts?|spares?|labou?r|tax(?:es)?|sales tax|shipping|(?:shop |other )?fees?|materials?|supplies|disposal|sub ?total)(?: (?:cost|costs|price|\$|total|amount|charges?|usd|only))?|(?:cost|price|\$) (?:of |for )?(?:parts|labou?r|materials|tax)|\$ (?:parts|labou?r)|(?:parts|labou?r) & (?:parts|labou?r)|discount|tip|coupon",
    ),
    (&[Field::Parts, Field::Grade], r"products?"),
    (
        &[Field::Parts],
        r"(?:(?:spare|replacement|new) )?parts? .*|(?:replacement|new) parts?|part #|(?:oil|filter|fluid|tire|battery|air filter|oil filter|cabin filter) (?:used|type|brand|weight|grade|number|#|size|part #|part number)|products? used|brand (?:& |and |or )?(?:model|name|type|size)|(?:brand|parts?) used|materials? used|what i used|part (?:supplier|quantity)|(?:oil )?(?:weight|viscosity)|quarts|qts|oil (?:amount|capacity)",
    ),
    (
        &[Field::Cost, Field::Price],
        r"(?:[a-z$]+ )?(?:total|grand|invoice|out of pocket)(?: (?:cost|costs|price|paid|\$|amount|spent|bill|due|charge))?(?: .*)?|(?:[a-z]+ )?(?:cost|costs|price|amount|amt|charges?|paid|spent|spend|bill|billed|dollars|usd|cad|eur|\$+|€|£)(?: (?:(?:with|w|incl\w*|after) )?(?:[a-z$]+))?|net|otd|out the door|sum|how much(?: .*)?|what (?:(?:did|does|do|it|you|i|we|was|the) )+(?:cost|pay|paid|price|total)(?: .*)?|cash|what it cost|money",
    ),
    (&[Field::Cost, Field::Detail], r"damage"),
    (&[Field::Station], r"(?:gas|fuel|station) brand|brand of (?:gas|fuel)"),
    (&[Field::Odometer, Field::Shop], r"(?:done|did|performed|completed|serviced|repaired|fixed|installed|replaced|changed) at"),
    (
        &[Field::Shop],
        r"(?:[a-z]+ )?(?:shop|garage|dealer(?:ship)?|vendor|provider|facility|station|merchant|store|company|workshop|center|payee|supplier|business|retailer)(?: (?:name|location|used|address|city))?|(?:name of (?:the )?)?(?:(?:[a-z]+ )?(?:shop|garage|dealer(?:ship)?|vendor|provider|facility|station|merchant|store|company|workshop|center|payee|supplier|business|retailer)(?: (?:or|and|&))? (?:(?:[a-z]+ )?(?:shop|garage|dealer(?:ship)?|vendor|provider|facility|station|merchant|store|company|workshop|center|payee|supplier|business|retailer)|(?:tech(?:nician)?|mechanic|installer|contractor|person|diy|self|owner|me|home))|(?:tech(?:nician)?|mechanic|installer|contractor|person|diy|self|owner|me|home) (?:or|and|&) (?:[a-z]+ )?(?:shop|garage|dealer(?:ship)?|vendor|provider|facility|station|merchant|store|company|workshop|center|payee|supplier|business|retailer))(?: name)?|name of (?:the )?(?:shop|garage|place|dealer(?:ship)?|store|station)|where(?: .*)?|(?:event |service )?location(?: name)?|place(?: .*)?|local|city|bought (?:at|from)|purchased (?:at|from)|(?:data |information )?source|address",
    ),
    (&[Field::By], r"(?:[a-z]+ ){0,3}by(?: who(?:m)?)?|who(?: .*)?|(?:mechanic|tech(?:nician)?)(?: name)?|installer|contractor|diy(?: .*)?|self(?: or shop)?"),
    (
        &[Field::Day, Field::Status, Field::What],
        r"(?:opened|closed|completed|done|finished|performed|installed|replaced|changed|last (?:done|changed|service(?:d)?|replaced|completed|performed))(?: on| date)?",
    ),
    (
        &[Field::Day],
        r"(?:(?:service|repair|maintenance|work|visit|invoice|transaction|purchase|entry|log|order|expense|receipt|install(?:ation)?|fuel|fuel ?up|fill ?up|fill|refuel(?:ing)?|gas|posting|start|departure|event|ro|wo|ticket|shop|fix|change|oil change|today s) )?(?:dates?|day|data)(?: (?:of|(?:done|did|performed|completed|serviced|repaired|fixed|installed|replaced|changed)|in|on|paid|purchased|bought|taken|time|& time|and time|filled|last|ordered|reported|recorded|start\w*).*)?|(?:day|date) (?:& |and |or )?(?:date|day)|when(?: .*)?|date ?time|time ?stamp|last date|(?:month|mo) (?:& |and )?(?:year|yr)|(?:year|yr) (?:& |and |per )?(?:month|mo)|m+ d+(?: y+)?",
    ),
    (&[Field::Month], r"month|mo|(?:[a-z]+ )?month"),
    (&[Field::Year], r"year|yr"),
    (&[Field::Status], r"status|progress|state|complete|open|is done"),
    (
        &[Field::Kind, Field::What, Field::Grade],
        r"(?:record |expense |ticket |service |entry |event |maintenance |repair |sub ?|fill ?up )?(?:type|types|category|kind|class|group)(?: (?:of (?:service|work|expense|maintenance|repair|entry|record)|id|name))?|subtype",
    ),
    (
        &[Field::Detail],
        r"(?:[a-z]+ )*(?:declined|deferred|refused|postponed|suggested|recommended|advised|not (?:done|performed|completed|approved))(?: .*)?|recommendations?",
    ),
    (&[Field::Kind, Field::What], r"component|system"),
    (&[Field::Detail], r"(?:(?:known|the) )?(?:problems?|issues?|complaints?|symptoms?|concerns?)|what (?:was|is|s) wrong|results?|outcome|findings?"),
    (
        &[Field::What],
        r"(?:[a-z]+ )?(?:services?|works?|jobs?|tasks?|repairs?|maintenance|procedures?|operations?|upgrades?|mods?|modifications?|fix(?:es)?|projects?)(?: (?:that|was|were|has|been|got|i|we|did|performed|done|completed|description|desc|details?|name|items?|type|rendered|notes?|made|provided|needed|record|title|repairs?|maintenance|services?|work))*(?: (?:&|and|or).*)?|what(?: .*)?|items?(?: .*)?|actions?(?: taken)?|activity|events?|(?:cost |expense |income )?(?:title|name)|expenses?|subject|record desc(?:ription)?|description of .*|work order|did(?: what)?|(?:things?|stuff)(?: (?:done|i did|we did))?|purchase",
    ),
    (&[Field::What, Field::Notes], r"(?:[a-z]+ )?(?:description|desc|descr|details?|particulars)|reason(?: .*)?|purpose(?: .*)?"),
    (
        &[Field::Notes],
        r"(?:[a-z]+ )?(?:notes?|comments?|remarks?|memo|observations?|info(?:rmation)?|explanation|thoughts)(?: .*)?|(?:other|misc(?:ellaneous)?|extra|more|additional)(?: .*)?|fyi|etc|remember",
    ),
    (&[Field::Station, Field::Detail], r"brand"),
    (
        &[Field::Detail],
        r"(?:payment|pay)(?: .*)?|card|tags?|labels?|categories|warranty(?: .*)?|priority|tire pressure|psi|conditions?|weather|driver|highway|roads?|driving .*|area|country|coupon|links?|url|(?:average|avg|top) speed|temp(?:erature)?|progress|season|size|is equipped",
    ),
];

static RULES: LazyLock<Vec<(Re, &[Field])>> = LazyLock::new(|| HEADS.iter().map(|&(means, words)| (Re::new(format!("^(?:{words})$"), ""), means)).collect());

/// 'Price/gal' becomes 'price per gal', and 'IsFillToFull' 'is fill to full'.
fn words_of(text: &str) -> String {
    let calm = text.replace("kWh", "kwh");
    let calm = re!(r"([a-z])([A-Z$€£])", "g").replace(&calm, "$1 $2").to_lowercase();
    let calm = re!(r"\b([rw])\/o\b", "g").replace(&calm, "$1o");
    let calm = re!(r"\(optional\)|[*:?]+", "g").replace(&calm, " ");
    let mut long = re!(r"_|\s+", "g").replace(&calm, " ").into_owned();
    // What people shorten.
    for (short, whole) in [
        (re!(r"\bdt\b", "g"), "date"),
        (re!(r"\b(?:svce?|srvc?|serv)\b", "g"), "service"),
        (re!(r"\b(?:maint|mtn?ce|mntc)\b", "g"), "maintenance"),
        (re!(r"\bodom\b", "g"), "odometer"),
        (re!(r"\bmls\b", "g"), "miles"),
        (re!(r"\b(?:tot|ttl)\b", "g"), "total"),
        (re!(r"\brmks?\b", "g"), "remarks"),
        (re!(r"@", "g"), " at "),
        (re!(r"\(s\)", "g"), "s"),
    ] {
        if let std::borrow::Cow::Owned(next) = short.replace(&long, whole) {
            long = next
        }
    }
    // '# of gallons' is how many.
    let spelled = re!(r"\bno\.|\bnum(?:ber)?\b\.?|#", "g").replace(&long, " # ");
    let spelled = re!(format!(r"^ *# *(?:of )?(?=(?:{UNIT}|miles)\b)")).replace(&spelled, "");
    let spelled = re!(format!(r" ?/ ?(?=(?:{UNIT}|mi(?:les?)?|km|100 ?km|day|month)\b)"), "g").replace(&spelled, " per ");
    // A unit in brackets isn't part of the name.
    let named = re!(r"[([{]([^)\]}]*)[)\]}]?", "g").replace_by(&spelled, |m| if is_unit(m.or(1)) { " ".into() } else { format!(" {} ", m.or(1)) });
    let plain = |words: &str| trim(&re!(r"[^\p{L}\p{N}$€£#%&]+", "gu").replace(words, " ")).to_owned();
    let words = plain(&named);
    if words.is_empty() { plain(&spelled) } else { words }
}
fn is_unit(words: &str) -> bool {
    re!(r"^\s*(?:(?:(?:imp|imperial|in|the)\s*)?(?:mi|miles?|kms?|kilomet(?:er|re)s?|gal(?:lon)?s?|lit(?:er|re)s?|ltrs?|l|qts?|quarts?|us|uk|usd|cad|eur|gbp|dollars?|[$€£]|k|thousands?|1,?000s?|mm\/dd\/yy(?:yy)?|m\/d\/y+|dd\/mm\/yy(?:yy)?|y+-m+-d+|x|y\/n|yes\/no|%|psi)[\s./]*)+$", "i").test(words)
}
pub fn head_of(text: &str) -> Head {
    let words = words_of(text);
    // 'Odometer mi' and 'Cost $' are what they are without their unit.
    let bare = re!(r" (?:in )?(?:mi|miles|kms?|kilometers|gal(?:lon)?s?|lit(?:er|re)s?|l|usd|cad|eur|dollars|[$€£])$").replace(&words, "");
    let spaced = text.replace('_', " ");
    let volume = volume_in(&spaced);
    let means = if words.is_empty() { &[][..] } else { meaning_of(&words).or_else(|| meaning_of(&bare)).unwrap_or_default() };
    // 'Amount (gal)' is no money, and 'Price (gal)' is that of one.
    let measured = volume.and_then(|_| {
        if re!("^(?:amount|total|qty|quantity|used|added|bought|purchased)$").test(&words) {
            Some(Field::Volume)
        } else if re!(r"^(?:price|cost|\$)$").test(&words) {
            Some(Field::Price)
        } else {
            None
        }
    });
    let means = measured.into_iter().chain(means.iter().copied().filter(|&field| Some(field) != measured)).collect();
    let distance = distance_in(if words.is_empty() { "" } else { &spaced });
    ColumnHead { text: trim(&re!(r"\s+", "g").replace(text, " ")).into(), words, means, distance, volume }.into()
}
fn meaning_of(words: &str) -> Option<&'static [Field]> {
    RULES.iter().find(|(rule, _)| rule.test(words)).map(|(_, fields)| *fields)
}
/// A column nobody has named.
pub static UNNAMED: LazyLock<Head> = LazyLock::new(Head::default);
bridge! {
    "headOf" => |given| say(head_of(&given.get::<String>(0)?)),
    "UNNAMED" => |given| say(&*UNNAMED),
}
