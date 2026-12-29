use super::paper::About;
use crate::{
    format::Units,
    js::{
        Caps, Date, Num, Re,
        num::number,
        text::{len, slice, trim},
    },
};
use serde::{Deserialize, Serialize};
use serde_with::skip_serializing_none;
use std::{collections::HashMap, sync::LazyLock};

/// A day as somebody wrote it. What it leaves open, only the days around it can tell.
#[skip_serializing_none]
#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Day {
    pub year: Option<f64>,
    pub month: Option<f64>,
    pub date: Option<f64>,
    /// '3/4/2024': one of them is the month.
    pub pair: Option<[f64; 2]>,
    /// '3/19' and 'Mar 19' can also mean March 2019.
    pub is_short: Option<bool>,
    /// Its words say more than the day that is left of them: 'spring 2019', 'about 3/2024'.
    pub is_vague: Option<bool>,
}
const MONTHS: [&str; 12] = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
fn month_of(name: &str) -> f64 {
    MONTHS.iter().position(|m| m.eq_ignore_ascii_case(slice(name, 0, Some(3)))).map_or(0., |i| (i + 1) as f64)
}
/// '24' is 2024 and '98' is 1998.
fn year_of(year: Option<&str>, short: Option<&str>) -> Option<f64> {
    year.map(number).or_else(|| short.map(number).map(|n| n + if n > 60. { 1900. } else { 2000. }))
}
const FORMS: &[&str] = &[
    // 2024-03-14, 2024/3
    r"((?:19|20)\d\d) ?([-/.]) ?(\d{1,2})(?: ?\2 ?(\d{1,2}))?",
    // 3/14/2024, 14.3.24, 3/??/2024
    r"(\d{1,2}) ?([-/.]) ?(\d{1,2}|\?+|x+) ?\2 ?(?:((?:19|20)\d\d)|['’]?(\d\d))",
    // 3/2024
    r"(\d{1,2}) ?[-/.] ?((?:19|20)\d\d)",
    // March 14, 2024
    r"(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?[- ]?(\d{1,2})(?:st|nd|rd|th)?(?:, ?|[- ]| ?(?=['’]))(?:((?:19|20)\d\d)|['’]?(\d\d))",
    // Mar 14-16, 2024
    r"(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.? ?\d{1,2} ?[-–&] ?(\d{1,2})(?:st|nd|rd|th)?,? ((?:19|20)\d\d)",
    // 14 March 2024
    r"(\d{1,2})(?:st|nd|rd|th)?[-. ]{0,2}(?:of )?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?,?[-. ]?(?:((?:19|20)\d\d)|['’]?(\d\d))",
    // March 2024, Mar '24, Mar-24
    r"(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?,?(?:[-/ ]? ?(?:of )?((?:19|20)\d\d)| ?['’](\d\d)|-(\d\d))",
    // March 14
    r"(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.? ?(\d{1,2})(?:st|nd|rd|th)?",
    // 14 March
    r"(\d{1,2})(?:st|nd|rd|th)?[-. ]{0,2}(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?",
    // 3/14
    r"(\d{1,2}) ?[-/] ?(\d{1,2})",
    // 14.3.
    r"(\d{1,2})\. ?(\d{1,2})\.",
    // spring of 2019, summer '19
    r"(?:spring|summer|fall|autumn|winter|q[1-4]|before|after|since|christmas|xmas|new year['’]?s(?: day| eve)?|easter|memorial day|labor day|halloween|thanksgiving)[- ](?:of )?(?:((?:19|20)\d\d)|['’](\d\d))(?:[-/]\d\d(?:\d\d)?)?",
    r"((?:19|20)\d\d)",
];
fn read(form: usize, found: &Caps<'_>) -> Day {
    let n = |i| found.get(i).map(number);
    let num = |i| number(found.or(i));
    let year = |i, j| year_of(found.get(i), found.get(j));
    let month = |i| Some(month_of(found.or(i)));
    match form {
        0 => Day { year: n(1), month: n(3), date: n(4), ..Day::default() },
        1 if !re!(r"\d").test(found.or(3)) => Day { month: n(1), year: year(4, 5), is_vague: Some(true), ..Day::default() },
        1 => Day { pair: Some([num(1), num(3)]), year: year(4, 5), ..Day::default() },
        2 => Day { month: n(1), year: n(2), ..Day::default() },
        3 => Day { month: month(1), date: n(2), year: year(3, 4), ..Day::default() },
        4 => Day { month: month(1), date: n(2), year: n(3), is_vague: Some(true), ..Day::default() },
        5 => Day { month: month(2), date: n(1), year: year(3, 4), ..Day::default() },
        6 => Day { month: month(1), year: year(2, 3).or_else(|| year(2, 4)), ..Day::default() },
        7 => Day { month: month(1), date: n(2), is_short: Some(true), ..Day::default() },
        8 => Day { month: month(2), date: n(1), ..Day::default() },
        9 => Day { pair: Some([num(1), num(2)]), is_short: Some(true), ..Day::default() },
        10 => Day { month: n(2), date: n(1), ..Day::default() },
        11 => Day { year: year(1, 2), is_vague: Some(true), ..Day::default() },
        _ => Day { year: n(1), ..Day::default() },
    }
}
static WHOLE: LazyLock<Vec<Re>> = LazyLock::new(|| FORMS.iter().map(|form| Re::new(format!("^(?:{form})$"), "i")).collect());
/// In the middle of a line, a number with a slash or a year alone can be anything.
static INSIDE: LazyLock<Vec<Re>> = LazyLock::new(|| FORMS[..7].iter().map(|form| Re::new(format!(r"(?<![\w./-])(?:{form})(?![\w/-]|[.]\d)"), "i")).collect());

