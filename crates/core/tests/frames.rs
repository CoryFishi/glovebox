use glovebox_core::{
    codes::to_code,
    frames::{parse_reply, to_bytes, to_hex},
    readings::{READINGS, SHOWN, decode_readiness, decode_reading},
};
// Many of these adapter replies come from the test suites of obdscope
// (https://github.com/PaulJulius/obdscope) and Caruspex
// (https://github.com/SenseiIssei/Caruspex), both under the MIT license.
fn read(protocol: &str, lines: &[&str], expected: &[&str], damaged: bool) {
    let reply = parse_reply(lines, protocol);
    assert_eq!(reply.damaged, damaged);
    let messages: Vec<_> =
        reply.answers.iter().map(|a| format!("{}: {}", a.computer, a.data.iter().copied().map(to_hex).collect::<Vec<_>>().join(" "))).collect();
    assert_eq!(messages, expected);
}
#[test]
fn incomplete_hex_and_short_long_messages() {
    read("6", &["7E8 02 43 00 F"], &["7E8: 43 00"], false);
    read("6", &["7E8 10 05 43 00 00 00 00 00"], &[], false);
    let mut given = glovebox_core::bridge::Given::new(vec!["0~ZZ-1 F0xA".into()]);
    let numbers = glovebox_core::frames::call("toBytes", &mut given).unwrap().unwrap();
    assert_eq!(numbers, serde_json::json!([0.0,{"$num":"NaN"},-1.0,15.0,{"$num":"NaN"}]));
}
#[test]
fn older_headers_and_checksums() {
    read("1", &["41 6B 10 41 0C 1A F8 E5"], &["10: 41 0C 1A F8"], false);
    read("3", &["48 6B 10 41 0C 1A F8 C2", "48 6B 18 41 0C 00 00 00"], &["10: 41 0C 1A F8", "18: 41 0C 00 00"], false);
    read("5", &["83F110410D32E6", "80F11803410D32F0"], &["10: 41 0D 32", "18: 41 0D 32"], false);
}
#[test]
fn can_padding_and_spaces() {
    read("6", &["7E8 06 41 00 BE 3F A8 13 00", "7E9064100981800 01AA"], &["7E8: 41 00 BE 3F A8 13", "7E9: 41 00 98 18 00 01"], false);
    read("7", &["18 DA F1 10 03 41 0D 32"], &["10: 41 0D 32"], false);
    read("7", &["18DAF11004410C1AF8AAAA", "18DAF118037F0112"], &["10: 41 0C 1A F8", "18: 7F 01 12"], false);
}
#[test]
fn long_messages() {
    read("7", &["18DAF110 10 0A 43 04 01 33 03 01", "18DAF110 21 04 20 07 00 AA AA AA"], &["10: 43 04 01 33 03 01 04 20 07 00"], false);
    let reply = parse_reply(
        &[
            "7E8 10 14 49 02 01 57 56 57",
            "7E9 10 14 49 02 01 57 56 57",
            "7E8 21 5A 5A 5A 31 4B 5A 41",
            "7E9 21 5A 5A 5A 31 4B 5A 41",
            "7E9 22 57 30 30 30 30 30 32",
            "7E8 22 57 30 30 30 30 30 31",
        ],
        "6",
    );
    assert!(!reply.damaged);
    assert_eq!(reply.answers.iter().map(|a| format!("{}{}", a.computer, a.data.last().unwrap() & 15)).collect::<Vec<_>>(), ["7E92", "7E81"]);
}
#[test]
fn wrap_after_fifteen() {
    let mut lines = vec!["7E8 10 7D 62 F1 90 00 00 00".to_string()];
    for i in 1..=17 {
        lines.push(format!("7E8 2{:X} {}", i % 16, to_hex(i).repeat(7)))
    }
    let reply = parse_reply(&lines, "6");
    assert!(!reply.damaged);
    assert_eq!(reply.answers[0].data.len(), 0x7d);
    assert_eq!(reply.answers[0].data.last(), Some(&17));
}
#[test]
fn lost_and_repeated_frames() {
    read("6", &["7E8 10 1A 59 02 FF 01 01 01", "7E8 21 11 02 02 02 22 03 03", "7E8 23 05 05 55 06 06 06 66"], &[], true);
    let start = "7E8 10 0A 43 04 01 33 01 34";
    let end = "7E8 21 01 35 01 36 00 00 00";
    read("6", &[start], &[], true);
    read("6", &[end], &[], true);
    read("6", &["7E8 04 43 01 01 33", "7E9 10 0A 43 04 01 33 01 34"], &["7E8: 43 01 01 33"], true);
    read("6", &[start, end, end], &["7E8: 43 04 01 33 01 34 01 35 01 36"], false);
}
#[test]
fn damage_is_not_silence() {
    assert!(parse_reply(&["7E8 04 43 01 0~ 33", "7E9 02 43 00"], "6").damaged);
    read("6", &["7E8 04 43 01 01"], &[], true);
    read("6", &["7E8 10 0A 43 04 01", "7E8 21 01 35 01 36 00 00 00"], &[], true);
    read("1", &["48 6B 10 43 01 33 00 00 00 00 1C <RX ERROR"], &[], true);
    for line in ["CAN ERROR", "BUFFER FULL"] {
        read("6", &[line], &[], true)
    }
    for line in ["NO DATA", "?"] {
        read("6", &[line], &[], false)
    }
    read("6", &["SEARCHING...", "7E8 02 43 00"], &["7E8: 43 00"], false);
    read("6", &["SEARCHING...7E8 02 43 00"], &["7E8: 43 00"], false);
    read("3", &["BUS INIT: ...OK", "48 6B 10 41 0D 32 00"], &["10: 41 0D 32"], false);
}
#[test]
fn codes_in_every_area() {
    assert_eq!(
        ["0300", "4123", "8456", "C789", "0A80"].map(|s| {
            let b = to_bytes(s);
            to_code(b[0], b[1])
        }),
        ["P0300", "C0123", "B0456", "U0789", "P0A80"]
    );
}
// Worked examples from SAE J1979 and from the test suite of obdscope (MIT).
#[test]
fn standard_readings() {
    let decode = |pid, hex: &str| decode_reading(READINGS.iter().find(|r| r.pid == Some(pid)).unwrap(), Some(&to_bytes(hex)));
    assert_eq!(decode(0x0c, "1AF8"), Some(1726.000));
    assert_eq!(decode(0x05, "7B"), Some(83.000));
    assert_eq!(decode(0x05, "00"), Some(-40.000));
    assert_eq!(decode(0x0d, "FF"), Some(255.000));
    assert_eq!(decode(0x07, "80"), Some(0.000));
    assert_eq!(decode(0x07, "00"), Some(-100.000));
    assert_eq!(decode(0x04, "FF"), Some(100.000));
    assert_eq!(decode(0x0e, "80"), Some(0.000));
    assert_eq!(decode(0x10, "01AE"), Some(4.300));
    assert_eq!(decode(0x0a, "64"), Some(300.000));
    assert_eq!(decode(0x23, "03D4"), Some(9800.000));
    assert_eq!(decode(0x14, "5AFF"), Some(0.450));
    assert_eq!(decode(0x34, "80008000"), Some(1.000));
    assert_eq!(decode(0x3c, "1F40"), Some(760.000));
    assert_eq!(decode(0x42, "3714"), Some(14.100));
    assert_eq!(decode(0xa6, "0001E240"), Some(12345.600));
    assert_eq!(decode(0x0c, "1A"), None);
    assert_eq!(decode(0xa6, "0001E2"), None);
    assert_eq!(glovebox_core::js::num::to_fixed(decode(0x07, "A3").unwrap(), 1), "27.3");
    let s = decode_readiness(&to_bytes("81076504")).unwrap();
    assert!(s.light);
    assert_eq!(s.count, 1.);
    assert_eq!(
        s.tests.iter().map(|(k, &v)| (k.as_str(), v)).collect::<Vec<_>>(),
        [
            ("Misfires", true),
            ("Fuel system", true),
            ("Components", true),
            ("Catalytic converter", true),
            ("Fuel vapor system", false),
            ("Oxygen sensors", true),
            ("Oxygen sensor heaters", true)
        ]
    );
    assert!(decode_readiness(&[0x81, 0x07]).is_none());
    use std::collections::HashSet;
    assert_eq!(SHOWN.iter().map(|r| r.id).collect::<HashSet<_>>().len(), SHOWN.len());
    assert_eq!(READINGS.iter().map(|r| r.pid).collect::<HashSet<_>>().len(), READINGS.len());
    assert!(READINGS.iter().all(|r| SHOWN.iter().any(|s| s.id == r.id)));
}
