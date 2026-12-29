//! What the texts of a printed history are, by themselves: a mileage, an amount, the name of a shop.
use super::{
    table_cars::SELLER,
    table_work::{is_work, work_in},
};
use crate::{js::text::len, name::read_name};
pub fn is_money(text: &str) -> bool {
    re!(r"^\W*\d[\d,. ]*[.,] ?\d\d\W*$").test(text) || (re!(r"\p{Sc}", "u").test(text) && re!(r"^\W*\d[\d,. ]*\W*$").test(text))
}
/// '84,207 mi' in 'Odometer 84,207 mi'. `undefined` if a text says something else.
pub fn stand_in(text: &str) -> Option<String> {
    STAND.exec(text)?.get(1).map(str::to_owned)
}
static STAND: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^\W*(?:odo(?:meter)?|mileage|miles|at)?\W*((?:\d{1,3}(?:[,.]\d{3})|\d{1,6}|\d{1,3}(?:\.\d)?k) ?(?:mi|miles|kms?)|\d{1,3},\d{3}|\d{5,6})\W*$",
        "i",
    )
});
/// Who did the work, without a name.
pub fn is_owner(text: &str) -> bool {
    re!(r"^\W*(?:me|self|myself|diy|owner|home|dealer|mechanic|shop)\W*$", "i").test(text)
}
static SHOP: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:auto(?:motive)?|garage|motors|motor (?:co|company|cars?|works|sports?)|tires?|lube|shop|dealer(?:ship)?|repairs?|brakes?|mechanics?|collision|glass|transmissions?|honda|toyota|ford|chevrolet|chevy|gmc|buick|nissan|subaru|hyundai|kia|mazda|jeep|dodge|ram|bmw|volkswagen|vw|lexus|acura|service (?:center|station)|car care|firestone|goodyear|midas|pep boys|meineke|valvoline|walmart|costco|les schwab|jiffy)\b",
        "i",
    )
});
static WORK: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:chang|replac|rotat|repair(?:ed|ing)|install|inspect|flush|check|balanc|align|servic(?:ed|ing)|fix|pads?|rotors?|filters?|fluid|new|mount|test|tire rotation|brake service|oil)\w*\b|\b(?:recall|campaign|lamps?|lights?|switch|sensors?|modules?|hoses?|calipers?|shoes?|drums?)\b",
        "i",
    )
});
/// 'Toyota Prius', but not 'Toyota of Springfield'
fn is_car(text: &str) -> bool {
    let name = read_name(text);
    name.year.is_some() || (name.make.is_some() && !SELLER.test(&name.model))
}
/// 'Springfield Auto', but not 'Tires rotated'
pub fn is_shop_name(text: &str) -> bool {
    len(text) < 50
        && SHOP.test(text)
        && !is_car(text)
        && !re!("[;:]").test(text)
        && text.contains(' ')
        && !WORK.test(text)
        && text.split(' ').all(|w| re!(r"^[A-Z\d&#'(]|^(?:and|of|the|at|on|in)$").test(w))
}
/// Whose word it is if no shop has told of a visit.
pub fn is_reporter(text: &str) -> bool {
    re!(r"^\W*(?:self|owner|customer|user|driver|member)[- ]?(?:reported|entered|recorded|logged|added)\W*$", "i").test(text)
}
/// 'Springfield Auto' in 'Springfield Auto, Springfield, IL'
pub fn without_town(shop: &str) -> String {
    re!(r"(?<=\w), [A-Z][A-Za-z .'’-]*[A-Za-z],? [A-Z]{2}(?: \d{5}(?:-\d{4})?)?$").replace(shop, "").into_owned()
}
/// What can be the name of a shop if others have theirs at the same place: 'Speedy Drop', 'Costco'
pub fn is_name(text: &str) -> bool {
    len(text) < 50
        && !is_reporter(text)
        && re!(r"^[A-Z][\w'’&.-]*(?: (?:[A-Z\d&#][\w'’&.-]*|and|of|the|at|on|in))*$").test(text)
        && !is_car(text)
        && !is_work(text)
        && work_in(text).jobs.is_empty()
}
static PHONE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\(?\d{3}\)?[ .-]{0,2}\d{3} ?[-.] ?\d{4}", ""));
static TOWN: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^[A-Za-z][A-Za-z .'’-]+[,.] ?[A-Z]{2}(?: \d{5}(?:-\d{4})?)?$|\b[A-Z]{2},? ?\d{5}(?:-\d{4})?$", ""));
static SITE: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:https?:\/\/|www\.)?[\w-]+(?:\.[\w-]+)*\.[a-z]{2,8}(?:\/\S*)?$", ""));
static STREET: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^\d+ .*\b(?:st|street|ave|avenue|rd|road|blvd|hwy|highway|dr|drive|ln|lane|way|pkwy|parkway|ct|court|plaza|suite|ste)\b", "i")
});
pub fn is_address(text: &str) -> bool {
    [&PHONE, &TOWN, &SITE, &STREET].iter().any(|r| r.test(text))
}
/// 'Springfield' without its state, if a phone number stands below it.
pub fn is_town(text: &str, below: &str) -> bool {
    PHONE.test(below) && re!("^[A-Z][a-z]+(?: [A-Z][a-z]+){0,2}$").test(text) && !SHOP.test(text)
}
const STATES: &[&str] = &[
    "alabama",
    "alaska",
    "arizona",
    "arkansas",
    "california",
    "colorado",
    "connecticut",
    "delaware",
    "district of columbia",
    "florida",
    "georgia",
    "hawaii",
    "idaho",
    "illinois",
    "indiana",
    "iowa",
    "kansas",
    "kentucky",
    "louisiana",
    "maine",
    "maryland",
    "massachusetts",
    "michigan",
    "minnesota",
    "mississippi",
    "missouri",
    "montana",
    "nebraska",
    "nevada",
    "new hampshire",
    "new jersey",
    "new mexico",
    "new york",
    "north carolina",
    "north dakota",
    "ohio",
    "oklahoma",
    "oregon",
    "pennsylvania",
    "puerto rico",
    "rhode island",
    "south carolina",
    "south dakota",
    "tennessee",
    "texas",
    "utah",
    "vermont",
    "virginia",
    "washington",
    "west virginia",
    "wisconsin",
    "wyoming",
    "alberta",
    "british columbia",
    "manitoba",
    "new brunswick",
    "newfoundland",
    "nova scotia",
    "ontario",
    "prince edward island",
    "quebec",
    "saskatchewan",
];
pub fn is_state(text: &str) -> bool {
    STATES.contains(&text.to_lowercase().as_str())
}
/// What stands below the name of a shop: '4.0 / 5.0', '50 Verified Reviews', '200 Customer' above 'Favorites'
pub static BELOW_NAME: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^\W*(?:\d(?:[.,]\d)? ?\/ ?5(?:[.,]0)?|(?:\d[\d,.]* ?)?(?:verified|customers?|reviews?|favorites?)\b.*|title\b.*|\d[\d,.]*)?\W*$", "i")
});
bridge! {
    "isMoney" => |given| say(is_money(&given.get::<String>(0)?)),
    "standIn" => |given| or_undefined(stand_in(&given.get::<String>(0)?)),
    "isOwner" => |given| say(is_owner(&given.get::<String>(0)?)),
    "isShopName" => |given| say(is_shop_name(&given.get::<String>(0)?)),
    "isReporter" => |given| say(is_reporter(&given.get::<String>(0)?)),
    "withoutTown" => |given| say(without_town(&given.get::<String>(0)?)),
    "isName" => |given| say(is_name(&given.get::<String>(0)?)),
    "isAddress" => |given| say(is_address(&given.get::<String>(0)?)),
    "isTown" => |given| say(is_town(&given.get::<String>(0)?, &given.get::<String>(1)?)),
    "isState" => |given| say(is_state(&given.get::<String>(0)?)),

    "BELOW_NAME" => |given| say(serde_json::json!({"$regex":[r"^\W*(?:\d(?:[.,]\d)? ?\/ ?5(?:[.,]0)?|(?:\d[\d,.]* ?)?(?:verified|customers?|reviews?|favorites?)\b.*|title\b.*|\d[\d,.]*)?\W*$","i"]})),
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn distinguishes_names_from_cars_and_jobs() {
        assert_eq!(["Speedy Drop", "Costco", "Toyota Prius", "Tires rotated", "Owner reported"].map(is_name), [true, true, false, false, false]);
    }
}
