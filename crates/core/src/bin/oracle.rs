//! Compares this crate with what TypeScript answered:
//!
//!   cargo run -q -p glovebox-core --bin oracle -- days papers/visit
//!
//! Without names it goes through every module that is there. `ORACLE` is the folder with the answers. `--all` shows every
//! difference, and `--only addDays` looks at one function.

use glovebox_core::{
    bridge::{self, Answer, Given, MODULES},
    js::Date,
};
use serde_json::Value;
use std::{
    collections::BTreeMap,
    fs, panic,
    path::PathBuf,
    process::ExitCode,
    time::{Duration, Instant},
};

#[derive(Default)]
struct Sum {
    same: usize,
    differ: Vec<String>,
    took: Duration,
}

fn main() -> ExitCode {
    let mut wanted: Vec<String> = std::env::args().skip(1).collect();
    let show_all = wanted.iter().position(|one| one == "--all").map(|at| wanted.remove(at)).is_some();
    let only = wanted.iter().position(|one| one == "--only").map(|at| (wanted.remove(at), wanted.remove(at)).1);
    let folder = PathBuf::from(std::env::var("ORACLE").unwrap_or_else(|_| "../../glovebox-oracle".into()));
    panic::set_hook(Box::new(|_| {}));
    let mut failed = false;
    let modules: Vec<_> = MODULES.iter().filter(|(module, _)| wanted.is_empty() || wanted.iter().any(|one| one == module)).collect();
    if modules.is_empty() {
        eprintln!("None of these modules is in bridge.rs yet.");
        return ExitCode::FAILURE;
    }
    let sums: Vec<_> = std::thread::scope(|scope| {
        let all: Vec<_> = modules.iter().map(|(module, names)| (module, names, scope.spawn(|| compared(&folder, module, only.as_deref())))).collect();
        all.into_iter().map(|(module, names, sum)| (module, names, sum.join().expect("the comparison itself runs"))).collect()
    });
    for (module, names, sum) in sums {
        let Some(sum) = sum else {
            println!("{module}: nothing was recorded");
            continue;
        };
        for (name, Sum { same, differ, took }) in &sum {
            if !names.contains(&name.as_str()) {
                failed = true;
                println!("{module}.{name}: MISSING, {} answers wait for it", differ.len());
                continue;
            }
            let each = took.as_micros() / (same + differ.len()).max(1) as u128;
            println!("{module}.{name}: {same} same, {} differ, {each} µs each", differ.len());
            failed |= !differ.is_empty();
            for one in differ.iter().take(if show_all { usize::MAX } else { 3 }) {
                println!("{one}");
            }
        }
    }
    if failed { ExitCode::FAILURE } else { ExitCode::SUCCESS }
}

fn compared(folder: &std::path::Path, module: &str, only: Option<&str>) -> Option<BTreeMap<String, Sum>> {
    let mut text = fs::read_to_string(folder.join(format!("{module}.jsonl"))).unwrap_or_default();
    // What a module says without being asked is a function without arguments here.
    let constants = fs::read_to_string(folder.join(format!("{module}.constants.json"))).unwrap_or_default();
    if let Ok(Value::Object(all)) = serde_json::from_str(&constants) {
        for (name, value) in all {
            text += &format!("\n{}", serde_json::json!({ "f": name, "now": 0, "a": [], "r": value }));
        }
    }
    if text.is_empty() {
        return None;
    }
    let mut sums: BTreeMap<String, Sum> = BTreeMap::new();
    for line in text.lines().filter(|line| !line.is_empty()) {
        let mut call: Value = serde_json::from_str(line).expect("a line of the recording");
        let name = call["f"].as_str().unwrap_or_default().to_owned();
        let named = name.clone();
        if only.is_some_and(|only| only != name) {
            continue;
        }
        Date::fix(call["now"].as_i64());
        let Value::Array(given) = call["a"].take() else { continue };
        let shown: String = Value::Array(given.clone()).to_string().chars().take(700).collect();
        let begun = Instant::now();
        let answer = panic::catch_unwind(|| bridge::call(module, &name, &mut Given::new(given)));
        let took = begun.elapsed();
        let sum = sums.entry(name).or_default();
        sum.took += took;
        let wanted = &call["r"];
        // The clock can have moved on between the recording and the call.
        let tick = |answer: &Answer| {
            answer.as_ref().is_ok_and(|answer| {
                Date::fix(call["now"].as_i64().map(|now| now + 1));
                let again = bridge::call(
                    module,
                    &named,
                    &mut Given::new(
                        serde_json::from_str::<Value>(line)
                            .ok()
                            .and_then(|mut call| if let Value::Array(all) = call["a"].take() { Some(all) } else { None })
                            .unwrap_or_default(),
                    ),
                );
                again.as_ref().is_some_and(|again| again.as_ref().is_ok_and(|again| again != answer && difference(again, wanted, "").is_none()))
            })
        };
        let trouble = match &answer {
            Err(panic) => {
                Some(format!("panicked: {}", panic.downcast_ref::<String>().map(String::as_str).or(panic.downcast_ref::<&str>().copied()).unwrap_or("?")))
            }
            Ok(None) => Some("isn’t there".into()),
            Ok(Some(Err(error))) if wanted.get("$throws").and_then(Value::as_str) != Some(error) => Some(format!("failed: {error}")),
            Ok(Some(Err(_))) => None,
            Ok(Some(all @ Ok(answer))) => difference(answer, wanted, "answer").filter(|_| !tick(all)),
        };
        match trouble {
            None => sum.same += 1,
            Some(trouble) => sum.differ.push(format!("  given {shown}\n  {trouble}")),
        }
    }
    Some(sums)
}

/// The first place where two values differ. `null` and "not there" are two different things.
fn difference(is: &Value, wanted: &Value, at: &str) -> Option<String> {
    let told = || Some(format!("{at}: is {:.300}\n  {at}: should be {:.300}", is.to_string(), wanted.to_string()));
    match (is, wanted) {
        (Value::Number(a), Value::Number(b)) => {
            if a.as_f64() == b.as_f64() {
                None
            } else {
                told()
            }
        }
        (Value::Array(a), Value::Array(b)) => a
            .iter()
            .zip(b)
            .enumerate()
            .find_map(|(index, (a, b))| difference(a, b, &format!("{at}[{index}]")))
            .or_else(|| if a.len() == b.len() { None } else { told() }),
        (Value::Object(a), Value::Object(b)) => {
            let missing = b.keys().find(|key| !a.contains_key(*key)).map(|key| format!("{at}.{key}: is missing, should be {:.300}", b[key].to_string()));
            let extra = || a.keys().find(|key| !b.contains_key(*key)).map(|key| format!("{at}.{key}: is {:.300}, should be missing", a[key].to_string()));
            missing.or_else(extra).or_else(|| a.iter().find_map(|(key, value)| difference(value, &b[key], &format!("{at}.{key}"))))
        }
        _ => {
            if is == wanted {
                None
            } else {
                told()
            }
        }
    }
}
