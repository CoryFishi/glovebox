use crate::{
    codes::describe_code,
    format::{Units, format_day, format_reading},
    js::{Num, num::number},
    readings::{Notable, SHOWN},
    records::{CheckUp, CodeList, EngineState},
    same::Same,
    words::lower,
};
use CodeList::*;
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
/// Most serious first.
const LISTS: [CodeList; 3] = [Stored, Pending, Permanent];
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct CodeNow {
    pub code: String,
    pub meaning: String,
    /// The most serious list it is on.
    pub state: CodeList,
    /// When it was first seen, going back through check-ups that all had it.
    pub since: String,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Finding {
    pub text: String,
    /// Needs attention, as opposed to being good to know.
    pub look: bool,
}
/// What a rule of thumb can notice. There is a story for each, so the names stay as they are.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Rule {
    Lean,
    Rich,
    Overheating,
    Overcharging,
    NotCharging,
    LowBattery,
    LostCodes,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Noticed {
    pub rule: Rule,
    pub text: String,
    /// What gave it away, such as '244 °F'.
    pub value: String,
    /// The side of the engine, if it is about one.
    pub bank: Option<f64>,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Change {
    pub id: String,
    pub before: f64,
    pub now: f64,
    /// The check-up the change is measured from.
    pub from: Same<CheckUp>,
    /// How many check-ups in a row it has moved the same way, this one included.
    pub steps: usize,
}
pub fn codes_of(check_up: &CheckUp) -> IndexMap<String, CodeList> {
    let mut found = IndexMap::new();
    for list in LISTS {
        for record in check_up.codes.list(list).unwrap_or_default() {
            found.entry(record.code.clone()).or_insert(list);
        }
    }
    found
}
/// Permanent codes came with model year 2010, so an older car that stays silent about them hides nothing.
const FIRST_WITH_PERMANENT: f64 = 2010.;
/// The kinds of codes the car should have told about but didn't. There may be some.
pub fn untold(check_up: &CheckUp) -> Vec<CodeList> {
    let year = re!(r"(?:^|-)((?:19|20)\d\d)(?:-|$)").exec(&check_up.car).map_or(FIRST_WITH_PERMANENT, |m| number(m.or(1)));
    LISTS.into_iter().filter(|&list| check_up.codes.list(list).is_none() && (list != Permanent || year >= FIRST_WITH_PERMANENT)).collect()
}
/// Earlier is newest first, here and everywhere below.
pub fn codes_now(check_up: &CheckUp, earlier: &[Same<CheckUp>]) -> Vec<CodeNow> {
    codes_of(check_up)
        .into_iter()
        .map(|(code, state)| {
            let mut since = &check_up.at;
            for before in earlier {
                if !codes_of(before).contains_key(&code) {
                    break;
                }
                since = &before.at;
            }
            CodeNow { meaning: describe_code(&code), code, state, since: since.clone() }
        })
        .collect()
}
/// Readings only compare if the engine was doing the same thing. A cold engine
/// or a driving one gives different numbers without anything being wrong.
pub fn alike(a: &CheckUp, b: &CheckUp) -> bool {
    a.engine == b.engine && a.warm == b.warm
}
/// The readings that moved enough to mention. A slow creep counts as one change
/// from where it began, so it can't hide by staying small each time.
pub fn changes_of(check_up: &CheckUp, earlier: &[Same<CheckUp>]) -> Vec<Change> {
    let comparable: Vec<_> = earlier.iter().filter(|before| alike(before, check_up)).collect();
    let mut changes = Vec::new();
    for reading in SHOWN.iter() {
        let id = reading.id;
        let (Some(now), Some(notable)) = (check_up.readings.get(id).map(|r| r.average), reading.notable) else { continue };
        let limit = |before: f64| match notable {
            Notable::By { by } => by,
            Notable::Percent { percent, at_least } => at_least.max(before.abs() * percent / 100.),
        };
        let mut start = None;
        let mut steps = 1;
        let mut last = now;
        let mut direction = 0.;
        for &from in &comparable {
            let Some(before) = from.readings.get(id).map(|r| r.average) else { continue };
            let step = last - before;
            if direction == 0. && step != 0. {
                direction = step.signum()
            }
            // A small step back is scatter. A larger one means the creep began here.
            if step * direction < -limit(before) / 4. {
                break;
            }
            steps += 1;
            start = Some((before, from));
            last = before;
        }
        if let Some((before, from)) = start
            && (now - before).abs() >= limit(before)
        {
            changes.push(Change { id: id.into(), before, now, from: from.clone(), steps })
        }
    }
    changes
}
/// Counters that only go down when somebody clears the codes or the battery was off.
const SINCE_CLEAR: [&str; 3] = ["warmups_since_clear", "distance_since_clear", "time_since_clear"];
fn was_cleared(check_up: &CheckUp, before: &CheckUp) -> bool {
    let dropped = SINCE_CLEAR.iter().any(|&id| before.readings.get(id).zip(check_up.readings.get(id)).is_some_and(|(then, now)| now.average < then.average));
    let restarted = before.self_tests.iter().flatten().filter(|(name, done)| **done && check_up.self_tests.as_ref().and_then(|t| t.get(*name)) == Some(&false));
    dropped || restarted.take(2).count() > 1
}
/// Everything that stands out besides the codes: first what needs attention, then what changed.
pub fn findings_of(check_up: &CheckUp, earlier: &[Same<CheckUp>], units: Units) -> Vec<Finding> {
    let mut found: Vec<_> = rules_of_thumb(check_up, units).into_iter().map(|n| Finding { text: n.text, look: true }).collect();
    let mut add = |text| found.push(Finding { text, look: false });
    let previous = earlier.first();
    if let Some(prev) = previous {
        let day = format_day(&prev.at);
        if let (Some(now), Some(then)) = (check_up.warning_light, prev.warning_light)
            && now != then
        {
            add(format!("The warning light has {} since {day}.", if now { "come on" } else { "gone off" }))
        }
        let now = codes_of(check_up);
        for (code, list) in codes_of(prev) {
            if !now.contains_key(&code) && check_up.codes.list(list).is_some() {
                add(format!("{code} is gone. It was there on {day}."))
            }
        }
        if was_cleared(check_up, prev) {
            add(format!("Since {day}, the codes were cleared or the battery was disconnected."))
        }
    }
    for Change { id, before, now, from, steps } in changes_of(check_up, earlier) {
        let (name, unit) = SHOWN.iter().find(|r| r.id == id).map_or((id.as_str(), ""), |r| (r.name, r.unit));
        let trend = if steps > 2 { format!(", {} over {steps} check-ups", if now > before { "rising" } else { "falling" }) } else { String::new() };
        add(format!(
            "{name} went from {} on {} to {}{trend}.",
            format_reading(&id, before, unit, units),
            format_day(&from.at),
            format_reading(&id, now, unit, units)
        ))
    }
    if previous.is_some() && !earlier.iter().any(|before| alike(before, check_up)) {
        add("In the earlier check-ups the engine wasn’t doing the same as now, so the readings can’t be compared yet.".into())
    }
    if let Some(prev) = previous
        && !prev.software.is_empty()
        && !check_up.software.is_empty()
        && prev.software.join(",") != check_up.software.join(",")
    {
        add(format!("The software in the car’s computers has changed since {}. A shop may have updated it.", format_day(&prev.at)))
    }
    let unfinished: Vec<_> = check_up.self_tests.iter().flatten().filter(|(_, done)| !**done).map(|(name, _)| lower(name)).collect();
    if !unfinished.is_empty() {
        add(format!("The car still has to finish some self-tests: {}. Until then, a fault there may not show up.", unfinished.join(", ")))
    }
    found
}
#[derive(Serialize)]
pub struct Limits {
    pub trim: f64,
    pub coolant: f64,
    pub charging: f64,
    pub overcharging: f64,
    pub resting: f64,
}
/// Where the rules of thumb begin, in %, °C and V. The page draws the usual ranges from the same numbers.
pub const LIMITS: Limits = Limits { trim: 10., coolant: 115., charging: 12.2, overcharging: 15.3, resting: 12. };
pub fn rules_of_thumb(check_up: &CheckUp, units: Units) -> Vec<Noticed> {
    use Rule::*;
    let mut noticed = Vec::new();
    let mut add = |rule, value: &str, text, bank| noticed.push(Noticed { rule, text, value: value.into(), bank });
    let average = |id: &str| check_up.readings.get(id).map(|r| r.average);
    let engine_off = check_up.engine == EngineState::Off;
    for bank in [1., 2.] {
        let Some(long) = average(&format!("long_trim_{bank}")) else { continue };
        if engine_off {
            continue;
        }
        let total = long + average(&format!("short_trim_{bank}")).unwrap_or(0.);
        if total.abs() <= LIMITS.trim {
            continue;
        }
        let cause = if total > 0. { "extra air is getting in, too little fuel arrives" } else { "too much fuel arrives, too little air gets in" };
        let shown = format_reading("_trim_", total, "%", units);
        add(
            if total > 0. { Lean } else { Rich },
            &shown,
            format!("The engine corrects its fuel by {shown} on bank {bank}. Beyond about {}%, usually {cause} or a sensor is off.", LIMITS.trim),
            Some(bank),
        )
    }
    if let Some(coolant) = average("coolant")
        && coolant > LIMITS.coolant
    {
        let shown = format_reading("coolant", coolant, "°C", units);
        add(Overheating, &shown, format!("The coolant is at {shown}, which is too hot. Switch the car off and let it cool down."), None)
    }
    if let Some(volts) = average("voltage").or_else(|| average("plug_voltage"))
        && check_up.engine != EngineState::Unknown
    {
        let shown = format_reading("voltage", volts, "V", units);
        if volts > LIMITS.overcharging {
            add(Overcharging, &shown, format!("The 12-volt system is at {shown}, more than its battery should get."), None)
        } else if engine_off && volts < LIMITS.resting {
            add(LowBattery, &shown, format!("The 12-volt battery is low: {shown} with the engine off."), None)
        } else if !engine_off && volts < LIMITS.charging {
            add(NotCharging, &shown, format!("The 12-volt system is at {shown} with the engine on, so the battery may not be charging."), None)
        }
    }
    if let (Some(read), Some(count)) = (check_up.codes.stored.as_ref().map(Vec::len), check_up.code_count)
        && count > read as f64
    {
        let count = Num(count);
        add(
            LostCodes,
            &format!("{read} of {count}"),
            format!("The car says it has {count} stored codes, but {read} could be read. Run the check-up again."),
            None,
        )
    }
    noticed
}
pub fn headline_of(check_up: &CheckUp, earlier: &[Same<CheckUp>], units: Units) -> Finding {
    let lists = codes_of(check_up);
    let count = |list| lists.values().filter(|&&l| l == list).count();
    let codes = |list, name: &str| format!("{} {name} {}", count(list), if count(list) == 1 { "code" } else { "codes" });
    let light = check_up.warning_light;
    let look = |text| Finding { text, look: true };
    if count(Stored) > 0 {
        return look(codes(Stored, "stored") + if light == Some(true) { ", warning light on" } else { "" });
    }
    if light == Some(true) {
        return look(
            if check_up.codes.stored.is_none() { "Warning light on, but the car didn’t say why" } else { "Warning light on, but no stored code" }.into(),
        );
    }
    if count(Pending) > 0 {
        return look(codes(Pending, "pending") + if light.is_none() { "" } else { ", no warning light yet" });
    }
    if count(Permanent) > 0 {
        return look("Cleared, but not yet confirmed as fixed".into());
    }
    if check_up.codes.stored.is_none() {
        return look("The car didn’t say if it has codes".into());
    }
    if findings_of(check_up, earlier, units).iter().any(|f| f.look) {
        return look("No codes, but something needs a look".into());
    }
    let moved = changes_of(check_up, earlier).len();
    let text = match moved {
        0 => "No codes, nothing unusual".into(),
        1 => "No codes, but one reading has moved".into(),
        _ => format!("No codes, but {moved} readings have moved"),
    };
    Finding { text, look: false }
}
bridge! {
"codesOf"=>|g|say_map(codes_of(&g.get(0)?)),
"untold"=>|g|say(untold(&g.get(0)?)),
"codesNow"=>|g|say(codes_now(&g.get(0)?,&g.get::<Vec<_>>(1)?)),
"alike"=>|g|say(alike(&g.get(0)?,&g.get(1)?)),
"changesOf"=>|g|say(changes_of(&g.get(0)?,&g.get::<Vec<_>>(1)?)),
"findingsOf"=>|g|say(findings_of(&g.get(0)?,&g.get::<Vec<_>>(1)?,g.get(2)?)),
"LIMITS"=>|_g|say(LIMITS),
"rulesOfThumb"=>|g|say(rules_of_thumb(&g.get(0)?,g.get(1)?)),
"headlineOf"=>|g|say(headline_of(&g.get(0)?,&g.get::<Vec<_>>(1)?,g.get(2)?)),
}
