use glovebox_core::{
    car::Standard,
    checkup::{AbortSignal, CheckUpOptions, Stage, run_check_up},
    elm::{CarError, Link, Trouble},
    frames::to_hex,
    guard::is_read_only,
    pretend::{
        Frozen, Lists, PretendCar, PretendLink,
        Value::{Steady, Swing},
        pretend_link,
    },
    records::{CheckUp, CodeRecord, EngineState, parse_record},
};
use pollster::block_on;
use std::{
    cell::{Cell, RefCell},
    collections::HashMap,
    future::pending,
};
/// A healthy, warm, idling car to change as a test needs.
fn some_car() -> PretendCar {
    PretendCar {
        protocol: "6".into(),
        standard: Standard::Classic,
        vin: "PRETENDCAR0001234".into(),
        software: vec!["PRETEND-ENGINE-1".into()],
        light: false,
        codes: Lists::default(),
        tests: [7, 0x65, 0],
        volts: 14.,
        values: HashMap::from([
            (5, Steady(90.)),
            (6, Steady(0.)),
            (7, Steady(2.)),
            (12, Steady(700.)),
            (13, Steady(0.)),
            (16, Steady(4.)),
            (0x30, Steady(40.)),
            (0x31, Steady(900.)),
            (0x42, Steady(14.1)),
        ]),
        freeze_frame: None,
    }
}
fn faulty() -> PretendCar {
    PretendCar {
        light: true,
        codes: Lists {
            stored: ["P0171", "P0420", "P0300", "U0101"].map(String::from).into(),
            pending: ["P0171", "P0455"].map(String::from).into(),
            permanent: vec!["P0171".into()],
        },
        ..some_car()
    }
}
fn newer(car: PretendCar) -> PretendCar {
    PretendCar { protocol: "7".into(), standard: Standard::Newer, ..car }
}
fn older(car: PretendCar) -> PretendCar {
    PretendCar { protocol: "1".into(), ..car }
}
fn options<'a>() -> CheckUpOptions<'a> {
    CheckUpOptions { car: "my-car", pretend: true, watch: Some(0.), ..Default::default() }
}
fn check(link: &impl Link) -> Result<CheckUp, CarError> {
    block_on(run_check_up(link, options()))
}
fn check_car(car: PretendCar) -> CheckUp {
    check(&pretend_link(car, 0)).unwrap()
}
fn codes(list: &Option<Vec<CodeRecord>>) -> Option<Vec<String>> {
    list.as_ref().map(|l| l.iter().map(|r| format!("{} {}", r.code, r.computer)).collect())
}
fn expected(items: &[&str]) -> Option<Vec<String>> {
    Some(items.iter().map(|s| s.to_string()).collect())
}
/// Changes what the adapter replies on its way back. None swallows the reply.
struct Tamper<F> {
    link: PretendLink,
    change: RefCell<F>,
    command: RefCell<String>,
    sent: RefCell<Vec<String>>,
    waits: RefCell<Vec<u64>>,
    closed: Cell<bool>,
}
fn tamper<F: FnMut(String, &str) -> Option<String>>(car: PretendCar, change: F) -> Tamper<F> {
    Tamper {
        link: pretend_link(car, 0),
        change: RefCell::new(change),
        command: RefCell::default(),
        sent: RefCell::default(),
        waits: RefCell::default(),
        closed: Cell::new(false),
    }
}
impl<F: FnMut(String, &str) -> Option<String>> Link for Tamper<F> {
    async fn write(&self, text: &str) -> Result<(), String> {
        *self.command.borrow_mut() = text.trim().into();
        self.sent.borrow_mut().push(text.into());
        self.link.write(text).await
    }
    async fn receive(&self) -> Option<String> {
        let mut reply = String::new();
        loop {
            reply.push_str(&self.link.receive().await?);
            if reply.contains('>') {
                break;
            }
        }
        let changed = (self.change.borrow_mut())(reply, &self.command.borrow());
        match changed {
            Some(s) if s == "<unplug>" => {
                self.close().await.unwrap();
                None
            }
            None => pending().await,
            other => other,
        }
    }
    async fn wait(&self, ms: u64) {
        self.waits.borrow_mut().push(ms);
        self.link.wait(ms).await
    }
    fn now(&self) -> i64 {
        self.link.now()
    }
    async fn close(&self) -> Result<(), String> {
        self.closed.set(true);
        self.link.close().await
    }
}
#[test]
fn classic_short_addresses() {
    let frame = Frozen { code: "P0171".into(), values: HashMap::from([(5, Steady(88.)), (7, Steady(16.4)), (12, Steady(702.))]) };
    let c = check_car(PretendCar { freeze_frame: Some(frame), ..faulty() });
    assert_eq!((&*c.protocol, c.standard, &*c.adapter), ("6", Standard::Classic, "ELM327 V1.5"));
    assert_eq!(codes(&c.codes.stored), expected(&["P0171 7E8", "P0420 7E8", "P0300 7E8", "U0101 7E8"]));
    assert_eq!(codes(&c.codes.pending), expected(&["P0171 7E8", "P0455 7E8"]));
    assert_eq!(codes(&c.codes.permanent), expected(&["P0171 7E8"]));
    assert_eq!((c.warning_light, c.code_count), (Some(true), Some(4.)));
    assert_eq!(
        serde_json::to_value(&c.freeze_frame).unwrap(),
        serde_json::json!({"code":"P0171","readings":{"long_trim_1":16.406,"coolant":88.0,"rpm":702.0}})
    );
    assert_eq!((c.engine, c.warm), (EngineState::Idling, Some(true)));
    assert_eq!(c.readings["rpm"].average, 700.);
    assert_eq!(c.readings["plug_voltage"].average, 14.);
    assert_eq!(c.software, ["PRETEND-ENGINE-1"]);
    assert_eq!(c.vin_end.as_deref(), Some("1234"));
}
#[test]
fn newer_long_addresses() {
    let mut car = newer(faulty());
    car.values.extend([(0x5b, Steady(57.)), (0xa6, Steady(12345.6))]);
    let c = check_car(car);
    assert_eq!((&*c.protocol, c.standard), ("7", Standard::Newer));
    assert_eq!(codes(&c.codes.stored), expected(&["P0171 10", "P0420 10", "P0300 10", "U0101 10"]));
    assert_eq!(codes(&c.codes.pending), expected(&["P0171 10", "P0455 10"]));
    assert_eq!(codes(&c.codes.permanent), expected(&["P0171 10"]));
    assert_eq!((c.warning_light, c.code_count, c.vin_end.as_deref()), (Some(true), Some(4.), Some("1234")));
    assert_eq!(c.readings["odometer"].average, 12345.6);
    assert_eq!(c.readings["rpm"].average, 700.);
    assert_eq!(c.software, ["PRETEND-ENGINE-1"]);
}
#[test]
fn older_search() {
    let c = check_car(older(PretendCar { codes: Lists { stored: vec!["P0171".into(), "P0174".into()], ..Default::default() }, ..faulty() }));
    assert_eq!((&*c.protocol, c.standard), ("1", Standard::Classic));
    // Older computers stay silent if they have no pending codes. Permanent ones didn't exist yet.
    assert_eq!(codes(&c.codes.stored), expected(&["P0171 10", "P0174 10"]));
    assert_eq!(codes(&c.codes.pending), expected(&[]));
    assert!(c.codes.permanent.is_none());
    assert_eq!(c.vin_end.as_deref(), Some("1234"));
    assert_eq!(c.software, ["PRETEND-ENGINE-1"]);
}
#[test]
fn newer_failure_type() {
    let link = tamper(newer(some_car()), |reply, cmd| {
        Some(if cmd == "19423308FF" {
            "18 DA F1 10 10 10 59 42 33 FF E0 04\r18 DA F1 10 21 20 01 71 00 08 40 04\r18 DA F1 10 22 20 2F 08 00 00 00 00\r\r>".into()
        } else {
            reply
        })
    });
    assert_eq!(codes(&check(&link).unwrap().codes.stored), expected(&["P0171 10", "P0420-2F 10"]));
}
#[test]
fn strict_computer() {
    let link = tamper(newer(faulty()), |reply, cmd| Some(if cmd.ends_with("FF") { "18 DA F1 10 03 7F 19 31 00 00 00 00\r\r>".into() } else { reply }));
    assert_eq!(codes(&check(&link).unwrap().codes.pending), expected(&["P0171 10", "P0455 10"]));
}
#[test]
fn no_answer_stays_null() {
    let link = tamper(faulty(), |reply, cmd| Some(if matches!(cmd, "03" | "0A") { "NO DATA\r\r>".into() } else { reply }));
    let c = check(&link).unwrap();
    assert_eq!(codes(&c.codes.stored), None);
    assert_eq!(codes(&c.codes.pending), expected(&["P0171 7E8", "P0455 7E8"]));
    assert_eq!(codes(&c.codes.permanent), None);
    let json = serde_json::to_value(c).unwrap();
    assert!(json["codes"]["stored"].is_null() && json["codes"]["permanent"].is_null());
}
#[test]
fn healthy_lists_are_empty() {
    let c = check_car(some_car());
    for list in [&c.codes.stored, &c.codes.pending, &c.codes.permanent] {
        assert_eq!(codes(list), expected(&[]))
    }
    assert!(c.freeze_frame.is_none());
}
#[test]
fn garbled_and_unfinished_replies() {
    let mut tries = HashMap::<String, usize>::new();
    let link = tamper(faulty(), |reply, cmd| {
        let count = tries.entry(cmd.into()).or_default();
        *count += 1;
        Some(match (cmd, *count) {
            ("03", 1) => reply.replacen("01 71", "0~ 71", 1),
            ("03", 2) => "7E8 10 0A 43 04 01 71 04 20\r\r>".into(),
            ("010C", 1) => "7E8 03 7F 01 78 00 00 00 00\r\r>".into(),
            _ => reply,
        })
    });
    let c = check(&link).unwrap();
    assert_eq!(*link.waits.borrow(), [250, 250, 250]);
    drop(link);
    assert_eq!(tries["03"], 3);
    assert_eq!(c.codes.stored.unwrap().len(), 4);
    assert_eq!(c.readings["rpm"].average, 700.);
}
#[test]
fn engine_states() {
    for (rpm, speed, coolant, engine, warm) in [
        (Steady(0.), 0., 20., EngineState::Off, false),
        (Steady(2500.), 0., 90., EngineState::Running, true),
        (Steady(2500.), 60., 90., EngineState::Driving, true),
        (Swing(300., 900.), 0., 90., EngineState::OnAndOff, true),
    ] {
        let mut car = some_car();
        car.values.extend([(12, rpm), (13, Steady(speed)), (5, Steady(coolant))]);
        let c = check_car(car);
        assert_eq!((c.engine, c.warm), (engine, Some(warm)));
    }
}
#[test]
fn no_full_vin_saved_or_logged() {
    for car in [some_car(), newer(some_car()), older(some_car())] {
        let saved = serde_json::to_string(&check_car(car)).unwrap().replace(' ', "");
        assert!(saved.contains("\"vinEnd\":\"1234\""));
        for part in ["PRETENDCAR0001234", "CAR0", "0001234"] {
            let hex = part.bytes().map(to_hex).collect::<String>();
            assert!(!saved.contains(part) && !saved.contains(&hex), "{part}")
        }
    }
}
#[test]
fn read_only_and_valid() {
    for mut car in [faulty(), newer(faulty()), older(faulty())] {
        car.codes.stored = vec!["P0171".into()];
        let link = tamper(car, |s, _| Some(s));
        let c = check(&link).unwrap();
        let sent: Vec<_> = c.log.iter().filter_map(|s| s.strip_prefix("> ")).collect();
        assert!(sent.len() > 20);
        assert!(sent.iter().all(|s| is_read_only(s)));
        assert!(link.sent.borrow().iter().all(|s| is_read_only(s.trim_end_matches('\r'))));
        let json = serde_json::to_value(&c).unwrap();
        let parsed = parse_record(json.clone()).unwrap();
        assert_eq!(serde_json::to_value(parsed).unwrap(), json);
    }
}
#[test]
fn progress_in_order() {
    let mut seen = vec![];
    let mut last = 0.;
    block_on(run_check_up(
        &pretend_link(some_car(), 0),
        CheckUpOptions {
            on_progress: Some(&mut |stage, part| {
                if seen.last() != Some(&stage) {
                    seen.push(stage);
                    last = 0.
                }
                assert!(part >= last && part <= 1.);
                last = part;
            }),
            ..options()
        },
    ))
    .unwrap();
    assert_eq!(seen, [Stage::Adapter, Stage::Car, Stage::Codes, Stage::Readings]);
}
#[test]
fn no_car() {
    let link = tamper(some_car(), |s, cmd| Some(if cmd.starts_with("AT") { s } else { "SEARCHING...\rUNABLE TO CONNECT\r\r>".into() }));
    assert_eq!(check(&link).unwrap_err().trouble, Trouble::NoCar);
}
#[test]
fn ignition_switched_off() {
    let mut off = false;
    let link = tamper(some_car(), |s, cmd| {
        off |= cmd == "0A";
        Some(if off && !cmd.starts_with("AT") { "NO DATA\r\r>".into() } else { s })
    });
    assert_eq!(check(&link).unwrap_err().trouble, Trouble::NoCar);
}
#[test]
fn connection_drops() {
    let link = tamper(some_car(), |s, cmd| Some(if cmd == "07" { "<unplug>".into() } else { s }));
    let e = check(&link).unwrap_err();
    assert_eq!(e.trouble, Trouble::Disconnected);
    assert!(e.log.iter().any(|s| s == "> 03"));
}
#[test]
fn cancelling_closes() {
    let stop = AbortSignal::default();
    let link = tamper(some_car(), |s, cmd| {
        if cmd == "03" {
            stop.abort()
        }
        Some(s)
    });
    let err = block_on(run_check_up(&link, CheckUpOptions { signal: Some(&stop), ..options() })).unwrap_err();
    assert_eq!(err.trouble, Trouble::Cancelled);
    assert!(link.closed.get());
    assert!(!link.sent.borrow().iter().any(|s| s == "07\r"));
}
#[test]
fn adapter_never_replies() {
    let link = tamper(some_car(), |_, _| None);
    assert_eq!(check(&link).unwrap_err().trouble, Trouble::Silent);
    assert_eq!(*link.waits.borrow(), [5000, 1000, 5000, 1000]);
}

#[test]
fn cancellation_during_a_pending_reply() {
    use std::{
        future::Future,
        pin::pin,
        task::{Context, Waker},
    };
    let stop = AbortSignal::default();
    let link = pretend_link(some_car(), 5).with_wait(|_| pending());
    let mut run = pin!(run_check_up(&link, CheckUpOptions { signal: Some(&stop), ..options() }));
    assert!(run.as_mut().poll(&mut Context::from_waker(Waker::noop())).is_pending());
    stop.abort();
    assert_eq!(block_on(run).unwrap_err().trouble, Trouble::Cancelled);
    assert!(!link.is_open());
}
