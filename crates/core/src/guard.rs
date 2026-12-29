//! Everything Glovebox is able to send. A command that is not on these lists is refused before it reaches the adapter, so no
//! bug can clear codes, run a test or write to a car.

pub fn is_read_only(command: &str) -> bool {
    // Adapter setup. Nothing here goes out to the car.
    let adapter = re!(r"^AT(Z|I|D|WS|PC|RV|DPN|E0|L0|S1|H1|AT[012]|ST[0-9A-F]{2}|SP[0-9A])$");
    // Classic OBD-II: live data, freeze frame, the three code lists, car information.
    let classic = re!(r"^(01[0-9A-F]{2}|02[0-9A-F]{2}00|03|07|0A|09[0-9A-F]{2})$");
    // The newer standard (SAE J1979-2): the same data as identifiers, and the code lists.
    let newer = re!(r"^(22F[458][0-9A-F]{2}|194233(08|04)(FF|02)|195533)$");
    adapter.test(command) || classic.test(command) || newer.test(command)
}

pub fn assert_read_only(command: &str) -> Result<(), String> {
    if is_read_only(command) { Ok(()) } else { Err(format!("Glovebox only reads from cars, so it refused to send \"{command}\".")) }
}

bridge! {
    "isReadOnly" => |given| say(is_read_only(&given.get::<String>(0)?)),
    "assertReadOnly" => |given| or_undefined(Some(assert_read_only(&given.get::<String>(0)?)?).filter(|()| false)),
}
