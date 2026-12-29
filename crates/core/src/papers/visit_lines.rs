//! The rows of a paper, ready to look for words and for what stands next to them.
use super::{
    paper::Row,
    rows::is_photo,
    visit_words::{Cache, Mended, Mender, Speller, alike, is_known, mender, speller},
};
use crate::{
    js::{
        Re, num,
        text::{len, slice, trim},
    },
    records::Piece,
    same::Same,
};
use serde::{Deserialize, Serialize};
use std::sync::{LazyLock, RwLock};
pub type Line = Same<LineOnPaper>;
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LineOnPaper {
    /// Its place among all lines of the visit, from 0.
    pub at: usize,
    pub page: f64,
    /// As it stands there, with a tab before each new column. `shape` and `digits` are the same text letter by letter.
    pub text: String,
    /// For words: small letters, and what looks alike is the same. See `says`.
    pub shape: String,
    /// For numbers: '1O5' and 'l05' are 105.
    pub digits: String,
    pub cells: Vec<Cell>,
    pub pieces: Vec<Piece>,
    pub middle: f64,
    pub height: f64,
    /// Whether its page was read from a picture, so that anything on it can be misread.
    pub is_photo: bool,
}
/// What stands in one column of a line.
pub type Cell = Same<CellOnLine>;
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CellOnLine {
    pub text: String,
    /// Where it begins and ends in the text of the line.
    pub from: usize,
    pub to: usize,
    pub left: f64,
    pub right: f64,
}
/// A part of a line.
pub type Place = Same<PlaceOnLine>;
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaceOnLine {
    pub line: Line,
    pub from: usize,
    pub to: usize,
}

pub fn place(line: &Line, from: usize, to: usize) -> Place {
    PlaceOnLine { line: line.clone(), from, to }.into()
}
pub fn lines_of(rows: &[Row]) -> Vec<Line> {
    let photos: Vec<_> = rows.iter().filter(|r| is_photo(&r.pieces)).map(|r| r.page).collect();
    rows.iter()
        .enumerate()
        .map(|(at, row)| {
            let pieces = &row.pieces;
            let average = |value: fn(&Piece) -> f64| pieces.iter().map(value).sum::<f64>() / pieces.len().max(1) as f64;
            let mut line = LineOnPaper {
                at,
                page: row.page,
                text: row.text.clone(),
                shape: shaped(&row.text),
                digits: as_digits(&row.text),
                cells: vec![],
                pieces: pieces.clone(),
                middle: average(|p| p.y + p.height / 2.),
                height: average(|p| p.height),
                is_photo: photos.contains(&row.page),
            };
            let mut start = 0;
            line.cells = row
                .text
                .split('\t')
                .map(|s| {
                    let from = start;
                    let to = from + len(s);
                    start = to + 1;
                    CellOnLine { text: s.into(), from, to, left: x_of(&line, from), right: x_of(&line, to) }.into()
                })
                .collect();
            line.into()
        })
        .collect()
}
/// Each piece with where it begins in the text of its line.
fn pieces_within(line: &LineOnPaper, from: usize, to: usize) -> impl Iterator<Item = (&Piece, usize)> {
    let mut start = 0;
    line.pieces.iter().filter_map(move |p| {
        let begin = start;
        let end = begin + len(&p.text);
        start = end + 1;
        (begin < to && end > from).then_some((p, begin))
    })
}
pub fn pieces_at(p: &Place) -> Vec<Piece> {
    pieces_within(&p.line, p.from, p.to).map(|(piece, _)| piece.clone()).collect()
}
/// A part of what one piece says.
pub type Part = Same<PartOfPiece>;
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PartOfPiece {
    pub piece: Piece,
    /// Where it begins and ends in the text of the piece.
    pub from: usize,
    pub to: usize,
}