/// The day in a cell with nothing else in it.
pub fn day_of(cell: &str) -> Option<Day> {
    let bare = re!(r"[\s\u202f]+", "g").replace(trim(cell), " ");
    let bare = re!(r"^(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\.?,? +(?=\S)", "i").replace(&bare, "");
    let bare =
        re!(r"(?:,? +(?:at |@ ?)?|t)\d{1,2}:\d\d(?::\d\d(?:\.\d+)?)?\s*(?:[ap]\.?m\.?)?(?: ?(?:z|utc|gmt|[+-]\d\d:?\d\d))?$|,? +\d{1,2} ?[ap]\.?m\.?$", "i")
            .replace(&bare, "");
    let about = re!(
        r"^(?:~|≈|c\.|ca\.?|circa|approx(?:imately)?\.?|about|around|on|in|sometime in|maybe|early|mid(?:dle of)?|late|(?:the )?(?:(?:beginning|start|end|(?:first|second|last|1st|2nd) (?:half|week|part|days?))|week(?:end)?) of)[\s-]*(?=\S)|\s*(?:\?+|\(?(?:approx|about|est|estimated?|ish)\.?\)?|ish)$",
        "i"
    );
    let text = about.replace(&bare, "");
    let text = about.replace(&text, "");
    for (i, form) in WHOLE.iter().enumerate() {
        if let Some(found) = form.exec(&text) {
            let mut day = read(i, &found);
            if is_possible(day) {
                if text != bare {
                    day.is_vague = Some(true)
                }
                return Some(day);
            }
        }
    }
    range_of(&text).or_else(|| compact_of(&text))
}
/// 'March' as a heading of its own, or below 'Month'.
pub fn month_in(text: &str) -> Option<f64> {
    if !re!(r"^\W*[a-z]{3,9}\W*$", "i").test(text) {
        return None;
    }
    day_of(&format!("{} 2000", re!(r"\W", "g").replace(text, "")))?.month
}
/// From a time at the shop, only the last day is known to be one on which everything was done.
fn range_of(text: &str) -> Option<Day> {
    let found = re!(r"^(\S+(?: \S+){0,2}?) ?(?:-|–|—|to|thru|through) ?(\d\S*(?: \S+){0,2}|[a-z]{3}\S* \S+(?: \S+)?)$", "i").exec(text)?;
    day_of(found.or(1))?;
    let to = day_of(found.or(2))?;
    ((to.pair.is_some() || to.month.is_some()) && to.is_vague != Some(true)).then_some(Day { is_vague: Some(true), ..to })
}
/// '20240314'
fn compact_of(text: &str) -> Option<Day> {
    let m = re!(r"^((?:19|20)\d\d)(\d\d)(\d\d)$").exec(text)?;
    let day = Day { year: m.get(1).map(number), month: m.get(2).map(number), date: m.get(3).map(number), ..Day::default() };
    is_possible(day).then_some(day)
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub struct Found {
    pub day: Day,
    pub from: usize,
    pub to: usize,
}
/// The first day in a line, and where it stands.
pub fn day_in(line: &str) -> Option<Found> {
    INSIDE
        .iter()
        .enumerate()
        .filter_map(|(i, form)| {
            let m = form.exec(line)?;
            let day = read(i, &m);
            is_possible(day).then(|| Found { day, from: len(&line[..m.start()]), to: len(&line[..m.end()]) })
        })
        .min_by_key(|m| m.from)
}
const LONGEST: [u8; 12] = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
fn is_date(month: f64, date: f64) -> bool {
    date >= 1. && month.fract() == 0. && date <= f64::from(*LONGEST.get((month - 1.) as usize).unwrap_or(&0)) && month >= 1.
}
fn is_possible(day: Day) -> bool {
    if let Some([a, b]) = day.pair {
        return is_date(a, b) || is_date(b, a) || ((1.0..=12.).contains(&a) && b < 100.);
    }
    day.month.is_none_or(|month| is_date(month, day.date.unwrap_or(1.)))
}
/// The days of a spreadsheet count from here if it lost their format: 45365 is March 14, 2024.
pub fn day_of_serial(cell: &str) -> Option<Day> {
    if !re!(r"^[2-5]\d{4}(\.\d+)?$").test(trim(cell)) {
        return None;
    }
    let (y, m, d) = Date::utc(1899, 12, 30 + number(cell).floor() as i32).utc_day();
    Some(Day { year: Some(y.into()), month: Some(m.into()), date: Some(d.into()), ..Day::default() })
}
/// A line with a day, in the order of the file.
#[skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Dated {
    #[serialize_always]
    pub day: Option<Day>,
    /// From a heading above it.
    pub year: Option<f64>,
    /// What the odometer said, in whatever unit. It rises with the days.
    pub stand: Option<f64>,
    /// Whose odometer it was, if every line says so.
    pub car: Option<String>,
}
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Told {
    pub on: String,
    /// False if the year or the order of its numbers had to be concluded from very little, or if there is no such day.
    pub is_sure: bool,
}

