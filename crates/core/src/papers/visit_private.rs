//! What a paper says about its customer, the car and itself. On a crooked photo a price can slip into such a line,
//! but nothing in it was bought or done, and a name or a plate has no place in a log.

use super::{
    job_words::{mentions_in, names_part},
    paper::{CarOnPaper, Said},
    visit_car::is_only_car,
    visit_items::{Item, pieces_of},
    visit_lines::{Line, says_source, shape_of},
    visit_moods::{Mood, moods_of},
    visit_shop::is_surely_address,
    visit_told::mentions_deed,
    visit_vin::has_vin,
};
use crate::js::{Re, text::slice};
use serde::Deserialize;
use std::{borrow::Cow, sync::LazyLock};

static PHONE: LazyLock<Re> = LazyLock::new(|| Re::new(r##"(?<!\d)[2-9]\d\d[-. )]{1,3}[2-9]\d\d[-. ]{1,3}\d{4}(?!\d)|\+\d[-. \d]{9,}"##, ""));
static MAIL: LazyLock<Re> = LazyLock::new(|| Re::new(r##"[\w.+-] ?@ ?[a-z][\w-]*\.[a-z]{2}"##, "i"));
static CARD: LazyLock<Re> = LazyLock::new(|| Re::new(r##"[*x•#]{3,} ?-?\d{4}(?!\d)"##, "i"));
static PLATE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:lic(?:en[sc]e)?|plate|tag)\b\W{0,3}(?:(?:plate|no|nr|number)\b\W{0,3})?(?!(?:plate|lamp|light|bulb|frame|bracket|holder|cover|screw|bolt|assy|kit)s?\b)(?=[A-Z\d -]*\d)[A-Z\d]{1,4}[ -]?[A-Z\d]{2,5}\b"##,
        "i",
    )
});

/// Whether nobody but the customer needs to read it.
pub fn is_private(text: &str) -> bool {
    PHONE.test(text) || MAIL.test(text) || CARD.test(text) || has_vin(text) || (PLATE.test(text) && !names_part(text))
}

fn opens(phrases: &[&str]) -> String {
    format!("^[^a-z]*{}", says_source(phrases, false, false))
}
/// Somebody or a place follows.
static PEOPLE: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        opens(&[
            "customer",
            "cust",
            "client",
            "name",
            "guest",
            "owner",
            "registered owner",
            "member",
            "insured",
            "named insured",
            "bill to",
            "billed to",
            "sold to",
            "ship to",
            "shipped to",
            "deliver to",
            "attn",
            "driver",
            "address",
            "service address",
            "dear",
            "cashier",
            "clerk",
            "associate",
            "greeter",
            "served by",
            "advisor",
            "service advisor",
            "adviser",
            "service adviser",
            "writer",
            "service writer",
            "written by",
            "salesman",
            "salesperson",
            "sales rep",
            "technician",
            "inspector",
            "adjuster",
            "agent",
            "installed by",
            "tested by",
            "inspected by",
            "performed by",
            "authorized by",
            "signature",
            "customer signature",
            "authorized signature",
            "signed",
        ]),
        "",
    )
});
static FIELD: LazyLock<String> = LazyLock::new(|| {
    opens(&[
        "phone",
        "ph",
        "tel",
        "fax",
        "home",
        "cell",
        "mobile",
        "bus",
        "cont",
        "plate",
        "license",
        "lic",
        "tag",
        "vin",
        "serial",
        "unit",
        "stock",
        "policy",
        "claim",
        "account",
        "acct",
        "card",
        "auth",
        "approval",
        "terminal",
        "ref",
        "reference",
        "transaction",
        "trans",
        "trn",
        "reg",
        "register",
        "invoice",
        "inv",
        "receipt",
        "ticket",
        "repair order",
        "work order",
        "service order",
        "order",
        "ro",
        "r o",
        "wo",
        "w o",
        "po",
        "p o",
        "estimate",
        "quote",
        "page",
        "store",
        "shop",
        "station",
        "bay",
        "date",
        "date in",
        "date out",
        "time",
        "mileage",
        "mileage in",
        "mileage out",
        "miles",
        "miles in",
        "miles out",
        "odometer",
        "odo",
        "odo in",
        "odo out",
        "speedometer",
        "vehicle",
        "veh",
        "year",
        "yr",
        "make",
        "model",
        "mod",
        "color",
        "tech",
        "slsm",
        "duplicate",
        "mileage in out",
        "miles in out",
        "odometer in out",
        "odo in out",
        "payment",
        "payment type",
        "payment method",
        "paid by",
        "paid with",
        "status",
        "date of service",
        "service date",
        "in service date",
        "inspection date",
        "inspection type",
        "test type",
        "test code",
        "labor op",
    ])
});
/// 'INVOICE' in a column of its own, and 'Plate CGR2217'
static ALONE: LazyLock<Re> = LazyLock::new(|| Re::new(format!("{}[^a-z]*$", *FIELD), ""));
static NUMBERED: LazyLock<Re> = LazyLock::new(|| Re::new(format!(r"{}[^a-z]{{0,4}}(?=[a-z-]{{0,5}}\d)", *FIELD), ""));
static KNOWN: LazyLock<Re> = LazyLock::new(|| Re::new(&*FIELD, ""));
/// 'Promised date: 5/18', 'Sold by: …'
static LABEL: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^\W*[A-Za-z][^:#\t\d]{0,28}[:#]"##, ""));
/// A label with its number.
static VALUE: LazyLock<Re> = LazyLock::new(|| Re::new(r##"^[^:#]{1,30}[:#]\W*(?:\S*\d\S*)?|^\W*(?:[A-Za-z]+\W+){1,3}?(?=\S*\d)\S+"##, ""));
static GREETING: LazyLock<Re> =
    LazyLock::new(|| Re::new(r##"^\W*(?:hi|hello|hey|dear|good (?:morning|afternoon|evening))\b(?:[^.]{0,30}[,!]|.{0,9}\bthis is\b)"##, "i"));
/// 'Robin Vance, Service Manager', 'Installed in lot by Robin', 'STORE TXK 14'
static STAFF: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"^[^\d\t:]{2,40}\b(?:service|shop|store|parts|general|office) (?:manager|mgr|director|advis[eo]r|writer|consultant)\W*$|^[^\d\t:]{4,40} by (?!(?:hand|request|law|mail|phone|appointment)\b)[a-z]+\W*$|^\W*(?:STORE|SHOP) [A-Z]{2,4} \d{1,5}\W*$"##,
        "i",
    )
});
/// Small print, and what a shop tells everybody. If something was done in the same breath, it says more than that.
static LEGAL: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:hereby|herein|lien|liens|unless|not to exceed|warranties)\b"##, "i"));
static TALK: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:please|thank you|thanks|you (?:can|may|will|have|brought)|we (?:call|guarantee|come|also|will|accept|appreciate)|your [a-z]+ (?:is|are|was|were|took|needs?|has|looks?|will|may)|is (?:a )?free)\b"##,
        "i",
    )
});

