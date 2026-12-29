//! What each column of a table is about. Its heading says what it can be, and what stands below it has to fit.
use super::{
    table_blocks::{Line, Table},
    table_cars::{Rank, called_in, is_car_name},
    table_days::{day_of, day_of_serial, month_in},
    table_heads::{Field, Field::*, Head},
    table_numbers::{amount_of, distance_in, is_amount, volume_in},
    table_title::names_thing,
    table_work::{is_bare_deed, is_work, work_in},
};
use crate::js::{Num, num::number};
use crate::sort::InOrder;
use serde::{Deserialize, Serialize};
use std::ops::{Deref, DerefMut};
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Sheet {
    #[serde(flatten)]
    pub table: Table,
    /// One for each column. Those without a use are nothing.
    pub fields: Vec<Field>,
    /// What was spent has a minus, as in a checkbook.
    pub is_minus: Option<bool>,
}
impl Deref for Sheet {
    type Target = Table;
    fn deref(&self) -> &Table {
        &self.table
    }
}
impl DerefMut for Sheet {
    fn deref_mut(&mut self) -> &mut Table {
        &mut self.table
    }
}
impl Sheet {
    pub fn at(&self, field: Field) -> Option<usize> {
        self.fields.iter().position(|f| *f == field)
    }
    pub fn has(&self, field: Field) -> bool {
        self.fields.contains(&field)
    }
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Content {
    /// The share of lines that have something here.
    pub filled: f64,
    /// Shares of these cells. '1' is a number as well as a mark.
    pub days: f64,
    pub numbers: f64,
    pub money: f64,
    pub marks: f64,
    pub words: f64,
    /// How many of the words are about work.
    pub jobs: f64,
    /// How many of them name a job or a part of a car. 'Completed' doesn't.
    pub things: f64,
    /// Prices, and words that stand in for one: 'free', 'warranty', '$45 + tax'
    pub paid: f64,
    /// Shares of numbers such as '42.18'.
    pub cents: f64,
    /// Shares of numbers below zero.
    pub minus: f64,
    /// Hardly any of its cells has more than two words.
    pub is_short: bool,
    /// The number in the middle, if they were in order.
    pub middle: f64,
    /// The share of steps from line to line that go the way most of them go.
    pub steady: f64,
    /// One for each line that was looked at.
    #[serde(skip_deserializing)]
    pub values: Vec<Option<f64>>,
    /// The first few cells that aren't empty.
    pub some: Vec<String>,
}
/// So many lines are enough to know what a column is about.
const ENOUGH: usize = 300;
static PAID: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^\W*\d|^(?:free|no (?:charge|cost)|n\/?c|(?:under |in )?warranty|comp(?:ed|limentary)?|included|covered|gratis|goodwill|gift)\b", "i")
});
static MARK: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:x+|[✓✔☑✗✘☐]|yes|no|y|n|true|false|0|1|done|ok|full|partial|part|not full|half|top(?:ped)?(?: off)?|filled(?: up)?|f|p|ja|nein|s[ií]|não|nao|sim|tak|nie|oui|non)$",
        "i",
    )
});
pub fn content_of(lines: &[Line], column: usize, comma: bool) -> Content {
    let step = lines.len().div_ceil(ENOUGH).max(1);
    let cells: Vec<_> = lines.iter().step_by(step).map(|l| l.cell(column)).collect();
    let filled: Vec<_> = cells.iter().copied().filter(|c| !c.is_empty()).collect();
    let share = |is: fn(&str) -> bool| filled.iter().filter(|c| is(c)).count() as f64 / filled.len().max(1) as f64;
    let values: Vec<_> = cells.iter().map(|c| if is_amount(c) { amount_of(c, comma).map(|a| a.value) } else { None }).collect();
    // Apps write 0 where nobody has typed anything.
    let mut known: Vec<_> = values.iter().flatten().copied().filter(|&v| v != 0.).collect();
    let some: Vec<_> = filled.iter().take(40).map(|c| c.to_string()).collect();
    let mut jobs = 0;
    let mut things = 0;
    for c in &some {
        let named = !work_in(c).jobs.is_empty();
        jobs += usize::from(named || is_work(c));
        things += usize::from(named || names_thing(c));
    }
    let steps = known.windows(2).filter(|p| p[0] != p[1]).count();
    let up = known.windows(2).filter(|p| p[1] > p[0]).count();
    known.order_by(f64::total_cmp);
    Content {
        filled: filled.len() as f64 / cells.len().max(1) as f64,
        days: share(|c| day_of(c).is_some()),
        numbers: share(is_amount),
        money: share(|c| re!(r"\p{Sc}", "u").test(c) && is_amount(c)),
        marks: share(|c| MARK.test(c)),
        words: share(|c| re!(r"\p{L}{2}", "u").test(c) && !is_amount(c) && !MARK.test(c) && day_of(c).is_none()),
        jobs: jobs as f64 / some.len().max(1) as f64,
        things: things as f64 / some.len().max(1) as f64,
        paid: share(|c| PAID.test(c) && day_of(c).is_none()),
        cents: share(|c| re!(r"^\d[\d,]*\.\d\d$").test(c)),
        minus: known.iter().filter(|&&v| v < 0.).count() as f64 / known.len().max(1) as f64,
        is_short: share(|c| !re!(r"\S\s+\S+\s+\S").test(c)) >= 0.9,
        middle: known.get(known.len() >> 1).copied().unwrap_or_default(),
        steady: if steps < 2 { 1. } else { up.max(steps - up) as f64 / steps as f64 },
        values,
        some,
    }
}
/// 'March' or 'March 2024' above the lines of that month.
fn is_month(text: &str) -> bool {
    month_in(text).is_some() || day_of(text).is_some_and(|d| d.month.is_some() && d.year.is_some() && d.date.is_none() && d.pair.is_none())
}
fn numeric(c: &Content) -> bool {
    c.numbers >= 0.5
}
pub fn is_counter(c: &Content) -> bool {
    c.middle >= 1500. && c.steady >= 0.75
}
/// What has to stand below a heading. Fields that aren't here can have anything.
fn suits(field: Field, c: &Content) -> bool {
    match field {
        Day => c.days >= 0.5 || (c.middle > 20000. && c.middle < 60000. && c.values.iter().flatten().all(|&v| day_of_serial(&Num(v).to_string()).is_some())),
        Date => numeric(c) && c.values.iter().flatten().all(|v| (1.0..=31.).contains(v)),
        Until | Year => c.days >= 0.5,
        Odometer => numeric(c) && (c.middle >= 1000. || (c.middle >= 30. && c.steady >= 0.75)),
        Start | Share | Economy => numeric(c),
        Trip => numeric(c) && !is_counter(c),
        Volume => numeric(c) && c.money < 0.3 && c.middle < 1000.,
        Station => c.numbers < 0.5 && c.jobs < 0.3,
        Price => c.numbers >= 0.3,
        Cost => c.numbers >= 0.3 || c.paid >= 0.6,
        Full | Partial => c.marks >= 0.5 || c.words >= 0.5,
        Missed => c.marks >= 0.5,
        Status => c.marks >= 0.5 || (c.words >= 0.5 && c.things < 0.5),
        What => c.numbers < 0.8 && c.marks < 0.8,
        Notes => c.numbers < 0.9,
        Grade | Parts => c.money < 0.5,
        // Some fleets number their cars. Below 'Truck' and next to 'Civic' stands what each of them has cost.
        Car => c.numbers < 0.5 || (c.filled == 1. && c.money == 0. && c.cents == 0.),
        _ => true,
    }
}
/// A zero here says nothing.
const COUNTED: &[Field] = &[Odometer, Start, Trip, Volume, Price, Economy, Due, Every];
/// There can be several columns of these. Of the others, the first one counts and the rest are details.
const SHARED: &[Field] = &[Kind, Notes, Parts, Share, Due, Every, Job, Detail, Nothing];
pub fn sheet_of(table: Table, comma: bool) -> Sheet {
    let (heads, lines) = (&table.heads, &table.lines);
    // A year or the name of a car between the lines says nothing about the column it stands in.
    let whole: Vec<_> = lines.iter().filter(|l| l.cells.iter().filter(|c| !c.is_empty()).count() > 1).cloned().collect();
    let contents: Vec<_> = (0..heads.len()).map(|i| content_of(if whole.iter().any(|l| !l.cell(i).is_empty()) { &whole } else { lines }, i, comma)).collect();
    let monthly = heads.iter().any(|h| h.means.first() == Some(&Month))
        || lines.iter().any(|l| {
            let mut cells = l.cells.iter().filter(|c| !c.is_empty());
            cells.next().is_some_and(|c| cells.next().is_none() && is_month(c))
        });
    let fuel = about_fuel(&table);
    let cars = names_cars(&table, fuel);
    let day = heads.iter().any(|h| h.means.contains(&Day));
    // What the words of a heading mean next to the others.
    let meant = |field: Field, h: &Head, c: &Content| {
        // Fleets call each of their cars a unit.
        if h.words == "unit" && !c.some.iter().any(|s| distance_in(s).is_some() || volume_in(s).is_some()) {
            return Car;
        }
        // 'Day' next to 'Month' is only the number of the day.
        if field == Day && monthly && suits(Date, c) {
            return Date;
        }
        if !cars {
            return if matches!(field, Make | Model) { Detail } else { field };
        }
        if field == Year {
            return CarYear;
        }
        if h.words == "brand" && !day {
            return Make;
        }
        if h.words == "name" && (fuel || !day) { Car } else { field }
    };
    let mut wishes = vec![];
    for (i, h) in heads.iter().enumerate() {
        let c = &contents[i];
        if c.filled == 0.
            || (numbering(c) && !h.means.iter().any(|f| matches!(f, Day | Date | Month)))
            || (c.middle == 0. && c.numbers == 1. && h.means.iter().any(|f| COUNTED.contains(f)))
        {
            continue;
        }
        let named: Vec<_> = if measured(heads, &contents, i) {
            vec![Volume]
        } else if i > 0 && measured(heads, &contents, i - 1) {
            vec![VolumeUnit]
        } else {
            h.means
                .iter()
                .map(|&f| meant(f, h, c))
                .filter(|&f| suits(f, c) && (f != Volume || fuel || !re!("^(?:qty|quantity|volume)$").test(&h.words)))
                .collect()
        };
        let guessed_only = named.is_empty();
        let all = if guessed_only { guessed(h, c) } else { named };
        for (rank, f) in all.into_iter().chain([Detail]).enumerate() {
            let weight = if f == Detail {
                0.
            } else if guessed_only {
                3.
            } else {
                10.
            } - 2. * rank as f64
                + better(f, h, c);
            wishes.push((i, f, weight))
        }
    }
    let mut fields = vec![Nothing; heads.len()];
    let mut taken = vec![false; heads.len()];
    wishes.order_by(|a, b| b.2.total_cmp(&a.2).then(a.0.cmp(&b.0)));
    for (i, f, _) in wishes {
        if taken[i] || (fields.contains(&f) && !SHARED.contains(&f)) {
            continue;
        }
        fields[i] = f;
        taken[i] = true;
    }
    settle_fuel(&mut fields, &table, &contents);
    settle_work(&mut fields, &table, &contents);
    // Without any gas in it, a brand is that of a part, and with gas, a product is what kind it was.
    let is_minus = Some(fields.iter().position(|f| *f == Cost).is_some_and(|i| contents[i].minus > 0.5));
    let has_volume = fields.contains(&Volume);
    for (i, f) in fields.iter_mut().enumerate() {
        if *f == Station && !has_volume {
            *f = Parts
        } else if *f == Parts && has_volume && heads[i].means.contains(&Grade) {
            *f = Grade
        }
    }
    Sheet { table, fields, is_minus }
}
/// 'Model' is that of the car in an export, but in a list of tires or gadgets it is theirs.
fn names_cars(table: &Table, fuel: bool) -> bool {
    let heads = &table.heads;
    let at = |f| heads.iter().enumerate().filter_map(move |(i, h)| (h.means.first() == Some(&f)).then_some(i)).collect::<Vec<_>>();
    let (makes, models) = (at(Make), at(Model));
    if makes.is_empty() && models.is_empty() {
        return false;
    }
    if !heads.iter().any(|h| h.means.contains(&Day))
        && table.titles.iter().chain(heads.iter().map(|h| &h.words)).any(|w| re!(r"\b(?:vehicles?|cars?|garage|vin|plate|lic)\b", "i").test(w))
    {
        return true;
    }
    // Michelin has a Defender as well. Next to gas, a brand is only that of the gas.
    let columns: Vec<_> = makes.into_iter().chain((0..heads.len()).filter(|&i| heads[i].words == "brand" && !fuel)).chain(models).collect();
    let names: Vec<_> = table
        .lines
        .iter()
        .take(40)
        .map(|l| columns.iter().map(|&i| l.cell(i)).filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" "))
        .filter(|s| !s.is_empty())
        .collect();
    names.iter().filter(|n| is_car_name(n)).count() * 2 > names.len()
}
/// 1, 2, 3 and so on: 'Fill #'
fn numbering(c: &Content) -> bool {
    if c.some.len() <= 2 || c.filled != 1. {
        return false;
    }
    let first = number(&c.some[0]);
    let step = number(&c.some[1]) - first;
    step.abs() == 1. && c.some.iter().enumerate().all(|(i, s)| number(s) == first + i as f64 * step) && (c.some[0] == "1" || step < 0.)
}
/// 'Amount' next to a column that says 'gal' and 'kWh' is no money.
fn measured(heads: &[Head], contents: &[Content], i: usize) -> bool {
    re!("^(?:amount|qty|quantity|value|how much)$").test(&heads[i].words)
        && numeric(&contents[i])
        && heads.get(i + 1).is_some_and(|h| re!("^(?:units?|uom)$").test(&h.words))
        && contents[i + 1].some.iter().all(|s| volume_in(s).is_some())
}
/// 'Qty' can be anything as long as nothing else speaks of gas.
fn about_fuel(table: &Table) -> bool {
    table.titles.iter().chain(table.heads.iter().map(|h| &h.words)).chain(table.lines.iter().take(20).flat_map(|l| &l.cells)).any(|s| {
        re!(r"\b(?:fuel|gas|petrol|diesel|mpg|octane|gal(?:lon)?s?|lit(?:er|re)s?|station|tank|fill(?:ed)?(?:[- ]?ups?)?|refuel\w*|unleaded|100 ?km)\b", "i")
            .test(s)
    })
}
static QUESTION: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\?|^(?:how|what|who|when|where|why|which|did|do|is|was|are|any)\b", "i"));
static SIDES: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?:\W|\b(?:front|rear|left|right|both|all|driver|passenger|upper|lower|inner|outer|side|only|new|two|four|2|4|and|lf|rf|lr|rr)\b)+$",
        "i",
    )
});
/// What a column can be whose heading nobody understands, or that has none.
fn guessed(h: &Head, c: &Content) -> Vec<Field> {
    let (text, words) = (&h.text, &h.words);
    let named = !words.is_empty();
    let jobs = work_in(text).jobs;
    let job = named && (!jobs.is_empty() || (is_work(text) && !is_bare_deed(text) && !QUESTION.test(text)));
    if job && (c.marks >= 0.5 || (numeric(c) && c.middle < 1500.)) {
        return vec![Job];
    }
    if c.some.iter().all(|s| called_in(s).is_some_and(|v| matches!(v.is, Rank::Car | Rank::Kind))) {
        return vec![Car];
    }
    // A few words next to the table are a remark about their line.
    if !named && c.filled < 0.3 {
        return vec![Notes];
    }
    if c.days >= 0.6 && c.numbers < 0.6 {
        return vec![Day];
    }
    // The numbers of invoices rise as well.
    if numeric(c) {
        return if is_counter(c) {
            if re!(r"#|\b(?:id|code|zip|phone|serial|ref|account)\b").test(words) { vec![] } else { vec![Odometer] }
        } else if c.money >= 0.5 || (!named && c.cents >= 0.5) {
            vec![Cost]
        } else {
            vec![]
        };
    }
    // 'Mobil 1 5W-30' below 'Oil' is what was used, and 'front' below 'Brakes' says where.
    let used = |s: &str| !SIDES.test(s) && !is_work(s) && work_in(s).jobs.iter().all(|j| jobs.contains(j));
    if job && c.some.iter().filter(|s| used(s)).count() * 2 > c.some.len() {
        return vec![Parts];
    }
    if job && c.is_short {
        return vec![Job];
    }
    if c.jobs >= 0.3 || !named { vec![What, Notes] } else { vec![] }
}
/// Decides between two columns with the same meaning. Less than 1, because what the heading says counts more.
fn better(field: Field, h: &Head, c: &Content) -> f64 {
    let w = &h.words;
    match field {
        Cost => {
            if re!("total|grand").test(w) {
                0.5
            } else if re!("paid|cost").test(w) {
                0.2
            } else {
                0.
            }
        }
        Odometer => (if c.steady >= 0.75 { 0.4 } else { 0. }) + (if c.middle >= 1000. { 0.4 } else { 0. }),
        Day => {
            (if w == "date" {
                0.4
            } else if re!(r"complet|perform|servic|done|\bout\b|close|picked up").test(w) {
                0.5
            } else {
                0.
            }) + c.filled * 0.1
        }
        Shop => {
            if re!("shop|garage|dealer|vendor|station|provider|facility|center|source").test(w) {
                0.4
            } else if re!("city|address|location").test(w) {
                -0.4
            } else {
                0.
            }
        }
        What => c.jobs * 0.5 + c.filled * 0.1,
        _ => 0.,
    }
}
/// Whether one number times the other is the third in most lines that have all of them.
fn product(contents: &[Content], one: usize, other: usize, whole: usize) -> bool {
    let (mut right, mut all) = (0, 0);
    for (i, &total) in contents[whole].values.iter().enumerate() {
        let (Some(t), Some(a), Some(b)) = (total, contents[one].values.get(i).copied().flatten(), contents[other].values.get(i).copied().flatten()) else {
            continue;
        };
        if t == 0. || a == 0. || b == 0. {
            continue;
        }
        all += 1;
        // A price is often written without its last digit: 3.45 for 3.459.
        if (a * b - t).abs() <= 0.06_f64.max(t * 0.02) {
            right += 1
        }
    }
    all > 0 && right as f64 >= all as f64 * 0.6
}
/// The volume times its price is the cost. That tells which number is which where the headings leave it open.
fn settle_fuel(fields: &mut [Field], table: &Table, contents: &[Content]) {
    let heads = &table.heads;
    let at = |f| fields.iter().position(|x| *x == f);
    let (volume, price, cost) = (at(Volume), at(Price), at(Cost));
    let settled = matches!((volume,price,cost),(Some(v),Some(p),Some(c)) if product(contents,v,p,c));
    let fuel = table.is_bare || volume.is_some() || heads.iter().any(|h| matches!(h.means.first(), Some(Price | Economy)) || h.means.contains(&Volume));
    if fuel && !settled {
        let open: Vec<_> = (0..fields.len())
            .filter(|&i| {
                let means = &heads[i].means;
                let open = if fields[i] == Detail {
                    means.is_empty() || means.contains(&Volume) || means.contains(&Cost)
                } else {
                    matches!(fields[i], Volume | Price | Cost)
                };
                open && numeric(&contents[i])
            })
            .collect();
        let found = open.iter().find_map(|&a| {
            open.iter().filter(|&&b| a < b).find_map(|&b| open.iter().find(|&&t| a != t && b != t && product(contents, a, b, t)).map(|&t| (a, b, t)))
        });
        if let Some((one, other, whole)) = found
            && (!table.is_bare || contents[one].middle < 10. || contents[other].middle < 10.)
        {
            let says = |i: usize, f| heads[i].means.first() == Some(&f);
            let turned =
                says(one, Price) || says(other, Volume) || (!says(one, Volume) && !says(other, Price) && contents[one].middle < contents[other].middle);
            for i in open {
                fields[i] = Detail
            }
            fields[one] = if turned { Price } else { Volume };
            fields[other] = if turned { Volume } else { Price };
            fields[whole] = Cost
        } else if let (None, Some(c), Some(v)) = (price, cost, volume) {
            // Nobody fills up for less than ten dollars all the time.
            let middle = contents[c].middle;
            if middle > 0. && middle < 10. && contents[v].middle > 4. {
                fields[c] = Price
            }
        }
    }
    // 'Mileage' next to an odometer is how far a gallon goes.
    let at = |f| fields.iter().position(|x| *x == f);
    if let (Some(t), Some(v), None) = (at(Trip), at(Volume), at(Economy))
        && heads[t].means.contains(&Economy)
        && contents[t].middle < 3. * contents[v].middle
    {
        fields[t] = Economy
    }
}
/// The words about the work can stand under any heading.
fn settle_work(fields: &mut [Field], table: &Table, contents: &[Content]) {
    if fields.contains(&What) || fields.contains(&Volume) {
        return;
    }
    // In a list called 'Oil changes', notes are only notes, unless most of them tell of a job.
    let named = table.titles.iter().any(|s| !work_in(s).jobs.is_empty());
    let names_jobs = |c: &Content| c.some.iter().filter(|s| !work_in(s).jobs.is_empty()).count() * 2 > c.some.len();
    // 'Tire Barn' is where it was done.
    let tells = |c: &Content, f| {
        if named {
            c.filled >= 0.5 && names_jobs(c)
        } else if matches!(f, By | Shop) {
            names_jobs(c)
        } else {
            c.jobs >= 0.3
        }
    };
    // Next to a column for each job, notes are what they say.
    let mut likely = vec![];
    for f in [Kind, Notes, Parts, Detail, Grade, By, Shop] {
        for (i, h) in table.heads.iter().enumerate() {
            if fields[i] != f || contents[i].words < 0.5 {
                continue;
            }
            let beside = fields.contains(&Job) && re!("^(?:notes?|comments?|remarks?)$").test(&h.words);
            let not_done =
                !fields.contains(&Every) && re!(r"\b(?:declined|deferred|refused|postponed|suggested|recommend\w*|advised|not \w+)\b").test(&h.words);
            if !not_done && !beside && ((f == Kind && !named) || ((f != Parts || !h.means.is_empty()) && tells(&contents[i], f))) {
                likely.push(i)
            }
        }
    }
    if let Some(i) = likely.into_iter().min_by(|&a, &b| contents[b].jobs.total_cmp(&contents[a].jobs)) {
        fields[i] = What
    }
}
bridge! {
    "contentOf" => |given| {
        let mut out = say(content_of(&given.get::<Vec<Line>>(0)?, given.get(1)?, given.get(2)?))?;
        if let Some(values)=out["values"].as_array_mut() { for v in values.iter_mut().filter(|v|v.is_null()) { *v = or_undefined(None::<()>)? } }
        Ok(out)
    },
    "isCounter" => |given| say(is_counter(&given.get(0)?)),
    "sheetOf" => |given| say(sheet_of(given.get(0)?, given.get(1)?)),
}