/// The days of a table, once they have explained each other. `likely` is the year if none of them has one.
pub fn days_of(rows: &[Dated], day_first: bool, today: &str, likely: Option<f64>) -> Vec<Option<Told>> {
    let mut settled: Vec<_> = rows.iter().map(|r| r.day.map(|day| in_order(day, day_first))).collect();
    if are_months(rows, &settled) {
        for d in settled.iter_mut().flatten().filter(|d| d.is_short == Some(true)) {
            *d = Day { year: d.date.map(|date| date + 2000.), month: d.month, ..Day::default() };
        }
    }
    let years = years_of(rows, &settled, today, likely);
    settled
        .into_iter()
        .zip(years)
        .map(|(day, year)| {
            let day = day?;
            let year = year?;
            let is_turned = day.pair.is_some_and(|p| !fits(p, day_first));
            let is_real = day.month.zip(day.date).is_none_or(|(m, d)| d == 0. || m == 0. || has(year.is, m, d));
            Some(Told { on: written(year.is, day), is_sure: year.is_sure && !is_turned && is_real })
        })
        .collect()
}
fn written(year: f64, day: Day) -> String {
    let mut on = Num(year).to_string();
    if let Some(m) = day.month.filter(|&m| m != 0.) {
        on.push_str(&format!("-{:0>2}", Num(m).to_string()));
        if let Some(d) = day.date.filter(|&d| d != 0. && has(year, m, d)) {
            on.push_str(&format!("-{:0>2}", Num(d).to_string()))
        }
    }
    on
}
fn has(year: f64, month: f64, date: f64) -> bool {
    if year.abs() > 275760. || month.abs() > 12. {
        return false;
    }
    date <= Date::utc(year as i32, month as i32 + 1, 0).utc_day().2 as f64
}
fn fits([a, b]: [f64; 2], day_first: bool) -> bool {
    if day_first { is_date(b, a) } else { is_date(a, b) }
}
/// If one of two numbers can't be a month, the order is clear, whatever the others say.
fn in_order(day: Day, day_first: bool) -> Day {
    let Some(pair @ [a, b]) = day.pair else { return day };
    let turned = if fits(pair, day_first) { day_first } else { !day_first && fits(pair, true) };
    Day { month: Some(if turned { b } else { a }), date: Some(if turned { a } else { b }), ..day }
}
#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Order {
    pub day_first: bool,
    /// Only the owner knows.
    pub is_open: bool,
    /// The days themselves show it.
    pub is_shown: bool,
}
/// Whether the day comes before the month. The numbers tell, and if they don't, the mileage and the order of the lines.
pub fn order_of(rows: &[Dated], about: &About) -> Order {
    let usual = about.day_first.unwrap_or(about.units == Units::Metric);
    let pairs: Vec<_> = rows.iter().filter_map(|r| r.day?.pair).filter(|[a, b]| a != b).collect();
    let only = |first| pairs.iter().filter(|&&p| fits(p, first) && !fits(p, !first)).count();
    if pairs.is_empty() {
        return Order { day_first: usual, ..Order::default() };
    }
    let (a, b) = (only(true), only(false));
    if a != b {
        return Order { day_first: a > b, is_open: false, is_shown: true };
    }
    let (day, month) = (trouble(rows, true, &about.today), trouble(rows, false, &about.today));
    if day.max(month) > 2 * day.min(month) {
        Order { day_first: day < month, is_open: false, is_shown: true }
    } else {
        Order { day_first: usual, is_open: true, is_shown: false }
    }
}
/// How often the days would jump back and forth, run against the mileage or lie ahead.
fn trouble(rows: &[Dated], day_first: bool, today: &str) -> usize {
    let known = rows.iter().filter_map(|r| {
        let day = in_order(r.day?, day_first);
        let own = day.year.or(r.year)?;
        (own != 0. && day.month? != 0. && day.date? != 0.).then(|| (written(own, day), r))
    });
    let (mut up, mut down, mut against) = (0, 0, 0);
    let mut last = HashMap::<_, (String, f64)>::new();
    let mut before = None;
    for (on, r) in known {
        if on.as_str() > today {
            against += 1
        }
        if let Some(prev) = before {
            if on > prev {
                up += 1
            }
            if on < prev {
                down += 1
            }
        }
        if let Some(stand) = r.stand
            && let Some((old, was)) = last.insert(r.car.as_deref(), (on.clone(), stand))
            && ((on > old && stand < was) || (on < old && stand > was))
        {
            against += 1
        }
        before = Some(on)
    }
    up.min(down) + against
}
/// Whether '3/19, 7/19, 1/20' are months. As days they would need several years nobody has written down, as months they are in order.
fn are_months(rows: &[Dated], ordered: &[Option<Day>]) -> bool {
    let short: Vec<_> = ordered.iter().flatten().filter(|d| d.is_short == Some(true)).collect();
    if short.is_empty() || rows.iter().any(|r| r.year.unwrap_or_default() != 0. || r.day.and_then(|d| d.year).unwrap_or_default() != 0.) {
        return false;
    }
    if short.iter().any(|d| d.date.is_some_and(|x| x > 31.)) {
        return true;
    }
    let turns = |keys: Vec<f64>| keys.windows(2).any(|p| p[0] < p[1]) && keys.windows(2).any(|p| p[0] > p[1]);
    let as_months = turns(short.iter().map(|d| d.date.unwrap_or_default() * 100. + d.month.unwrap_or_default()).collect());
    let as_days = turns(short.iter().map(|d| key(**d)).collect());
    !as_months && as_days
}