fn is_work(text: &str) -> bool {
    !mentions_in(text).is_empty() || mentions_deed(text)
}
fn says_more(text: &str) -> bool {
    names_part(text) || is_work(text)
}

/// 'Service advisor: 212 …' and 'Tag# 118' are one, but not 'Invoice 2207 Detailing', 'Battery: Interstate' and 'Driver mirror'. If somebody has paid for a 'Driver seat cover', it is none either.
fn is_field(cell: &str, paid: bool) -> bool {
    let shape = shape_of(cell);
    if ALONE.test(&shape) || GREETING.test(cell) || (!paid && STAFF.test(cell) && !names_part(cell)) {
        return true;
    }
    let label = LABEL.exec(cell);
    if let Some(somebody) = PEOPLE.exec(&shape) {
        // 'Greeter: ROBIN  Tires: SAM'
        if let Some(ref label) = label {
            return !says_more(cell[label.end()..].split(':').next().unwrap_or_default());
        }
        if !paid {
            return !says_more(&shape[somebody.end()..]);
        }
    }
    (NUMBERED.test(&shape) || label.is_some_and(|l| KNOWN.test(&shape) || !says_more(l.all()))) && !says_more(&VALUE.replace(cell, ""))
}

/// The same words without a name in them.
fn without<'a>(text: &'a str, words: &[&str]) -> Cow<'a, str> {
    if words.is_empty() {
        return Cow::Borrowed(text);
    }
    let parts: Vec<_> = re!(r#"[a-z\d]+"#, "gi").all(text).collect();
    for found in parts.windows(words.len()) {
        if found.iter().zip(words).all(|(m, w)| m.all().eq_ignore_ascii_case(w)) {
            return Cow::Owned(format!("{} {}", &text[..found[0].start()], &text[found[found.len() - 1].end()..]));
        }
    }
    Cow::Borrowed(text)
}

