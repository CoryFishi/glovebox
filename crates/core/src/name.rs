//! Splits what an owner calls a car, so the interface can set the parts apart.

use crate::js::{num::number, text};
use serde::Serialize;

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct CarName {
    /// '2008'
    pub year: Option<String>,
    /// 'Pontiac'
    pub make: Option<String>,
    /// 'Torrent'. The whole name if there is nothing to split.
    pub model: String,
    /// What fits on a license plate: 'TORRENT'. Never longer than eight characters.
    pub plate: String,
}

const MAKES: &[&str] = &[
    "Acura",
    "Alfa Romeo",
    "AMC",
    "Aston Martin",
    "Audi",
    "Bentley",
    "BMW",
    "Buick",
    "Cadillac",
    "Chevrolet",
    "Chevy",
    "Chrysler",
    "Citroën",
    "Dacia",
    "Daewoo",
    "Datsun",
    "DeLorean",
    "Dodge",
    "Eagle",
    "Ferrari",
    "Fiat",
    "Fisker",
    "Ford",
    "Genesis",
    "Geo",
    "GMC",
    "Honda",
    "Hummer",
    "Hyundai",
    "Infiniti",
    "International",
    "Isuzu",
    "Jaguar",
    "Jeep",
    "Kia",
    "Lamborghini",
    "Land Rover",
    "Lexus",
    "Lincoln",
    "Lotus",
    "Lucid",
    "Maserati",
    "Mazda",
    "McLaren",
    "Mercedes-Benz",
    "Mercedes",
    "Mercury",
    "MG",
    "Mini",
    "Mitsubishi",
    "Nissan",
    "Oldsmobile",
    "Opel",
    "Peugeot",
    "Plymouth",
    "Polestar",
    "Pontiac",
    "Porsche",
    "Ram",
    "Renault",
    "Rivian",
    "Rolls-Royce",
    "Rover",
    "Saab",
    "Saturn",
    "Scion",
    "Seat",
    "Škoda",
    "Skoda",
    "Smart",
    "Subaru",
    "Suzuki",
    "Tesla",
    "Toyota",
    "Vauxhall",
    "VinFast",
    "Volkswagen",
    "Volvo",
    "VW",
];