#[derive(Clone, Copy)]
struct Year {
    is: f64,
    is_sure: bool,
}
/// The year of each line. People write it once, above the lines or in the first of them.
fn years_of(rows: &[Dated], days: &[Option<Day>], today: &str, likely: Option<f64>) -> Vec<Option<Year>> {
    let mut years = written_years(rows, days);
    let way = way_of(rows, days, &years);
    let carry = |years: &mut [Option<Year>], mut from: usize, range: std::ops::Range<usize>, forward: bool| {
        let step = if forward { way } else { -way };
        for at in 0..range.len() {
            let i = if forward { range.start + at } else { range.end - 1 - at };
            let (Some(day), Some(near), Some(last)) = (days[i], days[from], years[from]) else { continue };
            let turn = if (key(day) < key(near)) == (step > 0.) && key(day) != key(near) { step } else { 0. };
            years[i] = Some(Year { is: last.is + turn, is_sure: last.is_sure && turn == 0. });
            from = i;
        }
    };
    let mut known: Vec<_> = years.iter().enumerate().filter_map(|(i, y)| y.map(|_| i)).collect();
    if known.is_empty() {
        let last = if way > 0. { days.iter().rposition(Option::is_some) } else { days.iter().position(Option::is_some) };
        let Some(last) = last else { return years };
        let likely = likely.unwrap_or_else(|| number(slice(today, 0, Some(4))));
        let ahead = days[last].is_some_and(|d| written(likely, d).as_str() > today);
        years[last] = Some(Year { is: if ahead { likely - 1. } else { likely }, is_sure: false });
        known.push(last)
    }
    for (at, &index) in known.iter().enumerate() {
        let next = known.get(at + 1).copied().unwrap_or(days.len());
        carry(&mut years, index, index + 1..next, true);
        // The next year that is written down can confirm those between.
        if next == days.len() {
            continue;
        }
        let Some(last) = (index + 1..next).rev().find(|&p| days[p].is_some()) else { continue };
        if let (Some(a), Some(b), Some(y), Some(z)) = (days[next], days[last], years[last], years[next]) {
            let turn = if (key(a) < key(b)) == (way > 0.) { way } else { 0. };
            if y.is + turn == z.is {
                for year in years[index + 1..next].iter_mut().flatten() {
                    year.is_sure = true
                }
            }
        }
    }
    carry(&mut years, known[0], 0..known[0], false);
    years
}
fn key(day: Day) -> f64 {
    day.month.unwrap_or(1.) * 100. + day.date.unwrap_or(1.)
}
/// Whether a file goes on to later days (1) or to earlier ones (-1). The mileage says more about that than a day without its year.
fn way_of(rows: &[Dated], days: &[Option<Day>], given: &[Option<Year>]) -> f64 {
    let mut last = HashMap::new();
    let mut previous = None;
    let mut sum = 0.;
    let sign = |d: f64| if d == 0. { 0. } else { d.signum() };
    for (i, row) in rows.iter().enumerate() {
        let Some(day) = days[i] else { continue };
        let at = key(day);
        let year = given[i].map(|y| y.is);
        let driven = row.stand.and_then(|v| last.insert(row.car.as_deref(), v).map(|was| sign(v - was))).unwrap_or(0.);
        if let Some((before, other)) = previous {
            sum += match (year, other) {
                (Some(y), Some(z)) if y != z => 3. * sign(y - z),
                _ => sign(at - before) + 2. * driven,
            };
        }
        previous = Some((at, year))
    }
    if sum >= 0. { 1. } else { -1. }
}
/// The years in the days and in the headings above them. Excel adds the current year to every '3/14' that somebody types,
/// so if all days have the same one, the headings are right. Otherwise the days are, and one of them may be a slip.
fn written_years(rows: &[Dated], days: &[Option<Day>]) -> Vec<Option<Year>> {
    let mut told = rows.iter().zip(days).filter_map(|(r, d)| r.year.zip(d.as_ref()?.year));
    let first = told.next();
    let is_added = first.is_some_and(|(_, own)| told.clone().all(|(_, y)| y == own));
    let is_shown = is_added && first.is_some_and(|(above, _)| told.any(|(y, _)| y != above));
    rows.iter()
        .zip(days)
        .map(|(r, d)| {
            let (above, own) = (r.year, d.as_ref()?.year);
            let is = if is_added { above.or(own) } else { own.or(above) }?;
            Some(Year { is, is_sure: above.is_none() || own.is_none() || above == own || is_shown })
        })
        .collect()
}
bridge! {
    "dayOf" => |given| say(day_of(&given.get::<String>(0)?)),
    "monthIn" => |given| or_undefined(month_in(&given.get::<String>(0)?)),
    "dayIn" => |given| say(day_in(&given.get::<String>(0)?)),
    "dayOfSerial" => |given| say(day_of_serial(&given.get::<String>(0)?)),
    "daysOf" => |given| say(days_of(&given.get::<Vec<Dated>>(0)?, given.get(1)?, &given.get::<String>(2)?, given.get(3)?)),
    "orderOf" => |given| say(order_of(&given.get::<Vec<Dated>>(0)?, &given.get(1)?)),
}