/// Whether the name of a part or of some work is none. A long sentence can begin with the car: '2008 Pontiac Torrent 3.4L. New alternator …'
pub fn is_no_name(name: &str, car: Option<&CarOnPaper>) -> bool {
    is_private(name) || is_field(name, true) || is_only_car(name, car)
}

/// The lines with a price that are about none of the things on the paper. `days` are the lines with a day.
pub fn aside_in(items: &[Item], days: &[Line], car: Option<&CarOnPaper>, shop: Option<&Said<String>>) -> Vec<Item> {
    let words = shop.map(|s| re!(r#"[a-z\d]+"#, "gi").matches(&s.value)).unwrap_or_default();
    let aside = |cell: &str, paid: bool| {
        let own = without(cell, &words);
        let told = !paid && (LEGAL.test(&own) || (TALK.test(&own) && !moods_of(&own).contains(&Mood::Done)));
        (own != cell && !re!(r#"[a-z]{2}"#, "i").test(&own))
            || told
            || is_field(&own, paid)
            || is_private(&own)
            || is_surely_address(&own)
            || is_only_car(&own, car)
    };
    items
        .iter()
        .filter(|item| {
            if item.price.is_none() {
                return false;
            }
            let paid = item.is_charged == Some(true) && !item.line.is_photo;
            let cells = item.text.split('\t').filter(|cell| re!(r#"[a-z]{2}"#, "i").test(cell));
            let mut fewer = false;
            let rest = cells
                .filter(|cell| {
                    let skip = aside(cell, paid);
                    fewer |= skip;
                    !skip
                })
                .collect::<Vec<_>>()
                .join(" ");
            if is_work(&rest) {
                return false;
            }
            if aside(slice(&item.text, item.main.from as isize, Some(item.main.to as isize)), paid) {
                return true;
            }
            !names_part(&rest)
                && (fewer
                    || car.is_some_and(|c| pieces_of(item, None, None).iter().any(|p| c.from.contains(p)))
                    || (item.is_charged != Some(true) && days.contains(&item.line)))
        })
        .cloned()
        .collect()
}

#[derive(Deserialize)]
struct Details {
    car: Option<CarOnPaper>,
    shop: Option<Said<String>>,
}

bridge! {
    "isPrivate" => |given| say(is_private(&given.get::<String>(0)?)),
    "isNoName" => |given| say(is_no_name(&given.get::<String>(0)?, given.get::<Option<CarOnPaper>>(1)?.as_ref())),
    "asideIn" => |given| {
        let details: Details = given.get(2)?;
        say_set(aside_in(&given.get::<Vec<Item>>(0)?, &given.all(1)?, details.car.as_ref(), details.shop.as_ref()))
    },
}
