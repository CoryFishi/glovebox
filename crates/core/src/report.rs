const REQUEST: &str = "This is my car, and I’d like your help with it. Please tell me what this says about it and how sure you are, what has changed over time, and what to do or check first, starting with whatever is free or cheap.";
const MANNER: &str =
    "I’m not a mechanic, so please use plain words. Ask me if you need to know more, such as noises, smells, when it happens or recent repairs.";
const PRETEND: &str = "This is a pretend car from Glovebox’s demo. None of it comes from a real car.";
const LIMITS: &[&str] = &[
    "Glovebox reads the engine and emissions data every car has to share. It can’t see airbag, brake (ABS), steering or body codes, so “no codes” says nothing about those.",
    "A code says where the car noticed something. It isn’t a diagnosis, and neither is anything Glovebox suggests or says stands out: those are simple rules of thumb.",
    "What the car didn’t answer or nobody logged is unknown. That is no good news and no bad news.",
];
fn driven(choice: crate::looks::Choice) -> &'static str {
    use crate::looks::Choice::*;
    match choice {
        Three => "three cylinders in a row",
        Four => "four cylinders in a row",
        StraightSix => "six cylinders in a row",
        Six => "a V6",
        Eight => "a V8",
        Diesel => "a diesel engine",
        Hybrid => "an engine and an electric motor",
        PlugIn => "an engine and an electric motor with a battery that charges from a plug",
        Electric => "an electric motor",
    }
}
use crate::{
    codes::describe_code,
    compare::{CodeNow, codes_now, codes_of, findings_of, headline_of, untold},
    costs::{Costs, costs_of},
    days::{day_of_text, format_on},
    finder::for_claude::shopping_text,
    for_claude::{care_plan_text, causes_text, entry_line, mileage_text, noticed_text, signature_note, suggestion_line},
    format::{Units, format_day, format_economy, format_moment, format_money, format_range, format_reading},
    fuel::{average_use, legs_of, trend_of},
    js::{
        Num,
        num::round,
        text::{slice, trim},
    },
    logbook::{open_noticed, unsure_text},
    looks::choice_of,
    now::{CarNow, why_no_check_up},
    places::{Problem, problems_of},
    readings::{Reading, SHOWN},
    records::{CheckUp, CodeList, EngineState, Entry, Fuel, Money, Standard, Use, happened_on, only},
    same::Same,
    symptoms::CauseFor,
    words::{listed, lower},
};
const MOST_COLUMNS: usize = 8;
const MOST_ENTRIES: usize = 40;
const MOST_TANKS: usize = 12;

