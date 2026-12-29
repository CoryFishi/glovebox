use super::{
    paper::{About, Said},
    visit_lines::{CLEAR, Line, Place, above, before, clearness, pieces_at, says, says_only},
};
use crate::{
    format::{Units, to_liters},
    js::{
        Re,
        num::{number, round},
        text::{len, slice},
    },
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::sync::LazyLock;

/// A fill-up: how much went into the tank, and what the pump's own numbers come to. Those tell it as well if nobody can read what kind of gas it was.
#[skip_serializing_none]
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Fuel {
    pub liters: Said<f64>,
    pub cost: Option<f64>,
}

/// Also '$.3.419', as some pumps print it.
static NUMBER: LazyLock<Re> = LazyLock::new(|| Re::new(r#"(?:(?<![\d.,])|(?<=\$ ?\.))\d{1,3}[.,]\d{2,3}(?!\d|[.,]\d)"#, "g"));
/// '3.299'
static EXACT: LazyLock<Re> = LazyLock::new(|| Re::new(r#"\d\.\d{3}(?!\d)"#, ""));
static GALLONS: LazyLock<Re> = LazyLock::new(|| says(&["gallons", "gallon", "gals", "gal", "volume", "qty gal"]));
/// Milk comes in gallons too, but no price list calls a column 'Gallons' and then writes 3.89 below it for something else.
static ONLY_GALLONS: LazyLock<Re> = LazyLock::new(|| says_only(&["gallons", "gallon", "gals", "gal", "volume", "qty gal", "total gallons", "gallons pumped"]));
static LITERS: LazyLock<Re> = LazyLock::new(|| says(&["liters", "litres", "liter", "litre", "ltr", "ltrs"]));
static PRICE: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "price gal",
        "price per gal",
        "price per gallon",
        "price gallon",
        "ppg",
        "ppu",
        "unit price",
        "price unit",
        "price",
        "price l",
        "price liter",
        "price litre",
        "per gallon",
        "gal",
        "price g",
    ])
});
static PUMP: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "pump",
        "unleaded",
        "regular",
        "regular unl",
        "unl",
        "premium",
        "midgrade",
        "mid grade",
        "plus",
        "super",
        "diesel",
        "fuel",
        "e85",
        "octane",
        "gasoline",
        "fuel total",
        "fuel sale",
    ])
});

pub fn fuel_on(lines: &[Line], about: &About) -> Option<Fuel> {
    let pump = lines.iter().any(|line| PUMP.test(&line.shape));
    if !pump && !lines.iter().any(|line| line.digits.contains('.') && EXACT.test(&line.digits)) {
        return None;
    }
    let mut numbers = vec![];
    for line in lines {
        if !line.digits.contains(['.', ',']) {
            continue;
        }
        for found in NUMBER.all(&line.digits) {
            let from = len(&line.digits[..found.start()]);
            let place = super::visit_lines::place(line, from, from + found.all().len());
            let text = found.all().replacen(',', ".", 1);
            numbers.push(Numbered { value: number(&text), text, is: kind_of(lines, &place), place });
        }
    }
    let is_money = |p: &Place| re!(r#"\$ ?\.?$"#).test(slice(&p.line.digits, 0, Some(p.from as isize)));
    let volumes = numbers.iter().filter(|n| matches!(n.is, Some(Kind::Gallons | Kind::Liters)) && !is_money(&n.place) && n.value > 0.3 && n.value < 400.);
    let price = numbers.iter().filter(|n| n.is == Some(Kind::Price)).min_by_key(|n| !EXACT.test(&n.text));
    let volume = volumes.min_by_key(|n| std::cmp::Reverse(n.text.len()));
    let restored = if volume.is_none() { without_point(lines, price?.value, &numbers) } else { None };
    let volume = volume.or(restored.as_ref())?;
    let cost = price.map(|p| round(volume.value * p.value * 100.) / 100.);
    let proven = cost.is_some_and(|c| numbers.iter().any(|n| (n.value - c).abs() < 0.021));
    // A gallon of milk or coolant isn't sold by the thousandth.
    if !(proven || EXACT.test(&volume.text)) {
        return None;
    }
    if !(pump || (proven && EXACT.test(&volume.text) && price.is_some_and(|p| EXACT.test(&p.text)))) {
        return None;
    }
    let units = if volume.is == Some(Kind::Liters) {
        Units::Metric
    } else if GALLONS.test(&volume.place.line.shape) {
        Units::Us
    } else {
        about.units
    };
    Some(Fuel { liters: Said::new(to_liters(volume.value, units), pieces_at(&volume.place), proven || clearness(&volume.place) > CLEAR), cost })
}

struct Numbered {
    place: Place,
    text: String,
    value: f64,
    is: Option<Kind>,
}
#[derive(PartialEq, Eq)]
enum Kind {
    Gallons,
    Liters,
    Price,
}

/// '11669 G' was 11.669 gallons before the camera lost the point, if that many of them cost an amount on the paper.
fn without_point(lines: &[Line], price: f64, numbers: &[Numbered]) -> Option<Numbered> {
    for line in lines {
        for found in re!(r#"(?<![\d.,])\d{4,5}(?![\d.,])"#, "g").all(&line.digits) {
            let value = number(found.all()) / 1000.;
            if !numbers.iter().any(|other| (other.value - value * price).abs() < 0.006) {
                continue;
            }
            let from = len(&line.digits[..found.start()]);
            let place = super::visit_lines::place(line, from, from + found.all().len());
            let is = if kind_of(lines, &place) == Some(Kind::Liters) { Kind::Liters } else { Kind::Gallons };
            return Some(Numbered { place, text: found.all().to_owned(), value, is: Some(is) });
        }
    }
    None
}

fn kind_of(lines: &[Line], place: &Place) -> Option<Kind> {
    let after = slice(&place.line.shape, place.to as isize, Some(place.to as isize + 9));
    let ahead = slice(&place.line.text, 0, Some(place.from as isize));
    let exact = re!(r#"\.\d{3}$"#).test(slice(&place.line.digits, place.from as isize, Some(place.to as isize)));
    // Only the price of a gallon has three digits behind the point: '$3.299'.
    if re!(r#"^ ?\/ ?[lg]"#).test(after) || re!(r#"(?:@|\bat) ?\$?$"#, "i").test(ahead) || (re!(r#"\$ ?\.?$"#).test(ahead) && exact) {
        return Some(Kind::Price);
    }
    if re!(r#"^ ?(?:gal|g(?![a-z]))"#).test(after) {
        return Some(Kind::Gallons);
    }
    if re!(r#"^ ?(?:lltr|lltr|ltr|l(?![a-z\d]))"#).test(after) {
        return Some(Kind::Liters);
    }
    for label in before(place).into_iter().chain(std::iter::once_with(|| above(lines, place)).flatten()) {
        if (PRICE.test(&label.shape) && re!(r#"prlce|pp|per|\/|@"#).test(&label.shape)) || re!(r#"@ ?\$?$"#).test(&label.shape) {
            return Some(Kind::Price);
        }
        if (if exact { &GALLONS } else { &ONLY_GALLONS }).test(&label.shape) {
            return Some(Kind::Gallons);
        }
        if LITERS.test(&label.shape) {
            return Some(Kind::Liters);
        }
    }
    None
}

bridge! {"fuelOn"=>|given|or_undefined(fuel_on(&given.get::<Vec<Line>>(0)?,&given.get(1)?)),}
