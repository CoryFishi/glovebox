use glovebox_core::vin::without_vin;
use serde_json::Value;

/// Cuts a whole VIN out of everything that somebody could have copied from a paper into a record.
/// The other fields hold ids, and those have to stay as they are.
pub fn without_vins(value: &mut Value) {
    if let Value::Object(fields) = value {
        for (name, v) in fields {
            if let Value::String(s) = v
                && matches!(name.as_str(), "title" | "shop" | "parts" | "text" | "name" | "fits")
            {
                *s = without_vin(s);
            } else if name == "codes"
                && let Value::Array(codes) = v
            {
                // With no model to look them up in, these can be the owner's own words.
                for code in codes {
                    if let Value::String(code) = code {
                        *code = without_vin(code);
                    }
                }
            } else {
                without_vins(v);
            }
        }
    }
}
#[test]
fn words_and_not_keys() {
    let mut v = serde_json::json!({"over": {"text": "1FAKE234567890123"}, "id": "1FAKE234567890123", "buy": {"fits": "1FAKE234567890123"}, "codes": ["B", "1FAKE234567890123"]});
    without_vins(&mut v);
    assert_eq!(v["id"], "1FAKE234567890123");
    assert_ne!(v["over"]["text"], v["id"]);
    assert_ne!(v["buy"]["fits"], v["id"]);
    assert_eq!(v["codes"][0], "B");
    assert_ne!(v["codes"][1], v["id"]);
}
