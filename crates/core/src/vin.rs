/// Only the last four characters of a VIN may be kept or said.
///
/// A whole VIN is 17 letters and digits. It never has an I, O or Q in it, but text recognition finds them there. Some forms
/// print it with a space after every letter.
///
/// Text recognition also loses the spaces between words, and “2003or106417miles” or “ODOMETEROUT103417” is 17 letters long
/// too. So no more than eight letters in a row, and the last four are digits in every VIN: two that were read as digits,
/// or four that could have been one.
pub fn without_vin(text: &str) -> String {
    re!(
        r"(?<![A-Z\d])(?:(?=(?:[A-Z]*\d){6})(?=\d{0,4}[A-Z])(?!\d*[A-Z]{9})(?=[A-Z\d]{13}(?:[A-Z]*\d[A-Z]*\d|[\dBDGILOQSZ]{4}))[A-Z\d]{13}([A-Z\d]{4})|(?=(?:[A-Z ]*\d){6})(?=[\d ]{0,8}[A-Z])(?:[A-Z\d] ){13}((?:[A-Z\d] ){3}[A-Z\d]))(?![A-Z\d])",
        "gi"
    )
    .replace_by(text, |found| format!("…{}", found.get(1).map_or_else(|| found.or(2).replace(' ', ""), str::to_owned)))
    .into()
}

bridge! {
    "withoutVin" => |given| say(without_vin(&given.get::<String>(0)?)),
}