pub fn parts_at(p: &Place) -> Vec<Part> {
    pieces_within(&p.line, p.from, p.to)
        .map(|(piece, begin)| PartOfPiece { piece: piece.clone(), from: p.from.saturating_sub(begin), to: len(&piece.text).min(p.to - begin) }.into())
        .collect()
}
/// How likely every sign of a place was read right, from 0 to 1. What stood in the file as words wasn't misread at all.
pub fn clearness(p: &Place) -> f64 {
    pieces_within(&p.line, p.from, p.to)
        .map(|(piece, begin)| {
            let size = len(&piece.text);
            num::pow(piece.sure.unwrap_or(1.), (p.to.min(begin + size) as f64 - p.from.max(begin) as f64) / size as f64)
        })
        .product()
}
const WORD: f64 = 6.;
/// The same for a word of it. A long sentence with one wrong letter still says what it says.
pub fn legibility(p: &Place) -> f64 {
    pieces_within(&p.line, p.from, p.to).map(|(piece, _)| num::pow(piece.sure.unwrap_or(1.), (WORD / len(&piece.text) as f64).min(1.))).fold(1., f64::min)
}
/// From here on, a value can be counted on. Of 2,640 numbers on photos that were as clear as this, two were wrong.
pub const CLEAR: f64 = 0.8;
/// This is enough for a value that something else on the paper proves.
pub const LEGIBLE: f64 = 0.4;
/// Whether digits right beside a number on a photo may belong to it: '1 51,204', '1512 04' and '1 249.99'.
pub fn is_split(p: &Place) -> bool {
    if !p.line.is_photo {
        return false;
    }
    let digits = &p.line.digits;
    let text = trim(slice(digits, p.from as isize, Some(p.to as isize)));
    let mut parts = text.split(['.', ',']);
    let first = parts.next().unwrap_or_default();
    if !re!(r"^\d+$").test(first) {
        return false;
    }
    let more = parts.next_back();
    let room = if more.is_none() {
        6usize.saturating_sub(first.len())
    } else if more.is_some_and(|s| len(s) == 2) && first.len() == 3 {
        3
    } else {
        3usize.saturating_sub(first.len())
    };
    let ahead = re!(r"(?<!\d)\d+(?= $)").exec(slice(digits, 0, Some(p.from as isize))).map_or(0, |m| m.all().len());
    let behind = if more.is_some() { 0 } else { re!(r"^ (\d+)").exec(slice(digits, p.to as isize, None)).map_or(0, |m| m.or(1).len()) };
    [ahead, behind].iter().any(|&n| n > 0 && n <= room)
}
/// How far from the left edge of the page a letter stands.
pub fn x_of(line: &LineOnPaper, index: usize) -> f64 {
    pieces_within(line, index, index.saturating_add(1))
        .next()
        .or_else(|| pieces_within(line, index.saturating_sub(1), index).next())
        .or_else(|| line.pieces.last().map(|p| (p, 0)))
        .map_or(0., |(p, begin)| p.x + p.width * ((index.saturating_sub(begin)) as f64 / len(&p.text).max(1) as f64).clamp(0., 1.))
}
/// Digits inside a word are misread letters. At its end they may be real: 'CORR2', but 'TOTAL 68'.
fn shaped(text: &str) -> String {
    let mut lower = text.to_lowercase();
    // Some letters get longer when they get small, and then nothing would stand at the same place any more.
    if len(&lower) != len(text) {
        lower = text.to_ascii_lowercase()
    }
    if !lower.bytes().any(|b| b.is_ascii_digit() || b"|!$".contains(&b)) {
        return lower.replace('i', "l");
    }
    re!(r"[a-z0-9|!$]*[a-z][a-z0-9|!$]*", "g")
        .replace_by(&lower, |m| {
            let w = m.all();
            let letters = w.bytes().filter(u8::is_ascii_lowercase).count();
            let tail = re!(r"(?:\d{2,}|\$\d*)$").search(w).unwrap_or(w.len());
            if letters > 2 && letters * 2 > tail { alike(&w[..tail]) + &w[tail..] } else { w.replace('i', "l") }
        })
        .into_owned()
}
/// Letters inside a number are misread digits.
fn as_digits(text: &str) -> String {
    if !text.bytes().any(|c| c.is_ascii_digit()) {
        return text.into();
    }
    re!(r"(?<![A-Za-z])[\dOoQDIl|SBZ]*\d[\dOoQDIl|SBZ]*(?:[.,/:-][\dOoQDIl|SBZ]+)*(?![A-Za-z])|(?<![A-Za-z\d])[OoIlSB]{1,3}[.,]\d\d(?!\w)", "g")
        .replace_by(text, |m| {
            // An 'S' before an amount is a '$'.
            let word = re!(r"^S(?=\d[\d,]*[.,]\d\d$)").replace(m.all(), "$");
            let letters = word.bytes().filter(|c| c.is_ascii_alphabetic() || *c == b'|').count();
            if letters > word.bytes().filter(u8::is_ascii_digit).count() && !re!(r"^[Oo][.,]").test(&word) {
                return word.into_owned();
            }
            word.chars()
                .map(|c| match c {
                    'I' | 'l' | '|' => '1',
                    'S' => '5',
                    'B' => '8',
                    'Z' => '2',
                    'O' | 'o' | 'Q' | 'D' => '0',
                    _ => c,
                })
                .collect()
        })
        .into_owned()
}
const LINK: &str = r"[ \t.,/:#&()_'’-]*";
/// The words of all rules, to find them again in a label where one letter was misread.
static SPELLING: LazyLock<RwLock<Mender<Speller>>> = LazyLock::new(|| {
    let mut spelling = speller(Some(5));
    // Learn the rules in order before reading the first line, even those whose patterns haven't been needed yet.
    for word in
        r"next due expires expire expiration exp date valid until thru good through come back warranty warr birth dob of in service prod production build built
original purchase last visit shipped on ships arriving arrives estimated delivery orig inv invoice sale order receipt previous prior since loss accident
incident compliant first registered rev revised revision established mfg manufactured dot tags registration approved authorized estimate offer coupon
recall use renewal license member appointment for follow up by or before sold delivered del completed completion closed close finished finish ready out
time picked serviced performed work repair installed install test tested inspection inspected done complete invoiced bill billing transaction trans tran
paid payment received posted printed print reprinted reprint written prepared created estimator writer opened open ro r.o. arrived drop off dropped started
start check checked wo appt scheduled requested called promised promise dated today and issued ordered placed your quote effective policy period term
begins oil change maintenance recommended vehicle veh make model year yr car body description info information auto mk mfr manufacturer mod mdl name
customer states cust stated says said there reports requests request req asks asked complains complaint concern concerned hears feels notices would like
brought c s owner guest client that driver complained complaining per what was wrong advise please pls reason you told us guarantee guaranteed guarantees
limited lifetime month months years no any claim all claims is against covers warranties warranted factory hereby herein authorize signature authorization
lien liability liable not responsible disclaims disclaimer seller merchantability return returns refund refunds exchanges thank thanks appreciate we accept
take pursuant certify unless records copy subject to storage charges abandoned call book online survey tell how did do review refer a friend every the
purpose recycle pour also bought people who if when after whichever comes see store ask about save saved savings coupons restocking most vehicles cars
rewards loyalty points free with are dear sincerely kind regards questions www contact privacy federal state law acknowledge acknowledges parts used
replaced old discarded prices price will keep this i agree understand fully consent text messages opt our word models some without as agreement manual
owners customers unlimited 7 days proudly break them need it needed treadwear mileage declined declines decline decl declnd refused deferred defer at yet
opted backordered cancelled canceled skipped postponed wants wait think thinks approval get have want approve perform replace fix didn t could couldn
waiting awaiting bring returning offered included n applicable possible isn wasn impossible does doesn don necessary required fitted equipped present
accessible visible measured seen available purchased elsewhere unable void voided none apply charge recommend recommends recommending recommendation
recommendations rec further additional be suggest suggests suggested suggestion advised advises should must needs needing overdue soon plan consider
monitor watch an eye future upcoming schedule shop dealer re let talk may require requires quoted approaching again nearing within winter fall spring
summer can earliest idea est recheck getting d cost run torque retighten retightened retorque retorqued torqued runs rplcd repl r instld removed repaired
bypassed reconnected connected resealed painted poured stored towed welded tightened adjusted cleaned lubricated lubed greased programmed reprogrammed
reflashed calibrated recalibrated secured straightened refinished repainted blended swapped plugged patched rebuilt machined resurfaced turned washed
vacuumed detailed shampooed polished waxed recharged evacuated bled flushed drained refilled filled topped set both were rotated balanced aligned mounted
remounted updated fixed aimed freed soldered spliced taped reattached attached refitted jump jumped changed exchanged renewed corrected inflated added put
new aired took transferred cleared treated sprayed applied coated inserted winched unlocked reset duplicated cut swept relearned winterized summerized
undercoated rustproofed trimmed glued bolted reinstalled diagnosed scanned ckd chkd verified load pressure road drove confirmed found looked traced
examined evaluated smoke worn bald wearing dirty cracked cracks cracking crack leak leaks leaking leaked seep seeps seeping seepage sweats sweating thin
low weak contaminated corroded corrosion noisy noise loose torn split bulge bulging hole holes cupped cupping feathered uneven dry rot rotted rust rusted
rusty bent broken missing failed failing fail fails inoperative inop burned burnt working streaking streaks chattering bad poor marginal critical squeal
squeals squeaks grinding vibration pulsation aged damaged faulty defective obstructed clogged swollen frayed glazed moisture little play excessive past
attention wet damp drips dripping end life spec below minimum limit fouled warped pitted pitting seized stuck sticking scored brittle stripped pinched
shorted slipping separating rubbing overheating dead light lights lamp bulb beam headlight headlamp taillight cold cooling blows warm blowing look looks
still reused ok okay pass passed passes fine fair normal clean clear concerns issues issue problems problem codes damage specs tight green satisfactory
acceptable sat excellent even wear gone works operational recalls loaner loan rental shuttle ride valet roadside contract membership club card balance
discount tax deposit insurance tip wash financing credit services repairs items suggestions coming jobs remember note safety now list optional proposed
proposal hold outstanding remaining unsold unfinished waived wish urgent truck total advisories alerts health pending options red yellow amber caution
later high priority comments complaints symptom symptoms cause ause cuse case caue caus multi point checklist courtesy report emissions tire pressures
tread depth fluids under hood fluid levels brakes tires results percentages wipers inside interior exterior saw findings inspections checks outside notes
remarks technician tech todays rendered labor made job operations includes package correction corrections resolution labour operation materials part
products merchandise number totals summary details payments terms conditions notice important gift account gal gallon ppg ppu rate hourly hour axle unit
sub subtotal subtotals ttl taxable amount pretax net non excl vat ex excluding tot subtot subtl insurer pay pays portion share company ins billed less from
covered goodwill deductible owes responsibility incl inc including w taxes gst hst pst qst tps tvq mwst local city county sublet gog g.o.g misc supplies
fees discounts hours qty gallons pieces item internal cash given full charged tendered visa mastercard master amex american express debit down contactless
apple google zelle venmo paypal app prepaid financed cfna synchrony fleet cheque discover mc ach affirm grand final ticket owed fuel bal amt owe left
material fee disposal hazardous hazmat haz waste removal handling management epa environmental recycling surcharge freight shipping core promo promotion
rebate markdown match totale hr filter coolant belt prepare prep strip retire retired decommission decommissioned battery batteries antifreeze filters sum
l p gas ube lbe lue lub other others miscellaneous paint lube grease goods automotive autos center garage motor motors motorsports centre brake muffler
mufflers exhaust transmission transmissions collision care llc ltd co sons son daughter daughters bros brothers family performance dealership towing
recovery alignment wheel wheels glass radiator diesel mart market supply warehouse wholesale station fuels petroleum gasoline petrol travel imports import
specialists specialist mechanic mechanics mechanical electric group llantas taller barn depot pit stop speed quick lubricants autohaus clinic detailing
smog autoglass supercenter locksmith locksmiths undercoating rustproofing dent suspension offroad powersports mutual agency hardware customs windshield
windshields tint salvage machine toyota honda ford chevrolet chevy gmc buick cadillac pontiac nissan subaru hyundai kia mazda volkswagen chrysler dodge
jeep ram lexus acura infiniti bmw mercedes audi volvo mitsubishi lincoln autozone napa midas meineke firestone goodyear jiffy pep boys walmart costco maaco
aamco safelite carmax caliber monro mavis valvoline les schwab big o division department dept dmv secretary bureau collector assessor clerk statement page
ship insured phone tel fax cashier advisor odometer plate vin welcome serving mon monday com keytag bay register duplicate address exchange record history
meter color certified owned never tag carrier lienholder attn pump grade product mobile paintless window tinting sales custom assistance emergency
restoration quality professional foreign domestic general major minor makes expert experts fast honest reliable affordable best official licensed pa ny nys
va tx ma nh nc la mo vt wv ri de ut hi rotation replacement remove installation instl reseal resurface flush adjust align rotate rebuild overhaul diagnose
diagnosis diagnostic diagnostics diag find inspect scan program programming reprogram calibrate calibration update detail shampoo wax polish tow winch
lockout refinish blend weld mount mounting plug patch recharge evacuate bleed drain fill reconnect tighten lubricate treatment undercoat swap changeover
restore cleaning adjustment lubrication respray reattach extraction extract reconditioning recondition refurbish conversion retrofit modification
fabrication fabricate winterize summerize sanitize disinfect deodorize cutting straighten solder splice rewire relocate reupholster coating repaint hotel
id v serial identification ending ends digits named deliver associate greeter served adviser salesman salesperson rep inspector adjuster agent signed ph
home cell bus cont lic stock acct auth terminal ref reference trn reg po miles odo speedometer slsm type method status code op top rains rain rewash renew
gals volume pumped liters litres liter litre ltr ltrs g unleaded regular unl premium midgrade mid plus super e85 octane ext extended extension visits
quotation org current initial waives waive only preliminary has around ballpark me know go ahead slip installer sku upc count tend perks tracking counter
pick pickup balancing kit cleaner tool tools oz pack pk bottle spray gauge charger cable cables towel towels sponge tape each ea washer brush mitt soap
proofing recalibration special specials offers one miss show milk chicken beef bread eggs cheese banana bananas apples lettuce tomato tomatoes potato
potatoes onions cereal juice soda yogurt butter pasta coffee sugar flour detergent paper bath tissue toilet toothpaste diapers dog food cat chips cookies
turkey bacon sausage salad pizza ice cream mobil1 mobil 1 castrol pennzoil quaker havoline rotella supertech x rainx prestone zerex stp fram wix purolator
ngk autolite acdelco motorcraft mopar trico anco armor armorall turtle meguiars meguiar everstart seafoam sea foam gumout techron parking length stay rent
renter toll plaza turnpike citation hail upholstery autoworks spa hand wrecker evidence proof certificate declarations validation title missions emission
annual compliance sheet tester analysis sticker gvw obd overall result cca volts voltage cranking rejected reject reminder late camber caster toe actual
memo entry entered exit exited recalibrate recal overhauled tinted flat trip plans certificates protection printout form drive away based tuesday wednesday
thursday friday saturday sunday fitting tips gratuity hook hookup flatbed hazard donation bag plastic shopping deal win sweepstakes feedback setup track
tune electrical refrigerant freon r134a 134a r1234yf bosch denso duralast dorman dayco moog kyb timken akebono raybestos brembo gear fork chain bar fltr
flter lifter lifters head gasket gaskets cylinder heads timing chains cover pan camshaft camshafts crankshaft main seal short block long piston pistons
engine assembly mi km departure starting arrival incoming milage reading odometr odom mlg kilometrage speedo kilometers kilometres kms came reaches
interval over range mpg driven than more psi radius num nr tkt document doc cert trx txn vendor supplier continued continues quantity hrs opcode bin line
oper immediate log orders nhtsa bulletin bulletins tsb tsbs earlier invoices"
            .split_ascii_whitespace()
    {
        spelling.learn(word, None)
    }
    RwLock::new(mender(spelling, |words| words.iter().any(|w| w == "not" || w.len() > 7)))
});
fn rule_of(phrase: &str) -> String {
    let mut spelling = SPELLING.write().unwrap_or_else(|e| e.into_inner());
    phrase
        .split(' ')
        .map(|word| {
            if spelling.rules.exact(&alike(word)).is_none() {
                spelling.rules.learn(word, None);
            }
            // 'Paid' with a round 'd' is the 'Palo' of a street.
            if len(word) <= 4 {
                return shaped(word);
            }
            // Dot matrix printers make round letters that all look like an O.
            re!(r"[cdo]", "g")
                .replace_by(&alike(word), |m| match m.all() {
                    "c" => "[co]",
                    "d" => "[do]",
                    _ => "[ocdq]",
                })
                .into_owned()
        })
        .collect::<Vec<_>>()
        .join(LINK)
}
pub fn says_source(phrases: &[&str], only: bool, last: bool) -> String {
    let start = if only { "^[^a-z]*" } else { "(?<![a-z])" };
    let end = if only || last { "[^a-z]*$" } else { "(?![a-z])" };
    let words = phrases.iter().map(|p| rule_of(p)).collect::<Vec<_>>().join("|");
    format!("{start}(?:{words}){end}")
}
/// A rule for the shape of a line or a label that finds these words, also without the space between them.
pub fn says(phrases: &[&str]) -> Re {
    Re::new(says_source(phrases, false, false), "")
}
/// The same if there is nothing else but numbers and signs.
pub fn says_only(phrases: &[&str]) -> Re {
    Re::new(says_source(phrases, true, false), "")
}
/// The same if they are the last words, and so the ones next to the value.
pub fn says_last(phrases: &[&str]) -> Re {
    Re::new(says_source(phrases, false, true), "")
}
/// 'W.O.' is one too.
pub fn has_words(text: &str) -> bool {
    re!(r"[a-z]{2}|\b[a-z]\. ?[a-z]\b", "i").test(text)
}
#[derive(Clone, Copy, Default, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Where {
    #[default]
    Before,
    Above,
}
/// The words that tell what a value is: before it in its line, or else above it, as on a form with a table.
pub type Label = Same<LabelOnPaper>;
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LabelOnPaper {
    pub text: String,
    pub shape: String,
    #[serde(rename = "where")]
    pub where_: Where,
    pub place: Place,
}

