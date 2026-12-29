//! What the owners of the two pretend cars wrote down. It tells the same story as their check-ups.
use crate::{
    days::{add_days, day_of},
    js::{Date, num::round},
    records::{Asked, Buy, DoneBy, Due, Entry, Fuel, HowOver, Money, NoticedEntry, Over, Plan, Todo, Use, Work, Writer, new_entry, new_note},
};
/// Writes entries as their owner did, that many days ago.
struct Pen<'a> {
    car: &'a str,
    now: Date,
    today: String,
    /// The odometer is in kilometers.
    odometer: fn(i32) -> f64,
}
impl<'a> Pen<'a> {
    fn new(car: &'a str, now: Date, odometer: fn(i32) -> f64) -> Self {
        Self { car, now, today: day_of(now), odometer }
    }
    /// The day that many days ago, or still to come if it is negative.
    fn day(&self, ago: i32) -> String {
        add_days(&self.today, -f64::from(ago))
    }
    fn moment(&self, ago: i32, hour: u8) -> Date {
        Date::parse(&format!("{}T{hour:02}:05:00", self.day(ago))).unwrap_or(self.now)
    }
    fn log(&self, ago: i32, entry: impl Into<Entry>) -> Entry {
        let on = self.day(ago);
        let odometer = Some(round((self.odometer)(ago)));
        let at = Some(self.moment(ago, 19));
        macro_rules! logged {
            ($one:expr) => {{
                let mut filled = (*$one).clone();
                filled.by = Writer::Owner;
                filled.on = on;
                filled.odometer = odometer;
                new_entry(self.car, filled, at).into()
            }};
        }
        match entry.into() {
            Entry::Work(w) => logged!(w),
            Entry::Noticed(n) => logged!(n),
            Entry::Asked(a) => logged!(a),
            Entry::Fuel(f) => logged!(f),
            _ => unreachable!("only work, symptoms, requests and fuel have these fields"),
        }
    }
    fn note(&self, ago: i32, text: &str) -> Entry {
        new_note(self.car, text, Writer::Owner, Some(self.moment(ago, 20))).into()
    }
    fn todo(&self, ago: i32, filled: Todo) -> Entry {
        new_entry(self.car, Todo { by: Writer::Owner, ..filled }, Some(self.moment(ago, 21))).into()
    }
    fn plan(&self, ago: i32, filled: Plan) -> Entry {
        new_entry(self.car, filled, Some(self.moment(ago, 12))).into()
    }
}
fn dollars(amount: f64) -> Option<Money> {
    Some(Money::new(amount, "USD"))
}
fn garage(jobs: &[&str]) -> Work {
    Work { done_by: Some(DoneBy::Shop), shop: Some("Corner Garage".into()), ..mine(jobs) }
}
fn mine(jobs: &[&str]) -> Work {
    Work { done_by: Some(DoneBy::Owner), jobs: jobs.iter().map(|s| s.to_string()).collect(), ..Default::default() }
}
fn fuel(liters: f64, cost: f64) -> Fuel {
    Fuel { liters, full: true, cost: dollars(cost), ..Default::default() }
}
/// 25 miles a day, and at 116,800 today.
fn torrent_km(ago: i32) -> f64 {
    187_970. - 40. * f64::from(ago)
}
/// The air filter was changed 121 days ago, and the hose never went back on properly. Since then it hisses and drinks.
pub fn torrent_log(car: &str, now: Date) -> Vec<Entry> {
    let pen = Pen::new(car, now, torrent_km);
    let squeal = pen.log(
        566,
        NoticedEntry {
            symptom: Some("brake-squeal".into()),
            text: Some("Mostly in the morning.".into()),
            over: Some(Over { on: pen.day(549), how: HowOver::Fixed, ..Default::default() }),
            ..Default::default()
        },
    );
    let fixed = squeal.id().to_string();
    let tanks = [11.3, 11.1, 11.4, 11.2, 11.5, 11.6, 11.9, 12.2, 12.8, 13.1, 13.4];
    let mut entries = vec![
        pen.plan(150, Plan { engine: Some("3.4".into()), use_: Some(Use::Normal), ..Default::default() }),
        pen.log(1570, Work { parts: Some("ACDelco 75-6YR".into()), cost: dollars(189.), ..mine(&["battery"]) }),
        pen.log(950, Work { cost: dollars(318.), ..garage(&["coolant", "transmission-fluid"]) }),
        pen.log(
            731,
            Work {
                parts: Some("ACDelco 41-101".into()),
                cost: dollars(64.5),
                text: Some("The three at the back took the whole afternoon.".into()),
                ..mine(&["spark-plugs"])
            },
        ),
        squeal,
        pen.log(549, Work { cost: dollars(287.), fixes: Some(vec![fixed]), ..garage(&["front-pads", "brake-fluid", "exhaust-check"]) }),
        pen.log(
            372,
            Work {
                cost: dollars(124.),
                text: Some("They say the rear pads have about a third left.".into()),
                ..garage(&["oil", "tire-rotation", "brake-check", "cabin-filter", "chassis-check", "cooling-check", "seat-belts", "hinges"])
            },
        ),
        pen.log(246, mine(&["underbody"])),
        pen.log(201, Work { text: Some("12.6 V in the morning.".into()), ..mine(&["battery-check"]) }),
        pen.log(188, Work { parts: Some("Mobil 1 5W-30, filter PF47".into()), cost: dollars(41.2), ..mine(&["oil", "tire-rotation", "brake-check"]) }),
        pen.log(
            121,
            Work {
                parts: Some("ACDelco A1627C".into()),
                cost: dollars(17.9),
                text: Some("Had to pull the intake hose off to get at it.".into()),
                ..mine(&["air-filter"])
            },
        ),
        pen.log(62, Work { cost: dollars(34.), ..mine(&["wipers"]) }),
        pen.log(16, mine(&["look-over"])),
        pen.log(24, NoticedEntry { symptom: Some("hood-hiss".into()), text: Some("At idle, gone when I give it gas.".into()), ..Default::default() }),
        pen.log(9, Asked { codes: vec!["oil".into()], ..Default::default() }),
        pen.note(33, "The lock of the rear left door freezes below 20 °F. Lock spray helps."),
        pen.todo(
            40,
            Todo {
                text: "Renew the registration".into(),
                job: Some("registration".into()),
                due: Some(Due { on: Some(pen.day(-25)), ..Default::default() }),
                ..Default::default()
            },
        ),
        // The car asked for oil, so the oil and the filter went on the list. The store was out of the filter.
        pen.todo(
            8,
            Todo {
                text: "Buy engine oil (4.0 qt of SAE 5W-30 that meets GM6094M)".into(),
                job: Some("oil".into()),
                buy: Some(Buy { supply: Some("engine-oil".into()), fits: Some("SAE 5W-30 that meets GM6094M".into()), ..Default::default() }),
                done: Some(pen.day(5)),
                ..Default::default()
            },
        ),
        pen.todo(
            7,
            Todo {
                text: "Buy oil filter (ACDelco PF47)".into(),
                job: Some("oil".into()),
                buy: Some(Buy { supply: Some("oil-filter".into()), fits: Some("ACDelco PF47".into()), ..Default::default() }),
                ..Default::default()
            },
        ),
        pen.todo(6, Todo { text: "Buy shop towels".into(), buy: Some(Buy::default()), ..Default::default() }),
        // Twelve days and 480 km each. The tank is full at the start, which is worth an entry too.
        pen.log(134, fuel(51.7, 43.1)),
    ];
    entries.extend(
        tanks
            .into_iter()
            .enumerate()
            .map(|(i, used)| pen.log(122 - i as i32 * 12, fuel(round(48. * used) / 10., round(used * 4.8 * (84. + (i % 3) as f64 * 2.)) / 100.))),
    );
    entries
}
/// As its check-ups read it, and evenly in between.
fn civic_km(ago: i32) -> f64 {
    let known = [(104, 12), (83, 1210), (39, 3870), (6, 5410), (0, 5690)];
    let next = known.iter().position(|&(days, _)| days <= ago).unwrap_or_default().max(1);
    let (from, start) = known[next - 1];
    let (to, end) = known[next];
    f64::from(start) + f64::from(from - ago) / f64::from(from - to) * f64::from(end - start)
}
/// New, looked after, and with nothing to do but drive.
pub fn civic_log(car: &str, now: Date) -> Vec<Entry> {
    let pen = Pen::new(car, now, civic_km);
    let tanks = [5.1, 4.9, 4.7, 4.8, 5., 5.2];
    let fill = |used: f64, ago: i32| round((civic_km(ago) - civic_km(ago + 12)) * used / 10.) / 10.;
    let mut entries = vec![
        pen.plan(103, Plan { since: Some(pen.day(104)), use_: Some(Use::Normal), ..Default::default() }),
        pen.log(
            20,
            Work {
                shop: Some("Honda dealer".into()),
                text: Some("First service. They also updated the software.".into()),
                ..garage(&["oil", "tire-rotation", "software"])
            },
        ),
        pen.log(12, mine(&["look-over"])),
        pen.note(97, "The second key is in the kitchen drawer."),
        pen.todo(18, Todo { text: "Ask the dealer about all-weather floor mats".into(), ..Default::default() }),
        pen.log(88, fuel(30.1, 25.6)),
    ];
    // Every twelve days, in liters for 100 km.
    entries.extend(tanks.into_iter().enumerate().map(|(i, used)| {
        let ago = 76 - i as i32 * 12;
        let liters = fill(used, ago);
        pen.log(ago, fuel(liters, round(liters * 85.) / 100.))
    }));
    entries
}
bridge! {"torrentLog"=>|g|say(torrent_log(&g.get::<String>(0)?,g.get(1)?)),"civicLog"=>|g|say(civic_log(&g.get::<String>(0)?,g.get(1)?)),}
