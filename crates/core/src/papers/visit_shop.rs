//! Who did the work. The name mostly stands on top in the largest letters, but some shops hide it at the bottom or in a word of thanks.
use super::{
    job_words::{jobs_in, names_part},
    paper::{About, Said},
    visit_lines::{Line, Place, above, legibility, pieces_at, place, says},
    visit_moods::{Mood, moods_of},
    visit_text::name_of,
    visit_words::{Speller, alike, is_known, is_trade_word, speller},
};
use crate::js::{
    Re,
    text::{len, slice, trim},
};
use crate::sort::InOrder;
use std::{collections::HashSet, ops::Deref, sync::LazyLock};
struct Part {
    place: Place,
    text: String,
    /// The paper says that this is the shop: 'Thank you for choosing …', 'Station: …'.
    told: bool,
    at: usize,
}
impl Deref for Part {
    type Target = Place;
    fn deref(&self) -> &Place {
        &self.place
    }
}
impl Part {
    fn shape(&self) -> &str {
        slice(&self.line.shape, self.from as isize, Some(self.to as isize))
    }
}
/// The first page.
struct Sheet<'a> {
    lines: &'a [Line],
    /// Each of them without spaces and signs.
    squashed: Vec<String>,
    /// The addresses of websites and mailboxes, also without signs: 'harborlaneauto'.
    sites: HashSet<String>,
    /// How high most letters are.
    usual: f64,
}
/// What else many names are made of.
static SPELLING: LazyLock<Speller> = LazyLock::new(|| {
    let mut names = speller(None);
    for w in r"auto automotive autos car cars tire tires lube oil service services service center garage motor motors motorsports repair repairs center centre parts brake
brakes muffler mufflers exhaust transmission transmissions collision body care fuel gas shop express inc llc ltd co sons son daughter daughters bros
brothers family performance wash dealership towing recovery alignment wheel wheels battery batteries glass radiator diesel truck mart market store supply
warehouse wholesale club station fuels petroleum gasoline petrol travel imports import specialists specialist mechanic mechanics mechanical electric group
llantas taller barn depot pit stop speed quick lubricants works autohaus clinic detailing inspections smog emissions autoglass supercenter locksmith
locksmiths undercoating rustproofing dent suspension offroad powersports insurance mutual agency hardware customs windshield windshields tint salvage
recycling machine toyota honda ford chevrolet chevy gmc buick cadillac pontiac nissan subaru hyundai kia mazda volkswagen chrysler dodge jeep ram lexus
acura infiniti bmw mercedes audi volvo mitsubishi lincoln advanced affordable alley american avenue beach blue bridge budget canyon central certified
change city classic coast community complete corner country county creek crossing custom desert discount downtown eagle east eastern economy expert experts
first forest friendly golden green harbor heritage highland highlands highway hill hills hometown honest independent instant interstate island junction
lake liberty master masters meadow meadows midway mobile modern mountain national neighborhood north northern pacific park patriot pioneer plaza prairie
precision premier professional quality rapid reliable ridge river road royal shield silver south southern speedy spring springs state street summit sunrise
sunset superior town total trusted union united valley value village west western xpress".split_ascii_whitespace(){names.learn(w,None)}
    names
});
static BUSINESS: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "auto",
        "automotive",
        "autos",
        "car",
        "cars",
        "tire",
        "tires",
        "lube",
        "oil",
        "service",
        "services",
        "service center",
        "garage",
        "motor",
        "motors",
        "motorsports",
        "repair",
        "repairs",
        "center",
        "centre",
        "parts",
        "brake",
        "brakes",
        "muffler",
        "mufflers",
        "exhaust",
        "transmission",
        "transmissions",
        "collision",
        "body",
        "care",
        "fuel",
        "gas",
        "shop",
        "express",
        "inc",
        "llc",
        "ltd",
        "co",
        "sons",
        "son",
        "daughter",
        "daughters",
        "bros",
        "brothers",
        "family",
        "performance",
        "wash",
        "dealership",
        "towing",
        "recovery",
        "alignment",
        "wheel",
        "wheels",
        "battery",
        "batteries",
        "glass",
        "radiator",
        "diesel",
        "truck",
        "mart",
        "market",
        "store",
        "supply",
        "warehouse",
        "wholesale",
        "club",
        "station",
        "fuels",
        "petroleum",
        "gasoline",
        "petrol",
        "travel",
        "imports",
        "import",
        "specialists",
        "specialist",
        "mechanic",
        "mechanics",
        "mechanical",
        "electric",
        "group",
        "llantas",
        "taller",
        "barn",
        "depot",
        "pit",
        "stop",
        "speed",
        "quick",
        "lubricants",
        "works",
        "autohaus",
        "clinic",
        "detailing",
        "inspections",
        "smog",
        "emissions",
        "autoglass",
        "supercenter",
        "locksmith",
        "locksmiths",
        "undercoating",
        "rustproofing",
        "dent",
        "suspension",
        "offroad",
        "powersports",
        "insurance",
        "mutual",
        "agency",
        "hardware",
        "customs",
        "windshield",
        "windshields",
        "tint",
        "salvage",
        "recycling",
        "machine",
        "toyota",
        "honda",
        "ford",
        "chevrolet",
        "chevy",
        "gmc",
        "buick",
        "cadillac",
        "pontiac",
        "nissan",
        "subaru",
        "hyundai",
        "kia",
        "mazda",
        "volkswagen",
        "chrysler",
        "dodge",
        "jeep",
        "ram",
        "lexus",
        "acura",
        "infiniti",
        "bmw",
        "mercedes",
        "audi",
        "volvo",
        "mitsubishi",
        "lincoln",
    ])
});
/// Names that say it all, although there is no trade in them.
static CHAIN: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "autozone",
        "napa",
        "midas",
        "meineke",
        "firestone",
        "goodyear",
        "jiffy",
        "pep boys",
        "walmart",
        "costco",
        "maaco",
        "aamco",
        "safelite",
        "carmax",
        "caliber",
        "monro",
        "mavis",
        "valvoline",
        "les schwab",
        "big o",
    ])
});
/// Gas stations are called like their gas, and put the number of the station or a kind of gas behind it: 'SHELL V-POWER', 'ARCO 4471'.
static STATION: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:arco|shell|esso|exxon|mobil|chevron|texaco|marathon|sunoco|circle k|conoco|valero|citgo|phillips 66|bp|speedway|gulf|sinclair|petro-canada|ultramar|husky)$",
        "i",
    )
});
static MORE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"(?<=^(?:arco|shell|esso|exxon|mobil|chevron|texaco|marathon|sunoco|circle k|conoco|valero|citgo|phillips 66|bp|speedway|gulf|sinclair|petro-canada|ultramar|husky)) (?:express pay|#? ?\d{2,})(?: .*)?$|(?<=[a-z]) (?:v-?power|nitro\+|synergy|techron)$",
        "i",
    )
});
/// Who gives out registrations.
static OFFICE: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "motor vehicle division",
        "motor vehicles",
        "department of",
        "dept of",
        "dmv",
        "secretary of state",
        "bureau of",
        "tax collector",
        "tax assessor",
        "county clerk",
    ])
});
/// What the paper is called, who it is for, what stands on every form, and what is said about the work or the money.
static FORM: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "invoice",
        "receipt",
        "estimate",
        "quote",
        "work order",
        "repair order",
        "statement",
        "report",
        "registration",
        "card",
        "customer",
        "page",
        "sold to",
        "bill to",
        "ship to",
        "insured",
        "date",
        "vehicle",
        "phone",
        "tel",
        "fax",
        "cashier",
        "clerk",
        "advisor",
        "technician",
        "mileage",
        "odometer",
        "license",
        "plate",
        "vin",
        "welcome",
        "thank you",
        "thanks",
        "serving",
        "hours",
        "mon",
        "monday",
        "store no",
        "member",
        "guest",
        "subtotal",
        "tax",
        "qty",
        "description",
        "amount",
        "services performed",
        "todays",
        "terms",
        "signature",
        "www",
        "com",
        "make model",
        "model body",
        "keytag",
        "bay",
        "register",
        "duplicate",
        "sale",
        "claim",
        "policy",
        "due",
        "labor",
        "address",
        "received",
        "driver",
        "under",
        "inside",
        "dear",
        "return",
        "refund",
        "exchange",
        "void",
        "paid",
        "cash",
        "visa",
        "mastercard",
        "debit",
        "credit",
        "recommended",
        "recommend",
        "replace",
        "replaced",
        "install",
        "installed",
        "passed",
        "pass",
        "failed",
        "fail",
        "checked",
        "inspected",
        "declined",
        "approved",
        "performed",
        "needs",
        "soon",
        "service record",
        "repair record",
        "maintenance record",
        "service history",
        "vehicle history",
        "meter",
    ])
});
/// They can be in the name as well: 'Total Car Care', 'Ten Minute Oil Change'.
static OFTEN: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "total",
        "time",
        "year",
        "color",
        "open",
        "order",
        "copy",
        "certified",
        "owned",
        "since",
        "we",
        "you",
        "your",
        "our",
        "never",
        "today",
        "tag",
        "change",
        "check",
        "price",
        "model",
    ])
});
/// The name of somebody else follows.
static WHOSE: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "make",
        "plate",
        "customer",
        "name",
        "sold to",
        "bill to",
        "ship to",
        "owner",
        "guest",
        "insurance",
        "insurer",
        "insured",
        "carrier",
        "lienholder",
        "requested by",
        "written by",
        "advisor",
        "technician",
        "attn",
    ])
});
static PHONE: LazyLock<Re> = LazyLock::new(|| Re::new(r"\(?\d{3}\)?[ .-]{0,2}\d{3} ?[-.] ?\d{4}|1-8\d\d-", ""));
static HOUSE: LazyLock<Re> = LazyLock::new(|| Re::new(r"^\d+ .*[a-z]", "i"));
static STREET: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:rr ?\d+|p\.? ?o\.? box) .*[a-z]|(?<![a-z])(?:st|street|ave|avenue|rd|road|blvd|hwy|highway|dr|drive|ln|lane|way|pkwy|parkway|ct|court|loop|plaza|suite|ste|unit|route|rt)\.? ?[a-z]?\d*(?:,| ?$| [nsew](?![a-z])| (?:unit|suite|ste|#))",
        "i",
    )
});
/// With the codes of the United States, Canada and Britain.
static TOWN: LazyLock<Re> = LazyLock::new(|| {
    Re::new(r"(?<![A-Za-z])[A-Z]{2},? ?\d{5}(?:-\d{4})?(?![A-Z\d])|[A-Z]\d[A-Z] ?\d[A-Z]\d|(?<![A-Z\d])[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}(?![A-Z\d])", "")
});
/// 'Air filter CA11476' is in no town in California, and nobody can call the 'Alternator 104210-3410'.
static PART: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![A-Za-z])[A-Z]{2}\d{5}|(?<!\d)\d{6}-\d{4}(?!\d)", ""));
/// 'Mei at Harbor Lane Auto'
static SOMEBODY: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:\p{Lu}\p{Ll}+ ){1,2}(?:at|from) (?=\p{Lu})", "u"));
static THANKS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\b(?:thank(?:s| you) for (?:choosing|visiting|using|servicing your (?:vehicle|car|truck) (?:at|with)|bringing your (?:vehicle|car|truck) to|trusting|coming to|stopping at|shopping (?:at|with)|your business at)|welcome to|payable to|your friends at|(?:all of us|everyone|the team) (?:at|from)|you paid|(?:paid|payment|pay|sent) to(?: the order of)?|(?:receipt|invoice) from|(?:this is|it['’]?s) (?:\w+ )?(?:at|from|with))\s+(?:the )?",
        "i",
    )
});
static NAME: LazyLock<Re> = LazyLock::new(|| Re::new(r"^[A-Z\d][^\s.!?,;:]*(?: (?:[A-Z\d&][^\s.!?,;:]*|and|of|the)(?=[\s.!?,;:]|$))*", ""));
static OWNER: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^\W*(?:(?:[a-z]{2} )?(?:official|authorized|certified|licensed) )?(?:(?:state|safety|emissions?|smog|vehicle|inspection|repair) ){0,2}(?:station|shop|facility|garage|dealer(?:ship)?|merchant|vendor|seller|company|(?:sold|serviced?|repaired|inspected|performed|work(?: done)?) by)(?: name)?(?:\s*[:#]\s*|$)",
        "i",
    )
});
static NUMBER: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:[A-Z\d-]*\d[A-Z\d-]*\s+)?", ""));
static ASKED: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^\W*(?:business|shop|company|dealer(?:ship)?|garage|facility|repair facility|service provider|vendor|merchant) name\W*$", "i"));
/// 'STORE AZP 14' tells which of its stores it was, '24/TOYOTA/RAV4' and 'MAKE TOYOTA' are a car, '6.7L L6 Diesel' its engine, 'Lic. LCO 7718' and 'Reg. Repair Shop' a permit, and 'April 6' a day.
static NO_NAME: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\b\d\.\d ?L\b|^\W*(?:make?|mk)\W+\w+$|^\W*(?:store|shop|location|branch|unit|site)\W{0,3}(?:[A-Z]{1,4}[ -]?)?\d+\W*$|\w\/\w.*\/\w|^\W*(?:lic|license|epa|reg|permit|ard|bar)\b.*\d|^\W*(?:[a-z]{2,3} )?(?:reg\.?|registered|licensed) (?:(?:motor|vehicle|auto|automotive|repair|body|smog|inspection|service) )*(?:shop|facility|station|dealer|garage)$|^(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.? \d{1,2}$",
        "i",
    )
});
/// 'All the parts your car will ever need'
static SLOGAN: LazyLock<Re> = LazyLock::new(|| Re::new(r"\b(?:you|your|we|our|us|ever|will|need|since|where|always|every)\b", "i"));
/// Some shops have no other name than their website.
static SITE: LazyLock<Re> = LazyLock::new(|| Re::new(r"^([A-Za-z\d-]{3,})\.(?:com|net|org|co|ca|us|example)$", ""));
/// 'PUMP 2  DIESEL'
static PUMP: LazyLock<Re> = LazyLock::new(|| says(&["pump", "pump no", "grade", "product"]));
static PRICE: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?:^|\t)\W*\d[\d,]*[.,]\d\d(?![\d.])", ""));
static PLAIN: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "mobile",
        "paintless",
        "window",
        "tinting",
        "sales",
        "custom",
        "roadside",
        "assistance",
        "emergency",
        "restoration",
        "complete",
        "quality",
        "professional",
        "full",
        "foreign",
        "domestic",
        "certified",
        "general",
        "major",
        "minor",
        "free",
        "state",
        "inspection",
        "new",
        "used",
        "all",
        "makes",
        "models",
        "owned",
        "expert",
        "experts",
        "fast",
        "honest",
        "reliable",
        "affordable",
        "best",
        "local",
        "official",
        "authorized",
        "licensed",
        "pa",
        "ny",
        "nys",
        "va",
        "tx",
        "ma",
        "nh",
        "nc",
        "la",
        "mo",
        "vt",
        "wv",
        "ri",
        "de",
        "ut",
        "hi",
    ])
});
/// 'Auto- Al', 'Valm.rt', 'N ew' and 'lea rlite Glass'
static TORN: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"\w- | -\w|[A-Za-z]{2}\.(?!(?:com|net|org|us)(?![a-z]))[A-Za-z]|(?:^| )[A-Z] (?!(?:and|to|of|or|the|en)(?![a-z]))[a-z]{2}|^[a-z]{2,}(?=.*[A-Z])",
        "",
    )
});