/// Puts the spaces of a sentence right, with the words of the rules and those that shops use.
pub fn spaced(text: &str) -> Mended {
    SPELLING.read().unwrap_or_else(|e| e.into_inner()).mend(text)
}
/// Words with one wrong letter become the word of a rule that they look like.
fn spelled(shape: &str) -> String {
    let spelling = SPELLING.read().unwrap_or_else(|e| e.into_inner());
    re!(r"[a-z]{5,}", "g")
        .replace_by(shape, |m| {
            let word = m.all();
            if let Some(exact) = spelling.rules.exact(word) {
                return alike(exact);
            }
            if !is_known(word)
                && let Some(almost) = spelling.rules.almost(word)
            {
                return alike(&almost);
            }
            alike(word)
        })
        .into_owned()
}
/// Short words that turn a sentence around, with a letter missing, where they can't be anything else: 'were ot installed', 'customer sid no'.
static MISREAD: LazyLock<Vec<(Re, &str)>> = LazyLock::new(|| {
    vec![
        (
            Re::new(
                r"\b(?:ot|nt|no[ -]t)(?= (?:installed|needed|done|replaced|included|covered|necessary|required|tested|checked|performed|approved|authorized)\b)",
                "gi",
            ),
            "not",
        ),
        (
            Re::new(
                r"\bno(?= (?:needed|required|necessary|approved|authorized)\b)|(?<=\b(?:is|are|was|were|been) )no(?= (?:installed|done|replaced|included|covered|tested|checked|performed)\b)",
                "gi",
            ),
            "not",
        ),
        (Re::new(r"\b(?:aid|sid|sad|sai)(?= no\b)", "gi"), "said"),
        (Re::new(r"(?<=\bsaid )[no](?=[.,;]|\W*$)", "gi"), "no"),
        (Re::new(r"\b(?:aid|pid|pad|pai)(?= (?:b[ -]?y|in full|with (?:check|cash|card))\b)", "gi"), "paid"),
        (Re::new(r"\bb[ -]y\b|(?<=\bpaid )[by](?= ins)", "gi"), "by"),
        (Re::new(r"\binspec\b", "gi"), "inspect"),
        (Re::new(r"\b(sub)?(?:otal|ttal|toal|totl)\b", "gi"), "$1total"),
        (Re::new(r"\bwashe(?= fluid)", "gi"), "washer"),
        (Re::new(r"(?<=\bsyn(?:th(?:etic)?)? )bled\b", "gi"), "blend"),
    ]
});
fn reread(text: &str) -> String {
    let mut words = text.to_owned();
    for (wrong, right) in MISREAD.iter() {
        if let std::borrow::Cow::Owned(s) = wrong.replace(&words, right) {
            words = s
        }
    }
    words
}
/// The shape of a sentence, for the rules of says.
pub fn shape_of(text: &str) -> String {
    static CACHE: LazyLock<Cache<String>> = LazyLock::new(Cache::default);
    CACHE.get(text, |s| spelled(&shaped(&reread(&spaced(s).text))))
}
fn label_at(line: &Line, from: usize, to: usize, where_: Where) -> Label {
    let text = trim(slice(&line.text, from as isize, Some(to as isize)));
    LabelOnPaper { text: text.into(), shape: shape_of(text), where_, place: place(line, from, to) }.into()
}
/// They don't tell what a value is, so the words before them still count: 'Last visit  72,918 on Dec 14'.
static LINKS: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^(?:[^a-z]|\d ?(?:ml|mlles|km)(?![a-z])|(?<![a-z])(?:on|at|or|by|and|to|of|from|the|ls|was|no|nr|number)(?![a-z]))*$", ""));
/// The nearest words to the left.
pub fn before(p: &Place) -> Option<Label> {
    let line = &p.line;
    let from = p.from;
    let own = line.cells.iter().find(|c| c.from <= from && from <= c.to);
    let named = own.filter(|c| has_words(slice(&line.text, c.from as isize, Some(from as isize))));
    if let Some(c) = named
        && !LINKS.test(slice(&line.shape, c.from as isize, Some(from as isize)))
    {
        return Some(label_at(line, c.from, from, Where::Before));
    }
    let cell = line.cells.iter().rev().find(|c| c.to <= own.map_or(from, |o| o.from) && has_words(&c.text));
    cell.or(named).map(|c| label_at(line, c.from, if named.is_some() { from } else { c.to }, Where::Before))
}
/// How many lines above a value its label can be. On a form, other columns can have lines in between.
const ABOVE: usize = 4;
/// The nearest words right above, if no other value stands between them or with them.
pub fn above(lines: &[Line], p: &Place) -> Option<Label> {
    let line = &p.line;
    let (left, right) = (x_of(line, p.from), x_of(line, p.to));
    for back in 1..=ABOVE {
        let other = lines.get(line.at.checked_sub(back)?)?;
        if other.page != line.page || line.middle - other.middle > ABOVE as f64 * 1.6 * line.height.max(other.height) {
            return None;
        }
        let off = |c: &Cell| (c.left + c.right - left - right).abs();
        let nearest = |overlap: bool| {
            other
                .cells
                .iter()
                .filter(|c| if overlap { c.right.min(right) > c.left.max(left) } else { (c.left - left).abs() < 0.02 })
                .min_by(|a, b| off(a).total_cmp(&off(b)))
        };
        if let Some(cell) = nearest(true).or_else(|| nearest(false)) {
            return (has_words(&cell.text) && !re!(r"\d\d").test(&cell.text)).then(|| label_at(other, cell.from, cell.to, Where::Above));
        }
    }
    None
}
fn rule(g: &mut crate::bridge::Given, only: bool, last: bool) -> crate::bridge::Answer {
    let args = (0..g.len()).map(|i| g.get::<String>(i)).collect::<Result<Vec<_>, _>>()?;
    let phrases = args.iter().map(String::as_str).collect::<Vec<_>>();
    crate::bridge::say(serde_json::json!({"$regex":[says_source(&phrases,only,last),""]}))
}
bridge! {
"linesOf"=>|g|say(lines_of(&g.get::<Vec<Row>>(0)?)),
"piecesAt"=>|g|say(pieces_at(&g.get(0)?)),
"partsAt"=>|g|say(parts_at(&g.get(0)?)),
"clearness"=>|g|say_number(clearness(&g.get(0)?)),
"legibility"=>|g|say_number(legibility(&g.get(0)?)),
"CLEAR"=>|g|say(CLEAR),
"LEGIBLE"=>|g|say(LEGIBLE),
"isSplit"=>|g|say(is_split(&g.get(0)?)),
"xOf"=>|g|say_number(x_of(&g.get(0)?,g.get(1)?)),
"says"=>|g|rule(g,false,false),
"saysOnly"=>|g|rule(g,true,false),
"saysLast"=>|g|rule(g,false,true),
"hasWords"=>|g|say(has_words(&g.get::<String>(0)?)),
"spaced"=>|g|say(spaced(&g.get::<String>(0)?)),
"shapeOf"=>|g|say(shape_of(&g.get::<String>(0)?)),
"before"=>|g|say(before(&g.get(0)?)),
"above"=>|g|say(above(&g.get::<Vec<Line>>(0)?,&g.get(1)?)),
}

#[test]
fn odd_letters_do_not_become_ascii_words() {
    for _ in 0..60 {
        assert!(!has_words("xK"));
        assert!(!has_words("xſ"));
    }
}

#[test]
fn spaces_around_odd_letters() {
    assert_eq!(shape_of("abcdefK"), "abcdefk");
    assert_eq!(shape_of("abcdefſ"), "abcdefſ");
}

#[test]
fn recognizes_labels_and_keeps_their_places() {
    let reading = spaced("OdometerReading");
    assert_eq!(reading.text, "Odometer Reading");
    assert_eq!(reading.place(9), 8);
    assert_eq!(shape_of("INVO1CE DATE"), "lnvolce date");
    let label = says(&["quaznorf"]);
    assert!(label.test(&shape_of("quaznrf")));
}
