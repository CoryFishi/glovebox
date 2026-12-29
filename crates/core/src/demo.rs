//! Two made-up histories for trying Glovebox without an adapter. They run
//! through the same code as a real check-up.
use crate::{
    checkup::{CheckUpOptions, run_check_up},
    days::{add_days, day_of},
    demo_logs::{civic_log, torrent_log},
    elm::CarError,
    js::Date,
    looks::guess_looks,
    pretend::{
        Frozen, Lists, PretendCar, PretendLink,
        Value::{Steady, Swing},
        Values, pretend_link,
    },
    records::{Entry, GloveboxRecord, Standard, car_id, new_car},
};
struct Story {
    name: &'static str,
    paint: &'static str,
    visits: Vec<(i32, u8, PretendCar)>,
    log: fn(&str, Date) -> Vec<Entry>,
}
/// An intake hose that wasn't put back properly after a new air filter, getting worse.
fn torrent(leak: f64, values: &[(u8, f64)]) -> PretendCar {
    let mut car = PretendCar {
        protocol: "6".into(),
        standard: Standard::Classic,
        vin: "PRETENDCAR0001234".into(),
        software: vec!["PRETEND-ENGINE-1".into(), "PRETEND-GEARS-1".into()],
        light: false,
        codes: Lists::default(),
        tests: [7, 0x65, 0],
        volts: 13.9,
        freeze_frame: None,
        values: Values::from([
            (0x04, Swing(22. + leak * 3., 1.)),
            (0x05, Swing(92., 1.)),
            (0x06, Swing(0.8 + leak * 2., 2.5)),
            (0x07, Steady(1.6 + leak * 15.6)),
            (0x0b, Swing(33. + leak * 7., 1.)),
            (0x0c, Swing(655. + leak * 30., 10. + leak * 40.)),
            (0x0d, Steady(0.)),
            (0x0e, Swing(17. - leak * 3., 2.)),
            (0x0f, Steady(31.)),
            (0x10, Swing(4.3 - leak * 1.2, 0.1)),
            (0x11, Steady(15.7)),
            (0x13, Steady(3.)),
            (0x14, Swing(0.45, 0.35)),
            (0x15, Swing(0.66, 0.05)),
            (0x1f, Steady(940.)),
            (0x33, Steady(98.)),
            (0x42, Swing(14.1, 0.1)),
        ]),
    };
    car.values.extend(values.iter().map(|&(pid, v)| (pid, Steady(v))));
    car
}
fn civic(values: &[(u8, f64)]) -> PretendCar {
    let mut car = PretendCar {
        protocol: "7".into(),
        standard: Standard::Newer,
        vin: "PRETENDCAR0005678".into(),
        software: vec!["PRETEND-HYBRID-1".into()],
        light: false,
        codes: Lists::default(),
        tests: [7, 0xe5, 0],
        volts: 14.2,
        freeze_frame: None,
        values: Values::from([
            (0x04, Swing(58., 2.)),
            (0x05, Swing(86., 1.)),
            (0x06, Swing(0.4, 1.5)),
            (0x07, Steady(-0.8)),
            (0x0b, Swing(71., 2.)),
            (0x0c, Swing(1180., 15.)),
            (0x0d, Steady(0.)),
            (0x0e, Swing(21., 2.)),
            (0x0f, Steady(24.)),
            (0x10, Swing(11.6, 0.3)),
            (0x11, Steady(24.)),
            (0x1f, Steady(610.)),
            (0x23, Swing(9800., 150.)),
            (0x33, Steady(99.)),
            (0x34, Swing(1., 0.01)),
            (0x3c, Swing(540., 4.)),
            (0x42, Swing(14.3, 0.05)),
            (0x44, Steady(1.)),
            (0x5b, Swing(57., 1.)),
            (0x5c, Steady(88.)),
        ]),
    };
    car.values.extend(values.iter().map(|&(pid, v)| (pid, Steady(v))));
    car
}
fn stories() -> [Story; 2] {
    let lean = Lists { stored: vec!["P0171".into()], pending: vec!["P0171".into()], permanent: vec![] };
    [
        Story {
            name: "2008 Pontiac Torrent",
            paint: "#8d1b1f",
            visits: vec![
                (148, 17, torrent(0., &[(0x21, 0.), (0x2f, 62.), (0x30, 96.), (0x31, 3120.), (0x46, 27.)])),
                (97, 10, torrent(0.3, &[(0x21, 0.), (0x2f, 34.), (0x30, 158.), (0x31, 5010.), (0x46, 21.)])),
                (
                    45,
                    18,
                    PretendCar {
                        codes: Lists { stored: vec![], ..lean.clone() },
                        ..torrent(0.6, &[(0x21, 0.), (0x2f, 71.), (0x30, 221.), (0x31, 7090.), (0x46, 12.)])
                    },
                ),
                (
                    4,
                    9,
                    PretendCar {
                        light: true,
                        codes: lean,
                        freeze_frame: Some(Frozen {
                            code: "P0171".into(),
                            values: Values::from([
                                (0x04, Steady(24.)),
                                (0x05, Steady(89.)),
                                (0x06, Steady(7.8)),
                                (0x07, Steady(16.4)),
                                (0x0b, Steady(39.)),
                                (0x0c, Steady(702.)),
                                (0x0d, Steady(0.)),
                                (0x0e, Steady(14.)),
                                (0x0f, Steady(18.)),
                                (0x10, Steady(3.2)),
                                (0x11, Steady(15.7)),
                            ]),
                        }),
                        ..torrent(1., &[(0x21, 38.), (0x2f, 48.), (0x30, 255.), (0x31, 8890.), (0x46, 3.)])
                    },
                ),
            ],
            log: torrent_log,
        },
        Story {
            name: "2026 Honda Civic Hybrid",
            paint: "#b4b8bb",
            visits: vec![
                (83, 12, civic(&[(0x0c, 0.), (0x04, 0.), (0x0b, 99.), (0x10, 0.), (0x2f, 90.), (0x30, 41.), (0x31, 1190.), (0x46, 22.), (0xa6, 1210.)])),
                (39, 16, civic(&[(0x2f, 55.), (0x30, 118.), (0x31, 3850.), (0x46, 11.), (0xa6, 3870.)])),
                (
                    6,
                    11,
                    PretendCar {
                        software: vec!["PRETEND-HYBRID-2".into()],
                        ..civic(&[(0x07, -1.6), (0x2f, 78.), (0x30, 163.), (0x31, 5390.), (0x46, 4.), (0xa6, 5410.)])
                    },
                ),
            ],
            log: civic_log,
        },
    ]
}
pub async fn demo_records(now: Option<Date>) -> Result<Vec<GloveboxRecord>, CarError> {
    let now = now.unwrap_or_else(Date::now);
    let today = day_of(now);
    let day = |ago: i32, hour: u8| Date::parse(&format!("{}T{hour:02}:20:00", add_days(&today, -f64::from(ago)))).unwrap_or(now);
    let mut records = vec![];
    for Story { name, paint, visits, log } in stories() {
        let id = car_id(name);
        let mut car = new_car(name, Some(day(160, 12)));
        let mut looks = guess_looks(name);
        looks.paint = paint.into();
        car.looks = Some(looks.into());
        car.pretend = Some(true);
        records.push(GloveboxRecord::Car(car.into()));
        for (ago, hour, car) in visits {
            let options = CheckUpOptions { car: &id, pretend: true, at: Some(day(ago, hour)), watch: Some(0.), ..Default::default() };
            records.push(run_check_up(&pretend_link(car, 0), options).await?.into())
        }
        records.extend(log(&id, now).into_iter().map(GloveboxRecord::Entry))
    }
    Ok(records)
}
/// The car as it was at its last visit, slow enough to watch.
pub fn demo_link(id: &str) -> Result<PretendLink, String> {
    let mut stories = stories();
    let index = stories.iter().position(|s| car_id(s.name) == id).unwrap_or_default();
    let (_, _, car) = stories[index].visits.pop().ok_or_else(|| format!("There is no pretend car called \"{id}\"."))?;
    Ok(pretend_link(car, 45))
}
// Nothing in these visits waits for a timer or for a real adapter.
fn immediately(now: Option<Date>) -> Result<Vec<GloveboxRecord>, String> {
    use std::{
        future::Future,
        pin::pin,
        task::{Context, Poll, Waker},
    };
    match pin!(demo_records(now)).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(result) => result.map_err(|e| e.message),
        Poll::Pending => Err(CarError::new(crate::elm::Trouble::Silent).message),
    }
}
bridge! {
    "demoRecords" => |g| say(immediately(g.get(0)?)?),
}