#[derive(Default, serde::Deserialize)]
#[serde(default)]
pub struct Options {
    /// Puts the owner's request on top, for pasting into a chat.
    pub ask: bool,
    /// What the owner wants to know, instead of what is asked by default.
    pub question: Option<String>,
    /// What belongs to this question.
    pub about: Option<String>,
}
/// Everything that is known about a car as text, the most important first.
pub fn car_report(now: &CarNow, units: Units, options: &Options) -> String {
    let car = &now.car;
    let question = options.question.as_deref().filter(|q| !q.is_empty());
    let ask = options.ask || question.is_some();
    let mut parts = Vec::new();
    if ask {
        let request = question.map_or_else(
            || REQUEST.to_owned(),
            |q| format!("This is my car, and I have a question about it: {} Please say how sure you are, and start with whatever is free or cheap.", trim(q)),
        );
        parts.push(format!("{request} {MANNER}"));
    }
    section(&mut parts, "What the question is about", trim(options.about.as_deref().unwrap_or_default()));
    parts.push(format!("# {}", car.name));
    if let Some(name) = car.nickname.as_deref().filter(|s| !s.is_empty()) {
        parts.push(format!("Its owner calls it “{name}”."))
    }
    if car.pretend == Some(true) {
        parts.push(PRETEND.into())
    }
    parts.push(about_car(now, units));
    if !now.suggestions.is_empty() {
        let lines = now.suggestions.iter().enumerate().map(|(i, s)| suggestion_line(s, i as f64)).collect::<Vec<_>>().join("\n");
        section(&mut parts, "What Glovebox suggests today", &format!("The most important first. “You” is the owner.\n\n{lines}"));
    }
    if !now.later.is_empty() {
        parts.push(format!("Put off by the owner for now: {}.", now.later.iter().map(|s| lower(&s.title)).collect::<Vec<_>>().join("; ")));
    }
    section(
        &mut parts,
        "What the owner noticed and still goes on",
        &open_noticed(&now.entries).iter().map(|e| noticed_text(e, now, units)).collect::<Vec<_>>().join("\n"),
    );
    parts.push(if let Some(latest) = now.check_ups.first() {
        check_up_text(latest, now, units, now.check_ups.len() == 1)
    } else if now.takes_adapter {
        "No check-up has been saved for this car yet, so nothing is known from its computers.".into()
    } else {
        format!("Nothing is known from this car’s computers. {}", why_no_check_up(&now.looks))
    });
    parts.push(about_log(now, units));
    if ask && let Some(text) = unfiled_text(now) {
        parts.push(text)
    }
    if let Some(text) = care_plan_text(&now.care, units, false) {
        section(&mut parts, "Care plan", &text)
    }
    if let Some(text) = shopping_text(now, units) {
        section(&mut parts, "Shopping list", &text)
    }
    if let Some(text) = about_fuel(&now.entries, units) {
        section(&mut parts, "Fuel economy", &text)
    }
    section(&mut parts, "Costs, as far as they are logged", &costs_of(&now.entries).iter().map(cost_line).collect::<Vec<_>>().join("\n"));
    if now.check_ups.len() > 1 {
        section(&mut parts, "Readings over time", &over_time(&now.check_ups, units, 1))
    }
    section(&mut parts, "What this can’t show", &format!("- {}", LIMITS.join("\n- ")));
    parts.join("\n\n") + "\n"
}
/// No heading without something below it.
fn section(parts: &mut Vec<String>, title: &str, content: &str) {
    if !content.is_empty() {
        parts.push(format!("## {title}\n\n{content}"))
    }
}
fn about_car(now: &CarNow, units: Units) -> String {
    let c = &now.care;
    let plan = c.plan.as_deref();
    let mut lines = vec![format!("Today is {}. In short: {}.", format_on(&c.today), lower(&now.verdict.text)), format!("Mileage: {}.", mileage_text(c, units))];
    if let Some(model) = c.model {
        if let Some(engine) = model.engines.iter().find(|e| Some(e.id) == plan.and_then(|p| p.engine.as_deref())) {
            lines.push(format!("Engine: {}.", engine.name));
        } else if !model.engines.is_empty() {
            lines.push(format!(
                "Engine: the owner hasn’t said which one it is. {}",
                model.engines.iter().map(|e| format!("{}: {}", e.name, e.tell)).collect::<Vec<_>>().join(" ")
            ));
        }
    } else if now.looks.electric == Some(true) {
        lines.push(format!(
            "Engine: none, because it runs on electricity alone, going by {}.",
            if now.car.looks.is_some() { "what the owner chose" } else { "its name" }
        ));
    } else {
        let what = driven(choice_of(&now.looks));
        lines.push(if now.car.looks.is_some() {
            format!("Engine: {what}, going by what the owner chose.")
        } else {
            format!("Engine: not known. Glovebox draws it with {what}, which is only a guess from the name.")
        });
    }
    lines.push(if let Some(s) = plan.and_then(|p| p.since.as_deref()).filter(|s| !s.is_empty()) {
        format!("On the road since {}.", format_on(s))
    } else if let Some(s) = c.since.as_deref().filter(|s| !s.is_empty()) {
        format!("On the road since about {}, going by its model year.", slice(s, 0, Some(4)))
    } else {
        "Nobody has said since when it is on the road.".into()
    });
    match (plan.and_then(|p| p.use_), c.model) {
        (Some(Use::Hard), Some(_)) => lines.push("Hard use, so the shorter intervals count.".into()),
        (Some(Use::Hard), None) => lines.push("Hard use, as the owner says.".into()),
        (Some(Use::Normal), _) => lines.push("Normal use, as the owner says.".into()),
        (None, Some(m)) => lines.push(format!("The owner hasn’t said if it has a hard life ({}), so the plan assumes normal use.", m.hard)),
        _ => {}
    }
    if let Some(m) = c.model {
        lines.push(format!("Owner’s manual: {}", m.manual.url))
    }
    format!("- {}", lines.join("\n- "))
}
fn about_log(now: &CarNow, units: Units) -> String {
    let log: Vec<_> =
        now.entries.iter().filter(|e| matches!(e, Entry::Work(_) | Entry::Noticed(_) | Entry::Asked(_) | Entry::Note(_) | Entry::Todo(_))).cloned().collect();
    let entries: Vec<_> = log.iter().filter(|e| !matches!(e,Entry::Todo(t) if t.done.as_deref().is_none_or(str::is_empty))).collect();
    if entries.is_empty() {
        return "Nobody has logged any work on this car or anything they noticed, so what was done to it is unknown.".into();
    }
    let mut others = Vec::new();
    if now.entries.iter().any(|e| matches!(e, Entry::Fuel(_))) {
        others.push("fill-ups")
    }
    if now.entries.iter().any(|e| matches!(e, Entry::Mileage(_))) {
        others.push("mileage readings")
    }
    if now.entries.iter().any(|e| matches!(e, Entry::CheckUp(_))) {
        others.push("check-ups")
    }
    let mut about = Vec::new();
    if let Some(note) = signature_note(&log) {
        about.push(note.to_owned())
    }
    let more = entries.len().saturating_sub(MOST_ENTRIES);
    if more > 0
        && let Some(last) = entries.last()
    {
        about.push(format!("{more} older {} left out here, back to {}.", if more == 1 { "entry is" } else { "entries are" }, format_on(&happened_on(last))));
    }
    if !others.is_empty() {
        about.push(format!("The log also has {}, which are left out of this list.", listed(&others)))
    }
    let mut parts = vec![
        "## The log, newest first".to_owned(),
        entries.iter().take(MOST_ENTRIES).map(|e| format!("- {}{}", entry_line(e, now, units), from_paper_text(e))).collect::<Vec<_>>().join("\n"),
    ];
    if !about.is_empty() {
        parts.push(about.join(" "))
    }
    parts.join("\n\n")
}
fn from_paper_text(entry: &Entry) -> String {
    let unsure = unsure_text(entry);
    if unsure.is_empty() { unsure } else { format!(" (Filled in from a receipt. {unsure})") }
}
/// The log can lack what stands on these. The connector shows them to Claude, so its report doesn't need this.
fn unfiled_text(now: &CarNow) -> Option<String> {
    match now.waiting.len() {
        0 => None,
        1 => Some("One paper in Glovebox, such as a receipt, has no entry yet, so the log may lack what it says.".into()),
        n => Some(format!("{n} papers in Glovebox, such as receipts, have no entry yet, so the log may lack what they say.")),
    }
}
fn about_fuel(entries: &[Entry], units: Units) -> Option<String> {
    let legs = legs_of(entries);
    let average = average_use(&legs)?;
    let fuel = only::<Fuel>(entries);
    let mut text = format!("{} on average since {}.", format_economy(average, units), format_on(&fuel.last()?.on));
    if let Some(trend) = trend_of(&legs) {
        let percent = round(trend.abs() * 100.);
        if percent < 3. {
            text.push_str(" The last three tanks were like the ones before.")
        } else {
            text.push_str(&format!(" The last three tanks took {}% {} than the ones before.", Num(percent), if trend > 0. { "more" } else { "less" }))
        }
    }
    let tanks = legs.iter().rev().take(MOST_TANKS).map(|l| format!("{} ({})", format_economy(l.r#use, units), format_on(&l.on))).collect::<Vec<_>>().join(", ");
    Some(format!("{text} From one full tank to the next, newest first: {tanks}."))
}
/// Nothing logged is not the same as nothing spent.
fn cost_line(c: &Costs) -> String {
    let mut parts = Vec::new();
    for (amount, what) in [(c.work, "work"), (c.fuel, "fuel")] {
        if amount > 0. {
            parts.push(format!("{} for {what}", format_money(&Money::new(amount, &c.currency))))
        }
    }
    format!("- {}: {}", c.year, parts.join(", "))
}
/// One of the car's check-ups, judged by those before it. The readings are left out where a table shows them anyway.
pub fn check_up_text(c: &Same<CheckUp>, now: &CarNow, units: Units, with_readings: bool) -> String {
    let index = now.check_ups.iter().position(|one| one == c);
    let earlier = &now.check_ups[index.map_or(0, |i| i + 1)..];
    let codes = codes_now(c, earlier);
    let findings = findings_of(c, earlier, units);
    // What the owner has ruled out since then counts for the newest one only.
    let problems = if index == Some(0) { &now.problems } else { &problems_of(c, earlier, units, &now.looks) };
    let mut parts = vec![format!("## Check-up on {}", format_moment(&c.at)), format!("{}. {}", headline_of(c, earlier, units).text, engine_text(c))];
    if !codes.is_empty() {
        parts.push(format!("Codes:\n{}", codes.iter().map(code_line).collect::<Vec<_>>().join("\n")))
    }
    parts.extend(silence(c));
    if let Some(frame) = &c.freeze_frame {
        let values = SHOWN
            .iter()
            .filter_map(|r| frame.readings.get(r.id).map(|&value| format!("{} {}", lower(&label(r)), format_reading(r.id, value, r.unit, units))))
            .collect::<Vec<_>>()
            .join(", ");
        parts.push(format!("When {} was stored: {values}.", frame.code))
    }
    if !findings.is_empty() {
        parts.push(format!("Stands out:\n{}", findings.iter().map(|f| format!("- {}", f.text)).collect::<Vec<_>>().join("\n")))
    }
    if !problems.is_empty() {
        let lines = problems.iter().enumerate().map(|(i, p)| format!("{}. {}", i + 1, problem_text(p, now))).collect::<Vec<_>>().join("\n");
        parts.push(format!("Where Glovebox tells the owner to look (its own rules of thumb, not from the car and not a diagnosis):\n{lines}"))
    }
    if let Some(text) = tests_text(c) {
        parts.push(text)
    }
    if with_readings {
        let readings =
            SHOWN.iter().filter_map(|r| reading_text(c, r, units, true).map(|text| format!("- {}: {text}", label(r)))).collect::<Vec<_>>().join("\n");
        parts.push(format!("Readings (average, and lowest to highest where it moved):\n{readings}"))
    }
    let software = c.software.join(", ");
    parts.push(format!(
        "Car software: {}. Standard: {}.",
        if software.is_empty() { "not reported" } else { &software },
        if c.standard == Standard::Newer { "OBD on UDS (SAE J1979-2)" } else { "OBD-II (SAE J1979)" }
    ));
    parts.join("\n\n")
}
/// The unfinished ones are among what stands out.
fn tests_text(c: &CheckUp) -> Option<String> {
    let finished = c.self_tests.as_ref()?.iter().filter(|(_, done)| **done).map(|(name, _)| lower(name)).collect::<Vec<_>>();
    (!finished.is_empty()).then(|| format!("Self-tests that finished: {}.", listed(&finished)))
}
/// What the car didn't answer.
fn silence(c: &CheckUp) -> Vec<String> {
    let missing = untold(c).into_iter().map(list_name).collect::<Vec<_>>();
    let mut parts = Vec::new();
    if !missing.is_empty() {
        parts.push(format!("The car didn’t answer when asked for its {} codes, so there may be some.", listed(&missing)))
    }
    if c.warning_light.is_none() {
        parts.push("The car didn’t say if its warning light is on.".into())
    }
    if c.self_tests.is_none() {
        parts.push("The car didn’t say if its self-tests are finished.".into())
    }
    parts
}
pub fn engine_text(c: &CheckUp) -> String {
    let doing = match c.engine {
        EngineState::Off => "The engine was off",
        EngineState::Idling => "The engine was idling",
        EngineState::Running => "The engine was running above idle",
        EngineState::Driving => "The car was moving",
        EngineState::OnAndOff => "The engine switched on and off by itself, as hybrids do",
        EngineState::Unknown => "The car didn’t report its engine speed",
    };
    doing.to_owned()
        + match c.warm {
            None => ".",
            Some(true) => " and warmed up.",
            Some(false) => " and still cold.",
        }
}
/// What is different between two check-ups, and what was done to the car in between.
pub fn comparison_text(newer: &Same<CheckUp>, older: &Same<CheckUp>, now: &CarNow, units: Units) -> String {
    let mut changes = new_codes(newer, older);
    changes.extend(findings_of(newer, std::slice::from_ref(older), units).into_iter().filter(|f| !f.look).map(|f| f.text));
    let (from, to) = (day_of_text(&older.at), day_of_text(&newer.at));
    let between = now
        .entries
        .iter()
        .filter(|e| matches!(e, Entry::Work(_) | Entry::Noticed(_)) && (from.as_str()..=to.as_str()).contains(&happened_on(e).as_str()))
        .map(|e| entry_line(e, now, units))
        .collect::<Vec<_>>();
    let mut parts = vec![format!("# {}: {} compared with {}", now.car.name, format_day(&newer.at), format_day(&older.at))];
    if now.car.pretend == Some(true) {
        parts.push(PRETEND.into())
    }
    parts.push(if changes.is_empty() { "Nothing changed enough to mention.".into() } else { format!("What changed:\n- {}", changes.join("\n- ")) });
    parts.push(if between.is_empty() {
        "No work was logged between them, and nothing that the owner noticed.".into()
    } else {
        format!("Logged between them, newest first:\n- {}", between.join("\n- "))
    });
    parts.push(over_time(&[newer.clone(), older.clone()], units, 2));
    parts.join("\n\n")
}
/// Only those the older check-up asked for as well. What the car kept to itself then can't be called new now.
fn new_codes(newer: &CheckUp, older: &CheckUp) -> Vec<String> {
    let before = codes_of(older);
    codes_of(newer)
        .into_iter()
        .filter_map(|(code, list)| {
            let name = list_name(list);
            match before.get(&code) {
                Some(was) if *was == list => None,
                Some(was) => Some(format!("{code} went from {} to {name}: {}.", list_name(*was), describe_code(&code))),
                None if older.codes.list(list).is_none() => None,
                None => Some(format!("{code} ({name}) is new: {}.", describe_code(&code))),
            }
        })
        .collect()
}
fn list_name(list: CodeList) -> &'static str {
    match list {
        CodeList::Stored => "stored",
        CodeList::Pending => "pending",
        CodeList::Permanent => "permanent",
    }
}
fn code_line(c: &CodeNow) -> String {
    format!("- {} ({}, first seen {}): {}", c.code, list_name(c.state), format_day(&c.since), c.meaning)
}
/// 'Engine runs lean (P0171): intake hose. …', and below that what it can be and how the owner can tell.
fn problem_text(p: &Problem, now: &CarNow) -> String {
    let mut title = p.title.clone();
    if !p.codes.is_empty() {
        title.push_str(&format!(" ({})", p.codes.iter().map(|c| c.code.as_str()).collect::<Vec<_>>().join(", ")))
    }
    if let Some(main) = &p.main {
        title.push_str(&format!(": {}", lower(&main.name)))
    }
    title.push('.');
    for text in [p.driving.as_ref().map(|d| d.text.as_str()), p.note.as_deref()].into_iter().flatten().filter(|t| !t.is_empty()) {
        title.push(' ');
        title.push_str(text);
    }
    let mut lines = vec![title];
    if !p.ruled_out.is_empty() {
        lines.push(format!("Checked by the owner, and not the cause: {}.", p.ruled_out.iter().map(|s| lower(s)).collect::<Vec<_>>().join("; ")))
    }
    if !p.suspects.is_empty() {
        let causes = p
            .suspects
            .iter()
            .map(|s| CauseFor { text: s.text.clone(), place: s.place.as_ref().map(|t| t.id.clone()), job: s.job.clone(), check: s.check.clone() })
            .collect::<Vec<_>>();
        lines.push(format!(
            "{}, the easiest to check first:\n{}",
            if p.ruled_out.is_empty() { "Usual suspects" } else { "Usual suspects that are left" },
            causes_text(&causes, &now.looks)
        ))
    } else if !p.ruled_out.is_empty() {
        lines.push("None of the usual suspects is left, so a shop should look at it.".into())
    }
    lines.join("\n").replace('\n', "\n   ")
}
fn label(r: &Reading) -> String {
    if r.unit == "λ" { format!("{} (1.00 is ideal)", r.name) } else { r.name.into() }
}
/// '0.5 V (0.1 to 0.8 V)'
fn reading_text(c: &CheckUp, r: &Reading, units: Units, with_range: bool) -> Option<String> {
    let reading = c.readings.get(r.id)?;
    let average = format_reading(r.id, reading.average, r.unit, units);
    if with_range {
        let range = format_range(r.id, reading.low, reading.high, r.unit, units);
        if range != average {
            return Some(format!("{average} ({range})"));
        }
    }
    Some(average)
}
/// A table with the newest check-up first. The first ranges columns also get the lowest and the highest.
fn over_time(all: &[Same<CheckUp>], units: Units, ranges: usize) -> String {
    let checks = &all[..all.len().min(MOST_COLUMNS)];
    let row = |name: &str, cells: Vec<String>| format!("| {name} | {} |", cells.join(" | "));
    let mut table = vec![
        row("Check-up", checks.iter().enumerate().map(|(i, c)| format!("{}: {}", i + 1, format_day(&c.at))).collect()),
        format!("|{}", " --- |".repeat(checks.len() + 1)),
        row(
            "Engine",
            checks
                .iter()
                .map(|c| {
                    let engine = match c.engine {
                        EngineState::Off => "off",
                        EngineState::Idling => "idling",
                        EngineState::Running => "running",
                        EngineState::Driving => "driving",
                        EngineState::OnAndOff => "on and off",
                        EngineState::Unknown => "unknown",
                    };
                    engine.to_owned()
                        + match c.warm {
                            None => "",
                            Some(true) => ", warm",
                            Some(false) => ", cold",
                        }
                })
                .collect(),
        ),
        row("Codes", checks.iter().map(|c| codes_cell(c)).collect()),
    ];
    for r in SHOWN.iter().filter(|r| checks.iter().any(|c| c.readings.contains_key(r.id))) {
        table.push(row(
            &label(r),
            checks.iter().enumerate().map(|(i, c)| reading_text(c, r, units, i < ranges).unwrap_or_else(|| "not reported".into())).collect(),
        ));
    }
    let mut parts = vec!["Averages of a few seconds. In brackets, the lowest and the highest where it moved.".into(), table.join("\n")];
    let left = all.len() - checks.len();
    if left > 0 {
        parts.push(format!("{left} older {} not in the table.", if left == 1 { "check-up is" } else { "check-ups are" }))
    }
    parts.join("\n\n")
}
fn codes_cell(c: &CheckUp) -> String {
    let codes = codes_of(c).into_iter().map(|(code, list)| format!("{code} ({})", list_name(list))).collect::<Vec<_>>();
    if !codes.is_empty() {
        codes.join(", ")
    } else if c.codes.stored.is_none() {
        "no answer".into()
    } else {
        "none".into()
    }
}

#[test]
fn only_codes_the_car_was_asked_for_before_can_be_new() {
    use crate::{
        js::Date,
        now::car_now,
        records::{CodeRecord, new_car},
    };
    let car = Same::new(new_car("2008 Pontiac Torrent", Some(Date(0))));
    let now = car_now(&car, &[], Units::Us, Some("2026-02-01")).expect("car");
    let older = Same::new(CheckUp { at: "2026-01-01T12:00:00Z".into(), ..Default::default() });
    let newer = older.with(|c| {
        c.at = "2026-02-01T12:00:00Z".into();
        c.codes.stored = Some(vec![CodeRecord { code: "P0171".into(), computer: "7E8".into(), ..Default::default() }]);
    });
    assert_eq!(engine_text(&newer), "The car didn’t report its engine speed.");
    let text = comparison_text(&newer, &older, &now, Units::Us);
    assert!(text.contains("Nothing changed enough to mention."));
    assert!(text.ends_with("| Codes | P0171 (stored) | no answer |"));
    let empty = older.with(|c| c.codes.stored = Some(vec![]));
    let text = comparison_text(&newer, &empty, &now, Units::Us);
    assert!(text.contains("P0171 (stored) is new:"));
    assert!(text.ends_with("| Codes | P0171 (stored) | none |"));
    let check = check_up_text(&newer, &now, Units::Us, false);
    assert!(check.contains("The car didn’t say if its warning light is on."));
    assert!(!check.contains("Readings (average"));
}

bridge! {
"carReport"=>|g|say(car_report(&g.get(0)?,g.get(1)?,&g.get::<Option<Options>>(2)?.unwrap_or_default())),
"checkUpText"=>|g|say(check_up_text(&g.get(0)?,&g.get(1)?,g.get(2)?,g.get::<Option<bool>>(3)?.unwrap_or(true))),
"engineText"=>|g|say(engine_text(&g.get(0)?)),
"comparisonText"=>|g|say(comparison_text(&g.get(0)?,&g.get(1)?,&g.get(2)?,g.get(3)?)),
}