/// What its owner calls it. That is what stands on its plate and over its page.
pub fn title_of<'a>(name: &'a str, nickname: Option<&'a str>) -> &'a str {
    nickname.unwrap_or(name)
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Made {
    pub made: String,
    pub model: String,
}
/// Its title in two lines: '2008 Pontiac' and 'Torrent', or '2008 Pontiac Torrent' and 'Betsy'.
pub fn made_of(name: &str, nickname: Option<&str>) -> Made {
    if let Some(nickname) = nickname.filter(|nickname| !nickname.is_empty()) {
        return Made { made: name.into(), model: nickname.into() };
    }
    let CarName { year, make, model, .. } = read_name(name);
    Made { made: joined(&[year.as_deref(), make.as_deref()]), model }
}

/// What is there, with a space between
fn joined(parts: &[Option<&str>]) -> String {
    parts.iter().flatten().filter(|part| !part.is_empty()).copied().collect::<Vec<_>>().join(" ")
}

pub fn read_name(name: &str) -> CarName {
    let text = re!(r"\s+", "g").replace(text::trim(name), " ");
    let found = re!(r"^((?:19|20)\d\d)?\s*(.*)$").exec(&text);
    let (year, rest) = found.as_ref().map_or((None, ""), |found| (found.get(1), found.or(2)));
    let low = rest.to_lowercase();
    let make = MAKES.iter().find(|known| low.strip_prefix(&known.to_lowercase()).is_some_and(|after| after.starts_with(' ')));
    let (make, model) = make.map_or((None, rest), |known| {
        let length = text::len(known) as isize;
        (Some(text::slice(rest, 0, Some(length))), text::slice(rest, length + 1, None))
    });
    let model = if model.is_empty() { &*text } else { model };
    CarName { year: year.map(str::to_owned), make: make.map(str::to_owned), model: model.into(), plate: plate_of(model) }
}

/// A name for a car out of what a paper prints in capitals: '2012', 'HONDA', 'CR-V EX'
pub fn name_from(year: Option<&str>, make: Option<&str>, model: Option<&str>) -> String {
    let (make, model) = (make.unwrap_or_default(), model.unwrap_or_default());
    let usual = MAKES.iter().find(|known| known.to_lowercase() == make.to_lowercase());
    // Short words and words with digits are usually names such as EX, GT, CR-V or RAV4.
    let calm = |text: &str| -> String {
        re!(r"[^\s-]+", "g")
            .replace_by(text, |word| {
                let word = word.all();
                if re!(r"\d").test(word) || text::len(word) < 4 || word != word.to_uppercase() {
                    word.into()
                } else {
                    text::slice(word, 0, Some(1)).to_owned() + &text::slice(word, 1, None).to_lowercase()
                }
            })
            .into()
    };
    let all = joined(&[year, Some(&usual.map_or_else(|| calm(make), |usual| (*usual).into())), Some(&calm(model))]);
    text::slice(&all, 0, Some(80)).into()
}

/// Another car of the same year and model has the end of its VIN in its name: '2022 Toyota Camry …5900'
pub fn with_end(name: &str, vin_end: &str) -> String {
    format!("{} …{vin_end}", without_end(name))
}
pub fn without_end(name: &str) -> String {
    re!(r" …\d{4}$").replace(name, "").into()
}

/// What stands on its plate if it hangs next to the others: 'CAMRY', 'CAMRY ’22' or 'CAMRY …5900'
pub fn plate_among<T: AsRef<str>>(name: &str, all: &[T]) -> String {
    let CarName { plate, year, .. } = read_name(name);
    if all.iter().filter(|other| read_name(other.as_ref()).plate == plate).count() < 2 {
        return plate;
    }
    let end = &name[without_end(name).len()..];
    match year {
        _ if !end.is_empty() => plate + end,
        Some(year) => format!("{plate} ’{}", &year[2..]),
        None => plate,
    }
}

/// The first year something can have happened to it. Many cars are sold the year before their model year.
pub fn first_year(name: &str) -> Option<f64> {
    read_name(name).year.map(|year| number(&year) - 1.0)
}

/// A car in the middle of a sentence.
pub fn the_car(name: &str) -> String {
    let CarName { year, make, .. } = read_name(name);
    if year.is_some() || make.is_some() { format!("the {name}") } else { name.into() }
}

/// The same for somebody who knows which one is meant: 'the Torrent', or 'the 2008 Torrent' if there is another one. `all`
/// are the names that it could be mixed up with, its own among them.
pub fn the_model<T: AsRef<str>>(name: &str, all: &[T]) -> String {
    let CarName { year, make, model, .. } = read_name(name);
    if year.is_none() && make.is_none() {
        return name.into();
    }
    // Nobody says 'the 2500' or 'the X5' without the make.
    let called = match &make {
        Some(make) if !re!("[a-z]{2}", "i").test(&model) => format!("{make} {model}"),
        _ => model.clone(),
    };
    let same: Vec<CarName> = all.iter().map(|one| read_name(&without_end(one.as_ref()))).filter(|one| one.model == model).collect();
    if same.len() < 2 {
        return format!("the {called}");
    }
    match &year {
        Some(this) if same.iter().filter(|one| one.year == year).count() == 1 => format!("the {this} {called}"),
        _ => the_car(name),
    }
}

/// The socket for the adapter came with the model year 1996. Without a year in its name, nobody knows.
pub fn takes_adapter(name: &str) -> bool {
    read_name(name).year.is_none_or(|year| number(&year) >= 1996.0)
}

fn plate_of(model: &str) -> String {
    let all = re!("[’']", "g").replace(&model.to_uppercase(), "").into_owned();
    let mut words = all.split(' ');
    let mut plate = text::slice(words.next().unwrap_or_default(), 0, Some(8)).to_owned();
    for word in words {
        if text::len(&plate) + 1 + text::len(word) > 8 {
            break;
        }
        plate.push(' ');
        plate.push_str(word);
    }
    plate
}

#[derive(serde::Deserialize)]
struct Named {
    name: String,
    nickname: Option<String>,
}
#[derive(serde::Deserialize)]
struct Printed {
    year: Option<String>,
    make: Option<String>,
    model: Option<String>,
}

bridge! {
    "titleOf" => |given| { let Named { name, nickname } = given.get(0)?; say(title_of(&name, nickname.as_deref())) },
    "madeOf" => |given| { let Named { name, nickname } = given.get(0)?; say(made_of(&name, nickname.as_deref())) },
    "readName" => |given| say(read_name(&given.get::<String>(0)?)),
    "nameFrom" => |given| { let Printed { year, make, model } = given.get(0)?; say(name_from(year.as_deref(), make.as_deref(), model.as_deref())) },
    "withEnd" => |given| say(with_end(&given.get::<String>(0)?, &given.get::<String>(1)?)),
    "withoutEnd" => |given| say(without_end(&given.get::<String>(0)?)),
    "plateAmong" => |given| say(plate_among(&given.get::<String>(0)?, &given.get::<Vec<String>>(1)?)),
    "firstYear" => |given| or_undefined(first_year(&given.get::<String>(0)?)),
    "theCar" => |given| say(the_car(&given.get::<String>(0)?)),
    "theModel" => |given| say(the_model(&given.get::<String>(0)?, &given.get::<Option<Vec<String>>>(1)?.unwrap_or_default())),
    "takesAdapter" => |given| say(takes_adapter(&given.get::<String>(0)?)),
}