/// Everything that can be one, because no shop is called like that.
pub fn is_address(text: &str) -> bool {
    PHONE.test(text) || TOWN.test(text) || HOUSE.test(text) || text.bytes().any(|c| c.is_ascii_digit()) && STREET.test(text)
}
/// What is nothing else. '2 wiper blades installed' and '2008 Pontiac Torrent, silver' begin with a number too.
pub fn is_surely_address(text: &str) -> bool {
    (PHONE.test(text) || TOWN.test(text)) && !(PART.test(text) && names_part(text))
        || text.bytes().any(|c| c.is_ascii_digit()) && STREET.test(text) && !names_part(text) && moods_of(text).is_empty()
}
pub fn shop_of(all: &[Line], about: &About) -> Option<Said<String>> {
    let page = all.first()?.page;
    let lines: Vec<_> = all.iter().filter(|l| l.page == page).cloned().collect();
    let mut heights: Vec<_> = lines.iter().map(|l| l.height).collect();
    heights.order_by(f64::total_cmp);
    let sheet = Sheet {
        lines: &lines,
        squashed: lines.iter().map(|l| squash(&l.text)).collect(),
        sites: lines.iter().flat_map(|l| sites_in(&l.text)).collect(),
        usual: heights.get(heights.len() / 2).copied().unwrap_or(1.),
    };
    if let Some(site) = SITE.exec(trim(&lines.first()?.text)) {
        return Some(Said::new(name_of(site.or(1)), lines[0].pieces.clone(), legibility(&place(&lines[0], 0, len(site.all()))) > 0.85));
    }
    let mut parts = asked(&lines);
    for (at, line) in lines.iter().enumerate() {
        parts.extend(parts_of(line, at))
    }
    if let Some(shops) = &about.shops {
        for part in &parts {
            if let Some(shop) = shops.iter().find(|shop| like(&part.text, shop)) {
                return Some(Said::new(shop.clone(), pieces_at(part), true));
            }
        }
    }
    let mut named: Vec<_> = parts.iter().map(|p| (p, points_of(p, &sheet))).filter(|(_, v)| *v > 0.).collect();
    named.order_by(|a, b| b.1.total_cmp(&a.1));
    // 'GMC' in large letters is only what a dealer sells. His own name has a word for his trade as well.
    let mut best = *named.first()?;
    if word(best.0) && with_rest(best.0, &parts, &sheet).len() == 1 {
        best = *named.iter().find(|(p, _)| BUSINESS.test(p.shape()) && !plain(p) && !is_place(p))?
    }
    // 'Mobile service' beside or below the name is what the shop does.
    if plain(best.0)
        && !trade(best.0)
        && let Some(&other) = named.iter().find(|(o, v)| !plain(o) && !is_place(o) && *v > best.1 - 2. && o.at <= best.0.at)
    {
        best = other
    }
    let (best, points) = best;
    if points < 2. {
        return None;
    }
    let whole = with_rest(best, &parts, &sheet);
    let text = whole.iter().map(|p| p.text.as_str()).collect::<Vec<_>>().join(" ");
    let name = squash(&text);
    let second = named.iter().find(|(o, _)| {
        !word(o)
            && !is_place(o)
            && (!SLOGAN.test(&o.text) || SLOGAN.test(&best.text))
            && (plain(best) || !plain(o))
            && !name.contains(&squash(&o.text))
            && !squash(&o.text).contains(&name)
    });
    let clear = whole.iter().all(|p| legibility(p) > 0.85) && !re!(r"[A-Za-z]\d+[A-Za-z]").test(&text) && !(best.line.is_photo && looks_misread(&text));
    let complete = whole.len() > 1 || !plain(best) || store(best, &sheet) || again(best, &sheet);
    Some(Said::new(
        name_of(&text),
        whole.iter().flat_map(|p| pieces_at(p)).collect(),
        clear && complete && second.is_none_or(|(_, v)| *v <= points - 1.) && !otherwise(&name, &sheet),
    ))
}
fn sites_in(text: &str) -> Vec<String> {
    re!(r"(?:[a-z\d-]+\.)+[a-z]{2,7}(?![a-z])", "gi")
        .all(text)
        .flat_map(|m| m.all().rsplit_once('.').map_or("", |p| p.0).split('.').map(squash))
        .filter(|s| s.len() > 5)
        .collect()
}
/// On some forms each value stands below its label: 'BUSINESS NAME'.
fn asked(lines: &[Line]) -> Vec<Part> {
    let mut parts = vec![];
    for (at, pair) in lines.windows(2).enumerate() {
        for cell in pair[0].cells.iter().filter(|c| ASKED.test(&c.text)) {
            if let Some(n) =
                pair[1].cells.iter().find(|c| (c.left - cell.left).abs() < 0.02 && re!("[a-z]{3}", "i").test(&c.text) && !re!(r":\s*$").test(&c.text))
            {
                parts.push(Part { place: place(&pair[1], n.from, n.to), text: n.text.clone(), told: true, at: at + 1 })
            }
        }
    }
    parts
}
/// Some print their name and their address into one line: 'Ruiz Llantas • 1140 E Canal St'
fn parts_of(line: &Line, at: usize) -> Vec<Part> {
    let mut parts = vec![];
    let mut part_at = |from: usize, to: usize, told: bool| {
        let words = slice(&line.text, from as isize, Some(to as isize));
        // Which of its stores it was says less than the address: 'Parts Barn #4471'.
        let bare = re!(r##"^["“”'‘]|["”'’]$"##, "g").replace(trim(words), "");
        let bare = SOMEBODY.replace(&bare, "");
        let bare = re!(r"^(?:with|at|from) (?=[A-Z])").replace(&bare, "");
        let bare = re!(r" ?# ?\d{3,}$").replace(&bare, "");
        let text = MORE.replace(&bare, "");
        if text.bytes().filter(u8::is_ascii_alphabetic).count() > 2 {
            let begin = from + len(&words[..words.find(text.as_ref()).unwrap_or_default()]);
            parts.push(Part { place: place(line, begin, begin + len(&text)), text: text.into_owned(), told, at })
        }
    };
    if let Some(thanks) = THANKS.exec(&line.text) {
        let start = len(&line.text[..thanks.end()]);
        part_at(start, start + NAME.exec(&line.text[thanks.end()..]).map_or(0, |m| len(m.all())), true)
    }
    for (j, cell) in line.cells.iter().enumerate() {
        let Some(own) = OWNER.exec(&cell.text) else { continue };
        // The name stands behind the label or in the next column.
        let from = if own.end() < cell.text.len() {
            cell.from + len(own.all())
        } else if let Some(c) = line.cells.get(j + 1) {
            c.from
        } else {
            continue;
        };
        let Some(c) = line.cells.iter().find(|c| from >= c.from && from <= c.to) else { continue };
        let first = from + NUMBER.exec(slice(&line.text, from as isize, Some(c.to as isize))).map_or(0, |m| len(m.all()));
        if BUSINESS.test(slice(&line.shape, first as isize, Some(c.to as isize))) {
            part_at(first, c.to, true)
        }
    }
    for m in re!(r"(?:[^\t •·|<>,]|,(?!\s*[\d(])| (?![.~*-] )(?<! [.~*-] ))+", "g").all(&line.text) {
        // Photos often lose the dot between them: 'Ruiz Llantas 1140 E Canal St'.
        let index = len(&line.text[..m.start()]);
        let words = m.all();
        let name = if is_address(words) { re!(r"^[A-Za-z].*? (?=\d+ (?:[NSEW]\.? )?[A-Z])").exec(words).map(|m| len(m.all())) } else { None };
        part_at(
            index,
            index + name.filter(|n| BUSINESS.test(slice(&line.shape, index as isize, Some((index + n) as isize)))).unwrap_or_else(|| len(words)),
            false,
        )
    }
    parts
}
fn height_at(p: &Part) -> f64 {
    pieces_at(p).iter().map(|p| p.height).fold(f64::NEG_INFINITY, f64::max)
}
fn points_of(p: &Part, s: &Sheet) -> f64 {
    let line = &p.line;
    let text = &p.text;
    let shape = p.shape();
    if len(text) > 45
        || is_address(text)
        || NO_NAME.test(text)
        || re!(r"[@$:_]|\.\w{3}|\d{2}[/-]\d{2}").test(text)
        || re!("[.!?]$").test(&re!(r"\b(?:inc|co|ltd|corp|st)\.$", "i").replace(text, ""))
    {
        return 0.;
    }
    // '(HOFFMAN) replaced wipers' is what one of its people wrote, and so is 'rear brakes were at 5 mm'. '- Brake lights' is on a list.
    if PUMP.test(&line.shape) || re!(r"^(?:\(|- )|\b(?:was|were|has|had|been|did)\b", "i").test(text) || !p.told && somebody(p, s) {
        return 0.;
    }
    let business = BUSINESS.test(shape) || CHAIN.test(shape) || OFFICE.test(shape) || STATION.test(text);
    // Next to a price stands what was sold. Only some dealers have the total of the bill beside their name.
    let priced = PRICE.test(slice(&line.digits, 0, Some(p.from as isize))) || PRICE.test(slice(&line.digits, p.to as isize, None));
    if priced && !(business && p.at < 4 && has_address(p, s)) {
        return 0.;
    }
    // 'A' to 'H' number the lines of an order: 'A COMPLETE SERVICE, CHANGE OIL'.
    if re!("^[A-H] ").test(text) && plain_shape(slice(shape, 2, None)) {
        return 0.;
    }
    let large = ((height_at(p) / s.usual - 1.).max(0.) * 2.5).min(3.);
    let top = if p.at < 6 { 1.5 - 0.15 * p.at as f64 - (line.middle - s.lines[0].middle).min(0.5) } else { 0. };
    let followed = has_address(p, s);
    if FORM.test(shape) && !OFFICE.test(shape) || OFTEN.test(shape) && !(business && followed && (large > 1. || p.at < 3)) {
        return 0.;
    }
    // 'Brake fluid' can be there twice as well. 'Twin Rivers Transmission' is a name.
    if moods_of(text).contains(&Mood::Done) && names_part(text) {
        return 0.;
    }
    let work = !((p.at < 6 || followed) && has_own_word(shape)) && (names_part(text) || !jobs_in(text).is_empty());
    let site = s.sites.contains(&squash(text));
    let again = if site {
        2.
    } else if !work && again(p, s) {
        1.5
    } else {
        0.
    };
    if !business && large < 0.6 && !p.told && !site && !(again != 0. && p.at == 0) && !letterhead(p, s) {
        return 0.;
    }
    large + top + f64::from(followed) + again + f64::from(business) * 1.5 + f64::from(p.told) * 2.
        - f64::from(work || is_place(p)) * 1.5
        - f64::from(re!(r"\d{4}").test(text))
        - f64::from(SLOGAN.test(text)) * 0.5
}
/// Whether it is the first name on the paper, and its phone number follows. The name of a customer rarely has one.
fn letterhead(p: &Part, s: &Sheet) -> bool {
    p.at < 4
        && s.lines[..=p.at].iter().all(|l| {
            l.cells
                .iter()
                .filter(|c| *l != p.line || c.to < p.from)
                .all(|c| is_address(&c.text) || FORM.test(slice(&l.shape, c.from as isize, Some(c.to as isize))) || !re!("[a-z]{3}", "i").test(&c.text))
        })
        && s.lines.iter().skip(p.at).take(6).any(|l| PHONE.test(&l.text))
}
/// Whether a word of it is none that shops use for their work or their trade.
fn has_own_word(shape: &str) -> bool {
    re!("[a-z]{3,}", "g").all(shape).any(|w| !is_trade_word(w.all()) && !BUSINESS.test(w.all()))
}
/// Whether it stands behind or below 'Customer' or 'Insurance'.
fn somebody(p: &Part, s: &Sheet) -> bool {
    let beside = slice(&p.line.shape, p.line.cells.iter().rev().find(|c| c.to < p.from).map_or(p.from, |c| c.from) as isize, Some(p.from as isize));
    // 'CUSTOMER #:' asks for a number and not for a name.
    let asks = |l: &str| WHOSE.test(l) && !re!(r"#\W*$|(?<![a-z])(?:no|number|nr|ld)\W*$").test(l);
    asks(beside) && !re!(r"\d").test(beside) || above(s.lines, p).is_some_and(|l| asks(&l.shape))
}
/// Whether the address stands beside it or below.
fn has_address(p: &Part, s: &Sheet) -> bool {
    let left = p.line.cells.iter().find(|c| c.from <= p.from && p.from <= c.to).map_or(0., |c| c.left);
    is_address(slice(&p.line.text, p.to as isize, None))
        || s.lines.iter().skip(p.at + 1).take(4).any(|l| l.cells.iter().any(|c| is_address(&c.text) && (c.left + c.right - left * 2.).abs() < 0.9))
}
/// 'PARTS BARN #4471', or 'STORE 4471' below it.
fn store(p: &Part, s: &Sheet) -> bool {
    re!(r"^ ?#? ?\d").test(slice(&p.line.text, p.to as isize, None))
        || re!(r"\d$").test(slice(&p.line.text, 0, Some(p.to as isize)))
        || s.lines.get(p.at + 1).is_some_and(|l| re!(r"^\W*(?:store|shop|st) ?(?:#|no\.?)? ?\d", "i").test(&l.text))
}
/// 'Honda' or 'Service' alone isn't what a shop is called.
fn word(p: &Part) -> bool {
    trade(p) && !re!(r"\s").test(&p.text)
}
/// 'Shop 31' stands in front of the address of a chain.
fn is_place(p: &Part) -> bool {
    trade(p) && re!(r"\d").test(&p.text)
}
/// Whether nothing in it says which shop of its kind it is: 'Auto Supply', 'Honda'.
fn trade(p: &Part) -> bool {
    re!("[a-z]+", "g").all(p.shape()).all(|m| matches!(m.all(), "and" | "of" | "the") || BUSINESS.test(m.all()))
}
/// What a shop does stands below its name on many papers: 'Complete auto repair'.
fn plain(p: &Part) -> bool {
    plain_shape(p.shape())
}
fn plain_shape(shape: &str) -> bool {
    re!("[a-z]+", "g").all(shape).all(|m| matches!(m.all(), "and" | "of" | "the" | "for") || BUSINESS.test(m.all()) || PLAIN.test(m.all()))
}
/// 'Speedwell Oil Cange', 'Midway Muffler & B Rake' and 'Northgate Clin-Ic' lost a letter or got a gap. Of 100 surnames and towns, one looks like this.
fn looks_misread(text: &str) -> bool {
    if TORN.test(text) {
        return true;
    }
    let lower = text.to_lowercase();
    let words = re!("[a-z]+", "g").matches(&lower);
    let known = |w: &str| SPELLING.exact(&alike(w)).is_some() || is_known(&alike(w));
    words.iter().enumerate().any(|(at, &w)| {
        if known(w) {
            return false;
        }
        let joined = [format!("{}{w}", words.get(at.wrapping_sub(1)).unwrap_or(&"")), format!("{w}{}", words.get(at + 1).unwrap_or(&""))];
        SPELLING.is_cut(&alike(w))
            || SPELLING.almost(&alike(w)).is_some()
            || joined.iter().any(|b| b != w && b.len() > 3 && (known(b) || SPELLING.is_cut(&alike(b))))
    })
}
fn squash(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| match c {
            '0' => 'o',
            '1' | 'i' => 'l',
            '5' => 's',
            _ => c,
        })
        .collect()
}
/// Whether it is there once more, be it in the address of a website.
fn again(p: &Part, s: &Sheet) -> bool {
    let name = squash(&p.text);
    name.len() > 5 && s.squashed.iter().enumerate().any(|(j, o)| s.lines[j] != p.line && o.contains(&name))
}
/// Whether it is written with other letters somewhere else, so that one of them was misread.
fn otherwise(name: &str, s: &Sheet) -> bool {
    let size = name.len();
    if size < 6 {
        return false;
    }
    let near = |o: &str| !o.is_empty() && distance(name, o) <= size / 5;
    !s.squashed.iter().any(|o| o != name && o.contains(name))
        && s.squashed.iter().any(|o| {
            let begin = o.find(&name[..3]);
            let end = o.rfind(&name[size - 4..]);
            o != name
                && (size - 1..=size + 1)
                    .any(|n| begin.is_some_and(|a| near(&o[a..(a + n).min(o.len())])) || end.is_some_and(|b| near(&o[(b + 4).saturating_sub(n)..b + 4])))
        })
}
/// Many have their name in two lines: 'Ocotillo Flats', 'HONDA'.
fn with_rest<'a>(best: &'a Part, parts: &'a [Part], s: &Sheet) -> Vec<&'a Part> {
    let height = height_at(best);
    // 'Receipt from Wrench at Home': on top of the paper, the name stands alone.
    if best.told
        && let Some(whole) = parts.iter().find(|p| {
            !p.told && p.at < 4 && len(&p.text) < 40 && p.text.to_lowercase().starts_with(&format!("{} ", best.text.to_lowercase())) && !is_address(&p.text)
        })
    {
        return vec![whole];
    }
    let half = trade(best) && !re!(r"\d").test(&best.text);
    if best.told || !half && height < s.usual * 1.3 {
        return vec![best];
    }
    let (left, right) = edges(best);
    let others: Vec<_> = parts
        .iter()
        .filter(|p| {
            if p.line == best.line
                || p.told
                || is_address(&p.text)
                || NO_NAME.test(&p.text)
                || re!(r", ?[A-Z]{2}$").test(&p.text)
                || FORM.test(p.shape())
                || len(&p.text) + len(&best.text) >= 40
                || PRICE.test(&p.line.digits)
            {
                return false;
            }
            let (from, to) = edges(p);
            let h = height_at(p);
            let (low, high) = (h.min(height), h.max(height));
            to.min(right) > from.max(left)
                && (p.line.middle - best.line.middle).abs() < 2.6 * height
                && if low > s.usual * 1.3 { low > 0.6 * high } else { half && low > 0.8 * high && !re!(r"\d{3}|[A-Za-z]\d\d").test(&p.text) }
        })
        .collect();
    // What kind of a shop it is comes last: 'Soapy Sombrero', 'CAR WASH'.
    let other = others.iter().find(|p| half && p.line.at < best.line.at).or_else(|| others.first());
    match other {
        None => vec![best],
        Some(&o) if o.line.at < best.line.at => vec![o, best],
        Some(&o) => vec![best, o],
    }
}
fn edges(p: &Part) -> (f64, f64) {
    pieces_at(p).iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), p| (a.min(p.x), b.max(p.x + p.width)))
}
/// Whether both are the same name, although a fifth of the letters may be misread.
fn like(text: &str, shop: &str) -> bool {
    let (a, b) = (squash(text), squash(shop));
    if b.len() < 5 || a.len().abs_diff(b.len()) > b.len() / 5 {
        return a == b && b.len() > 2;
    }
    distance(&a, &b) <= b.len() / 5
}
/// How many letters have to be changed, added or taken away to get from one word to the other.
fn distance(a: &str, b: &str) -> usize {
    let mut row: Vec<_> = (0..=b.len()).collect();
    for (i, x) in a.bytes().enumerate() {
        let mut prev = row[0];
        row[0] = i + 1;
        for (j, y) in b.bytes().enumerate() {
            let next = (row[j] + 1).min(row[j + 1] + 1).min(prev + usize::from(x != y));
            prev = row[j + 1];
            row[j + 1] = next
        }
    }
    row[b.len()]
}
bridge! {
"isAddress"=>|g|say(is_address(&g.get::<String>(0)?)),
"isSurelyAddress"=>|g|say(is_surely_address(&g.get::<String>(0)?)),
"shopOf"=>|g|or_undefined(shop_of(&g.get::<Vec<Line>>(0)?,&g.get(1)?)),
}

#[test]
fn distinguishes_a_street_address_from_a_name() {
    assert!(is_address("123 Cedar Road"));
    assert!(!is_address("Cedar Auto"));
}
