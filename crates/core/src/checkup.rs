use crate::sort::InOrder;
use crate::{
    car::{Car, Standard},
    codes::to_code,
    elm::{CarError, Elm, Link, Trouble},
    frames::{Answer, to_hex},
    js::{Date, num, text},
    readings::{PLUG_VOLTAGE, READINGS, Readiness, decode_readiness, decode_reading},
    records::{CheckUp, CodeList, CodeRecord, Codes, EngineState, FreezeFrame, Sampled, new_entry},
};
use indexmap::{IndexMap, IndexSet};
use serde::{Deserialize, Serialize};
use std::{
    cell::Cell,
    collections::{BTreeSet, HashSet},
    future::{Future, poll_fn},
    pin::pin,
    task::{Poll, Waker},
};
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Stage {
    Adapter,
    Car,
    Codes,
    Readings,
}
#[derive(Default)]
pub struct AbortSignal {
    aborted: Cell<bool>,
    listener: Cell<Option<Waker>>,
}
impl AbortSignal {
    pub fn abort(&self) {
        self.aborted.set(true);
        if let Some(w) = self.listener.take() {
            w.wake()
        }
    }
    pub fn aborted(&self) -> bool {
        self.aborted.get()
    }
}
#[derive(Default)]
pub struct CheckUpOptions<'a> {
    pub car: &'a str,
    pub pretend: bool,
    /// Part runs from 0 to 1 within a stage.
    pub on_progress: Option<&'a mut dyn FnMut(Stage, f64)>,
    pub signal: Option<&'a AbortSignal>,
    pub at: Option<Date>,
    /// How long to watch the live readings, in milliseconds.
    pub watch: Option<f64>,
}
const FEWEST_ROUNDS: usize = 3;
const MOST_ROUNDS: usize = 8;
const WARM: f64 = 75.;
const MOVING: f64 = 3.;
const FASTEST_IDLE: f64 = 1300.;
/// Tells which oxygen sensors the voltages 14 to 1B belong to. Without it they can't be named.
const SENSOR_LAYOUT: u8 = 0x13;
/// Reads everything once and gives back the record to keep. Sends nothing that changes the car.
pub async fn run_check_up(link: &impl Link, options: CheckUpOptions<'_>) -> Result<CheckUp, CarError> {
    let mut elm = Elm::new(link);
    let result = if let Some(signal) = options.signal {
        elm.cancelled = Some(&signal.aborted);
        let mut run = pin!(run(&mut elm, options));
        let result = poll_fn(|cx| {
            if signal.aborted() {
                return Poll::Ready(Err(CarError::new(Trouble::Cancelled)));
            }
            signal.listener.set(Some(cx.waker().clone()));
            let next = run.as_mut().poll(cx);
            if signal.aborted() { Poll::Ready(Err(CarError::new(Trouble::Cancelled))) } else { next }
        })
        .await;
        signal.listener.set(None);
        result
    } else {
        run(&mut elm, options).await
    };
    match result {
        Ok(mut check_up) => {
            check_up.log = elm.log;
            Ok(check_up)
        }
        Err(mut error) => {
            let _ = link.close().await;
            error.log = elm.log;
            Err(error)
        }
    }
}
async fn run(elm: &mut Elm<'_, impl Link>, mut options: CheckUpOptions<'_>) -> Result<CheckUp, CarError> {
    let mut progress = |stage, part| {
        if let Some(f) = options.on_progress.as_mut() {
            f(stage, part)
        }
    };
    progress(Stage::Adapter, 0.);
    let mut car = Car::open(elm).await?;
    progress(Stage::Car, 0.);
    car.find().await?;
    let vin_end = read_vin_end(&mut car).await?;
    let software = read_software(&mut car).await?;
    progress(Stage::Codes, 0.);
    let status = read_status(&mut car).await?;
    let stored = read_codes(&mut car, CodeList::Stored).await?;
    let pending = read_codes(&mut car, CodeList::Pending).await?;
    let permanent = read_codes(&mut car, CodeList::Permanent).await?;
    progress(Stage::Codes, 0.5);
    let freeze_frame =
        if [&stored, &pending].into_iter().any(|list| list.as_ref().is_some_and(|l| !l.is_empty())) { read_freeze_frame(&mut car).await? } else { None };
    let samples = watch_readings(&mut car, options.watch.unwrap_or(15_000.), |part| progress(Stage::Readings, part)).await?;
    car.close().await?;
    let at = options.at.unwrap_or_else(Date::now);
    let readings: IndexMap<String, Sampled> = samples
        .iter()
        .map(|(&id, v)| {
            (
                id.to_string(),
                Sampled {
                    average: round(mean(v)),
                    low: round(v.iter().copied().fold(f64::INFINITY, f64::min)),
                    high: round(v.iter().copied().fold(f64::NEG_INFINITY, f64::max)),
                    ..Default::default()
                },
            )
        })
        .collect();
    let warm = readings.get("coolant").map(|r| r.average >= WARM);
    Ok(new_entry(
        options.car,
        CheckUp {
            pretend: options.pretend,
            vin_end,
            adapter: car.adapter,
            protocol: car.protocol,
            standard: car.standard,
            software,
            warning_light: status.as_ref().map(|s| s.light),
            code_count: status.as_ref().map(|s| s.count),
            codes: Codes { stored, pending, permanent, ..Default::default() },
            freeze_frame,
            self_tests: status.map(|s| s.tests),
            engine: engine_state(samples.get("rpm").map_or(&[], Vec::as_slice), samples.get("speed").map_or(&[], Vec::as_slice)),
            warm,
            readings,
            ..Default::default()
        },
        Some(at),
    ))
}
async fn read_status(car: &mut Car<'_, '_, impl Link>) -> Result<Option<Readiness>, CarError> {
    let all = car.read_all(1).await?;
    Ok(all.iter().filter_map(|a| decode_readiness(&a.data)).reduce(|mut total, status| {
        total.light |= status.light;
        total.count += status.count;
        for (name, done) in status.tests {
            *total.tests.entry(name).or_insert(true) &= done
        }
        total
    }))
}
/// None if the car didn't answer, which must never be mistaken for "no codes".
async fn read_codes(car: &mut Car<'_, '_, impl Link>, list: CodeList) -> Result<Option<Vec<CodeRecord>>, CarError> {
    use CodeList::*;
    // All fault classes first. A strict computer may only accept class 1, the emissions ones.
    let (classic, newer): (&str, &[&str]) = match list {
        Stored => ("03", &["19423308FF", "1942330802"]),
        Pending => ("07", &["19423304FF", "1942330402"]),
        Permanent => ("0A", &["195533"]),
    };
    let mut answers = vec![];
    if car.standard == Standard::Classic {
        answers = car.ask_with(classic, 6000, false).await?;
        // Before CAN, a computer without codes was allowed to stay silent.
        if answers.is_empty() {
            return Ok((!car.is_can() && list != Permanent).then(Vec::new));
        }
    } else {
        for question in newer {
            answers = car.ask_with(question, 6000, false).await?;
            if !answers.is_empty() {
                break;
            }
        }
        if answers.is_empty() {
            return Ok(None);
        }
    }
    let mut found = IndexSet::new();
    for Answer { computer, data } in answers {
        let names = if car.standard == Standard::Newer {
            newer_codes(&data, list)
        } else {
            classic_codes(if car.is_can() { data.get(1..).unwrap_or_default() } else { &data })
        };
        for code in names {
            found.insert((computer.clone(), code));
        }
    }
    Ok(Some(found.into_iter().map(|(computer, code)| CodeRecord { code, computer, ..Default::default() }).collect()))
}
fn classic_codes(data: &[u8]) -> Vec<String> {
    data.as_chunks::<2>().0.iter().filter(|p| **p != [0, 0]).map(|p| to_code(p[0], p[1])).collect()
}
/// The newer standard sends a short header, then each code with a third byte
/// for the kind of failure and one for its status. In the stored and pending
/// lists a severity byte comes before each code.
fn newer_codes(data: &[u8], list: CodeList) -> Vec<String> {
    let (header, size, start) = if list == CodeList::Permanent { (3, 4, 0) } else { (4, 5, 1) };
    let has_failure_type = matches!(data.get(header - 1), Some(0 | 4));
    let mut codes = vec![];
    for chunk in data.get(header..).unwrap_or_default().chunks_exact(size) {
        let (high, low, failure) = (chunk[start], chunk[start + 1], chunk[start + 2]);
        if high == 0 && low == 0 {
            continue;
        }
        let mut code = to_code(high, low);
        if has_failure_type && failure != 0 {
            code.push('-');
            code.push_str(&to_hex(failure))
        }
        codes.push(code)
    }
    codes
}
async fn read_freeze_frame(car: &mut Car<'_, '_, impl Link>) -> Result<Option<FreezeFrame>, CarError> {
    // The newer standard keeps one per code, in a form Glovebox can't read yet.
    if car.standard == Standard::Newer {
        return Ok(None);
    }
    let engine = car.engine().to_string();
    let of_engine = |answers: Vec<Answer>| answers.into_iter().find(|a| a.computer == engine).map(|a| a.data);
    let code = of_engine(car.ask("020200").await?).unwrap_or_default();
    let [high, low] = [0, 1].map(|i| code.get(i).copied().unwrap_or_default());
    if high == 0 && low == 0 {
        return Ok(None);
    }
    let mut readings = IndexMap::new();
    for reading in READINGS {
        let Some(pid) = reading.pid else { continue };
        if reading.once == Some(true) || reading.swings == Some(true) || !car.offers(pid) {
            continue;
        }
        let data = of_engine(car.ask(&format!("02{}00", to_hex(pid))).await?);
        if let Some(v) = decode_reading(reading, data.as_deref()) {
            readings.insert(reading.id.into(), round(v));
        }
    }
    Ok(Some(FreezeFrame { code: to_code(high, low), readings, ..Default::default() }))
}
type Samples = IndexMap<&'static str, Vec<f64>>;
async fn watch_readings(car: &mut Car<'_, '_, impl Link>, watch: f64, mut on_part: impl FnMut(f64)) -> Result<Samples, CarError> {
    let mut samples = Samples::new();
    let mut taken = HashSet::new();
    let wanted: Vec<_> = READINGS
        .iter()
        .filter_map(|r| {
            let pid = r.pid?;
            if !car.offers(pid) || taken.contains(r.id) {
                return None;
            }
            if r.swings == Some(true) && !car.offers(SENSOR_LAYOUT) {
                return None;
            }
            taken.insert(r.id);
            Some((r, pid))
        })
        .collect();
    let link = car.elm.link;
    let start = link.now();
    let time_part = || (link.now() - start) as f64 / watch.max(1.);
    for round in 0..MOST_ROUNDS {
        if round >= FEWEST_ROUNDS && time_part() >= 1. {
            break;
        }
        let now: Vec<_> = wanted.iter().copied().filter(|(r, _)| round == 0 || r.once != Some(true)).collect();
        for (index, &(reading, pid)) in now.iter().enumerate() {
            let rounds = round as f64 + index as f64 / now.len() as f64;
            on_part((rounds / MOST_ROUNDS as f64).max(time_part().min(rounds / FEWEST_ROUNDS as f64)).min(1.));
            if let Some(v) = decode_reading(reading, car.read(pid).await?.as_deref()).filter(|v| v.is_finite()) {
                samples.entry(reading.id).or_default().push(v)
            }
        }
        if samples.is_empty() {
            return Err(CarError::new(Trouble::NoCar));
        }
        let volts = car.elm.send("ATRV").await?;
        if let Some(v) =
            volts.first().and_then(|s| re!(r"^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?").exec(s)).map(|m| num::number(m.all())).filter(|v| v.is_finite())
        {
            samples.entry(PLUG_VOLTAGE.id).or_default().push(v)
        }
        car.elm.quiet = true;
    }
    car.elm.quiet = false;
    Ok(samples)
}
fn engine_state(rpm: &[f64], speed: &[f64]) -> EngineState {
    if rpm.is_empty() {
        return EngineState::Unknown;
    }
    if speed.iter().any(|&v| v > MOVING) {
        return EngineState::Driving;
    }
    let turning = rpm.iter().filter(|&&v| v > 0.).count();
    if turning == 0 {
        return EngineState::Off;
    }
    // Hybrids start and stop their engine by themselves.
    if turning < rpm.len() {
        return EngineState::OnAndOff;
    }
    if mean(rpm) <= FASTEST_IDLE { EngineState::Idling } else { EngineState::Running }
}
async fn read_vin_end(car: &mut Car<'_, '_, impl Link>) -> Result<Option<String>, CarError> {
    let texts = texts_of(car.standard, car.info(2, true).await?);
    let vin = texts.get(car.engine()).or_else(|| texts.values().next()).map_or("", String::as_str);
    let vin = re!(r"[^A-Z0-9]", "g").replace(vin, "");
    Ok(vin.get(13..17).map(str::to_string))
}
async fn read_software(car: &mut Car<'_, '_, impl Link>) -> Result<Vec<String>, CarError> {
    let mut found = BTreeSet::new();
    for value in texts_of(car.standard, car.info(4, false).await?).values() {
        // Up to 16 characters each, filled up with zeros.
        for part in re!(r"[^ -~]+").split(value) {
            for number in re!(r".{1,16}", "g").matches(part) {
                let number = text::trim(number);
                if text::len(number) >= 4 {
                    found.insert(number.into());
                }
            }
        }
    }
    Ok(found.into_iter().collect())
}
/// What each computer said, as text. Classic answers start with a counter, and before CAN they come in numbered pieces.
fn texts_of(standard: Standard, answers: Vec<Answer>) -> IndexMap<String, String> {
    let mut pieces: IndexMap<String, Vec<Vec<u8>>> = IndexMap::new();
    for a in answers {
        pieces.entry(a.computer).or_default().push(a.data)
    }
    let counter = usize::from(standard == Standard::Classic);
    pieces
        .into_iter()
        .map(|(computer, mut parts)| {
            if counter != 0 {
                parts.order_by_key(|a| a.first().copied().unwrap_or_default())
            }
            (computer, parts.into_iter().flat_map(|data| data.into_iter().skip(counter)).map(char::from).collect())
        })
        .collect()
}
fn mean(values: &[f64]) -> f64 {
    values.iter().sum::<f64>() / values.len() as f64
}
fn round(value: f64) -> f64 {
    num::round(value * 1000.) / 1000.
}
bridge! {}
