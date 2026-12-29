//! Which lines of a table go together. People put a year above a group of lines, a sum below them, and a second job into the next line.
use super::{
    job_words::jobs_in,
    table_beside::BESIDE,
    table_blocks::{Line, cell},
    table_cars::{Called, Card, Rank, Said, called_above, called_among_words, called_by, called_in, card_on, is_group, is_plain, is_shop},
    table_columns::Sheet,
    table_days::{Day as DateParts, day_of, day_of_serial, month_in},
    table_heads::{Field, Field::*},
    table_line::remark_in,
    table_numbers::{amount_of, is_amount},
    table_work::is_work,
};
use crate::js::{num::number, text::len};
use serde::{Deserialize, Serialize};

/// A visit or a fill-up: a line, and those below it that go on about the same.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    /// Its first line.
    pub at: usize,
    pub cells: Vec<String>,
    #[serialize_always]
    pub day: Option<DateParts>,
    /// From the headings above it.
    pub year: Option<f64>,
    pub under: Option<String>,
    /// Which of the sections it is in.
    pub section: usize,
}
/// Lines about the same car. A name between the lines begins one.
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Section {
    pub called: Option<Called>,
    /// Where the name stands. The first section has it from the titles.
    pub at: Option<usize>,
}
pub fn cell_of<'a>(sheet: &Sheet, cells: &'a [String], field: Field) -> &'a str {
    sheet.at(field).map_or("", |i| cell(cells, i))
}
/// Everything below headings such as 'Still to do' hasn't been done.
pub static TO_DO: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^\W*(?:(?:things? |work |stuff |list )?(?:still )?to[- ]?do(?: list| soon| next| later)?|(?:still |what )?needs?(?: (?:to be done|doing|work|attention|done|fixing))?|(?:upcoming|planned|future)(?: [a-z]+){0,3}|wish ?list|next (?:services?|maintenance|up)(?: due)?|coming up|due soon|reminders?|open items?|not done yet|still open)\W*$",
        "i",
    )
});
/// What stands in front of each wish in a list, and in front of one that has come true.
static MARK: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:[-–—•*·▪◦‣●○☐]|\[ ?\]|#?\d{1,2}[.)])\s+", ""));
static CHECKED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^(?:\[x\]|[☑☒✓✔✅])", "i"));
static YEAR: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"(?<![\d/.-])(?:19|20)\d\d(?![\d/-])", ""));
static SUM: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:sub-?)?(?:totals?|sums?|average|avg|mean|median|ytd|to date|minimum|maximum|lifetime)\b", "i"));
static PAGE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^\W*(?:(?:page|pg\.?|p\.) ?\d+(?: ?(?:of|\/) ?\d+)?|\d+ of \d+|(?:continued|cont['’.]?d?)(?: .*)?)\W*$", "i")
});
static DEED: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:new|did|done|got|put|fix|needs?|[a-z]{3,}ed)\b", "i"));
/// What may stand in place of a day where a line goes on with the visit above. 'Sometime in spring' or '?' there means that nobody knows its day.
static NO_DAY: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^[^\w?]*(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?|(?:the )?same(?: (?:day|date|visit|time|trip))?|cont(?:inued|['’]?d)?|also|and|plus)?[^\w?]*$",
        "i",
    )
});

#[derive(Serialize, Default)]
pub struct Items {
    pub items: Vec<Item>,
    pub left: Vec<usize>,
    pub sections: Vec<Section>,
}
// Open as long as nothing stands below that heading, and Cars if names of cars do.
#[derive(PartialEq)]
enum Below {
    Open,
    Cars,
}
struct CardRead {
    said: Card,
    at: usize,
    year: Option<f64>,
}
#[derive(Default)]
struct Group {
    year: Option<f64>,
    month: Option<f64>,
    under: Option<String>,
    below: Option<Below>,
    card: Option<CardRead>,
    from: usize,
    first: usize,
    is_new: bool,
    out: Items,
}
impl Group {
    fn begin(&mut self, called: Called, at: usize) {
        // The make and the model can stand in two lines.
        if let Some(last) = self.out.sections.last_mut()
            && let Some(card) = &self.card
            && last.at.is_some_and(|n| n >= card.at)
        {
            last.called = Some(called)
        } else {
            self.out.sections.push(Section { called: Some(called), at: Some(at) })
        }
        if self.below.is_some() {
            self.below = Some(Below::Cars)
        } else {
            self.under = None
        }
        self.from = self.out.items.len();
        self.first = self.from;
        self.is_new = true
    }
    fn add(&mut self, sheet: &Sheet, at: usize, cells: Vec<String>) {
        self.out.items.push(Item {
            at,
            day: day_in(sheet, &cells, self.month),
            cells,
            year: self.year,
            under: self.under.clone(),
            section: self.out.sections.len() - 1,
        });
        if self.below == Some(Below::Open) {
            self.below = None
        }
    }
    fn wishes(&self) -> bool {
        TO_DO.test(self.under.as_deref().unwrap_or(""))
    }
}
pub fn items_in(sheet: &Sheet, shops: &[String]) -> Items {
    let (fields, lines, titles) = (&sheet.fields, &sheet.lines, &sheet.titles);
    let mut group = Group { is_new: true, ..Default::default() };
    group.out.sections.push(Section { called: called_above(titles), at: None });
    let has_days = fields.iter().any(|f| matches!(f, Day | Date | Year));
    let title = year_above(titles);
    // Behind a heading, nothing goes on about the line above it. In a schedule every line is about something else.
    let schedule = sheet.has(Every) || sheet.has(Status);
    let grouped = is_named_once(sheet);
    let about_work: Vec<_> = lines.iter().filter(|l| is_about_work(&l.cells, fields)).collect();
    for (i, line) in lines.iter().enumerate() {
        let mut cells = without_stats(sheet, &line.cells);
        let filled: Vec<_> = (0..cells.len()).filter(|&j| !cells[j].is_empty()).collect();
        if filled.iter().all(|&j| is_nothing(&cells[j])) {
            continue;
        }
        // The sum of all cars can stand below that of the last one.
        if is_labelled(&cells) || [group.from, group.first, 0].into_iter().any(|start| is_sum_of(sheet, &cells, &group.out.items[start..])) {
            group.from = group.out.items.len();
            continue;
        }
        if day_in(sheet, &cells, group.month).is_none()
            && let Some((said, called)) = card_with(group.card.as_ref().map(|c| &c.said), &filled.iter().map(|&j| cells[j].clone()).collect::<Vec<_>>())
        {
            let at = group.card.as_ref().map_or(line.at, |c| c.at);
            let year = group.card.as_ref().map_or(group.year, |c| c.year);
            // 'Year: 2023' is about the lines below, unless a make or a model stands next to it.
            if said.len() == 1
                && let Some(y) = said.get(&Said::Year)
            {
                group.year = Some(number(y));
                group.month = None;
                group.under = None
            } else {
                group.year = year
            }
            group.card = Some(CardRead { said, at, year });
            if let Some(called) = called {
                group.begin(called, line.at)
            }
            continue;
        }
        group.card = None;
        let column = filled[0];
        let above_day = lines.get(i + 1).is_some_and(|l| day_in(sheet, &l.cells, group.month).is_some());
        // With an empty line behind each one, no line stands apart from the others.
        let block = line.is_apart && (i == 0 || !lines[i - 1].is_apart);
        // Only a line that stands apart from the wishes above it can be about those below.
        let wish = filled.len() == 1 && group.wishes() && !(block && above_day);
        if wish && CHECKED.test(&cells[column]) {
            group.out.left.push(line.at);
            continue;
        }
        if wish {
            cells[column] = MARK.replace(&cells[column], "").into_owned()
        }
        let single = filled.len() == 1 && !cells[column].is_empty();
        let name = cell_of(sheet, &cells, Car);
        if single && PAGE.test(&cells[column]) {
            continue;
        }
        if (grouped || single) && !name.is_empty() {
            group.begin(Called { name: name.into(), is: Rank::Car }, line.at);
            if single {
                continue;
            }
            if let Some(j) = sheet.at(Car) {
                cells[j].clear()
            }
        }
        let text = if single { cells[column].as_str() } else { "" };
        let among = fields.get(column).is_some_and(|&f| is_words(f));
        let above_work = || about_work.iter().any(|l| l.is(line)) && (line.is_apart || about_work.len() > 1) && above_day;
        if single
            && let Some(heading) = heading_in(text, among, above_work, line.is_apart && above_day)
            && (!wish || ends_wishes(&heading, text, block))
        {
            let mut keep = false;
            match heading {
                Heading::Called(c) => {
                    keep = c.is == Rank::Maybe && re!(r"\d").test(text);
                    group.begin(c, line.at);
                    if is_work(text) {
                        group.under = Some(text.into())
                    }
                }
                Heading::Month(y, m) => {
                    group.year = y.or(group.year);
                    group.month = Some(m)
                }
                Heading::Year(y) => {
                    group.year = Some(y);
                    group.month = None;
                    group.under = None;
                    group.below = None
                }
                // 'Inside:' and 'Outside:' can both stand below 'To do'.
                Heading::Under(unclear) => {
                    if !wish || line.is_apart || TO_DO.test(text) {
                        group.under = Some(text.into())
                    }
                    group.below = Some(Below::Open);
                    if unclear {
                        group.out.left.push(line.at)
                    }
                }
            }
            group.is_new = true;
            // Only the lines below '2021 Grom' can tell if that is a car. If it isn't, it stays a remark.
            if !keep {
                continue;
            }
        }
        if single && !among && !is_amount(text) && day_of(text).is_none() {
            // Behind an empty line, it isn't about what stands below the last heading any more.
            if block && group.under.is_some() && group.out.items.last().is_some_and(|last| last.under == group.under) {
                group.under = None
            }
            if let Some(own) = remark_in(sheet, text, shops) {
                group.add(sheet, line.at, own)
            } else {
                group.out.left.push(line.at)
            }
            group.is_new = true;
            continue;
        }
        // The log can go on below a list of wishes, most of which have no day.
        if group.wishes()
            && day_in(sheet, &cells, group.month).is_some()
            && is_done(sheet, &cells, block)
            && group.out.items.iter().rfind(|item| item.under != group.under || item.day.is_none()).and_then(|p| p.under.as_ref()) == group.under.as_ref()
        {
            group.under = None
        }
        if has_days
            && !group.is_new
            && !schedule
            && !group.wishes()
            && !line.is_apart
            && NO_DAY.test(cell_of(sheet, &cells, Day))
            && day_in(sheet, &cells, group.month).is_none()
            && let Some(last) = group.out.items.last_mut()
            && goes_on(sheet, &mut cells, last)
        {
            continue;
        }
        group.add(sheet, line.at, cells);
        group.is_new = false
    }
    // The year of a title is only as good as a heading if others follow. '2012 car log' can be about a car from 2012.
    for item in &mut group.out.items {
        if item.year.is_none() && (group.year.is_some() || item.day.and_then(|d| d.year).is_none()) {
            item.year = title
        }
    }
    group.out
}
/// From a heading such as '2021' or '2021 repairs (new job)'. With other words, it can be the year of the car: '2012 Prius'
pub fn year_in(text: &str) -> Option<f64> {
    let year = YEAR.exec(text)?.all();
    is_plain(&re!(r"\(.*\)").replace(&text.replacen(year, " ", 1), "")).then(|| number(year))
}
/// 'Year: 2012' next to 'Make: Honda' is that of the car.
fn year_above(titles: &[String]) -> Option<f64> {
    let cards: Vec<_> = titles.iter().map(|t| card_on(std::slice::from_ref(t))).collect();
    let car = cards.iter().flatten().any(|c| c.contains_key(&Said::Make) || c.contains_key(&Said::Model));
    titles.iter().zip(cards).rev().find_map(|(t, c)| if car && c.is_some() { None } else { year_in(t) })
}
/// What a line tells about a car, together with those right above it.
fn card_with(above: Option<&Card>, cells: &[String]) -> Option<(Card, Option<Called>)> {
    let own = card_on(cells)?;
    let mut said = above.cloned().unwrap_or_default();
    said.extend(own);
    let called = called_by(&said)?;
    // 'Plate' next to '120' can be what the plates have cost.
    if called.is_none() && above.is_none() && !cells.iter().any(|c| c.contains(':')) { None } else { Some((said, called)) }
}
/// Some people write the car only into the first line about it. Below 'Civic oil change', 'Oil change' can be about any of them.
fn is_named_once(sheet: &Sheet) -> bool {
    let Some(i) = sheet.at(Car) else { return false };
    if sheet.heads.get(i).is_some_and(|h| h.is(&BESIDE)) || sheet.lines.first().is_none_or(|l| l.cell(i).is_empty()) {
        return false;
    }
    let own: Vec<_> = sheet.lines.iter().map(|l| l.cell(i)).filter(|c| !c.is_empty()).collect();
    own.len() * 3 <= sheet.lines.len() * 2 && own.windows(2).all(|p| p[0] != p[1])
}
/// 'Oil changes' alone in a line, but not 'New wipers', which is what somebody did.
fn is_about_work(cells: &[String], fields: &[Field]) -> bool {
    let mut filled = cells.iter().enumerate().filter(|(_, v)| !v.is_empty());
    let Some((i, t)) = filled.next() else { return false };
    filled.next().is_none() && !fields.get(i).is_some_and(|&f| is_words(f)) && len(t) < 30 && !re!(r"\d").test(t) && !DEED.test(t) && is_work(t)
}
enum Heading {
    Year(f64),
    Month(Option<f64>, f64),
    Called(Called),
    Under(bool),
}
/// A cell that stands alone in its line can be about the lines below it.
fn heading_in(text: &str, among: bool, above_work: impl FnOnce() -> bool, first: bool) -> Option<Heading> {
    if let Some(y) = year_in(text) {
        return Some(Heading::Year(y));
    }
    // 'March' and 'March 2024'
    let day = day_of(text);
    if let Some(m) = month_in(text).or_else(|| day.filter(|d| d.date.is_none() && d.is_vague != Some(true))?.month) {
        return Some(Heading::Month(day.and_then(|d| d.year), m));
    }
    if TO_DO.test(text) {
        return Some(Heading::Under(false));
    }
    let called = if among { called_among_words(text, first) } else { called_in(text) };
    if let Some(c) = called {
        return Some(Heading::Called(c));
    }
    if among || is_amount(text) || day.is_some() {
        return None;
    }
    if is_group(text) || above_work() {
        return Some(Heading::Under(false));
    }
    (len(text) < 40 && !re!(r"\d").test(text) && (!is_work(text) || is_shop(text))).then_some(Heading::Under(true))
}
/// Below 'Still to do', 'Struts (seeping)' is no car called Seeping, and 'Body work' is no heading.
fn ends_wishes(heading: &Heading, text: &str, block: bool) -> bool {
    match heading {
        Heading::Called(c) => matches!(c.is, Rank::Car | Rank::Kind) && !is_work(text),
        Heading::Under(unclear) => TO_DO.test(text) || text.ends_with(':') || (block && !*unclear),
        _ => true,
    }
}
/// A plan can have a day and a mileage too, but then it is '131,000' instead of '130,960', and '$120' instead of '$118.40'.
fn is_done(sheet: &Sheet, cells: &[String], block: bool) -> bool {
    let exact =
        |field, step: f64| sheet.fields.iter().enumerate().any(|(i, &f)| f == field && amount_of(cell(cells, i), false).is_some_and(|a| a.value % step > 0.));
    let mileage = block || !sheet.has(Odometer) || !cell_of(sheet, cells, Odometer).is_empty();
    // Without a mileage, the price can be what a shop wants for it.
    exact(Odometer, 100.) || (mileage && (exact(Cost, 5.) || exact(Share, 5.)))
}
fn is_words(field: Field) -> bool {
    matches!(field, What | Notes | Detail | Kind)
}
/// Formulas that wait for somebody to fill in their line.
fn is_nothing(c: &str) -> bool {
    is_amount(c) && amount_of(c, false).is_some_and(|a| a.value == 0.)
}
/// What people calculate next to their table: 'Average MPG' and the number beside it.
fn without_stats(sheet: &Sheet, cells: &[String]) -> Vec<String> {
    let mut own = cells.to_vec();
    for (i, h) in sheet.heads.iter().enumerate() {
        let c = cell(&own, i);
        if !h.words.is_empty() || !SUM.test(c) || re!(r"\d").test(c) || len(c) > 40 || is_work(&re!(r"\bservices?\b", "i").replace(c, "")) {
            continue;
        }
        own[i].clear();
        if is_amount(cell(&own, i + 1)) {
            own[i + 1].clear()
        }
    }
    own
}
fn is_labelled(cells: &[String]) -> bool {
    let mut words = cells.iter().filter(|s| !s.is_empty() && !is_amount(s) && !re!(r"^\d{4}$").test(s)).peekable();
    words.peek().is_some() && words.all(|c| SUM.test(c) && len(c) < 40 && jobs_in(c).is_empty())
}
/// A line of nothing but numbers below the others, where at least one of them is what they add up to.
fn is_sum_of(sheet: &Sheet, cells: &[String], items: &[Item]) -> bool {
    if items.len() < 2 || cells.iter().any(|c| !c.is_empty() && !is_amount(c)) {
        return false;
    }
    cells.iter().enumerate().any(|(i, c)| {
        if c.is_empty() || sheet.fields.get(i) == Some(&Odometer) {
            return false;
        }
        let mut sum = 0.;
        let mut n = 0;
        for item in items {
            let c = cell(&item.cells, i);
            if is_amount(c)
                && let Some(a) = amount_of(c, false)
            {
                sum += a.value;
                n += 1
            }
        }
        n > 1 && amount_of(c, false).is_some_and(|a| [sum, sum / n as f64].iter().any(|&v| (v - a.value).abs() <= 0.02_f64.max(v * 0.001)))
    })
}
fn day_in(sheet: &Sheet, cells: &[String], month_above: Option<f64>) -> Option<DateParts> {
    // The odometer of a trip was read on its last day.
    let get = |f| cell_of(sheet, cells, f);
    let cell = if sheet.has(Start) && !get(Until).is_empty() { get(Until) } else { get(Day) };
    if !cell.is_empty() {
        return day_of(cell).or_else(|| day_of_serial(cell));
    }
    let (year, month, date) = (get(Year), get(Month), get(Date));
    // 'Jan 2025' below 'Month'
    let short = re!(r"^\d{1,2}$");
    if !short.test(month)
        && let Some(day) = day_of(month)
        && day.year.is_some()
    {
        return Some(day);
    }
    let small = |s: &str, max: f64| short.test(s).then(|| number(s)).filter(|&n| n > 0. && n <= max);
    let named = if !month.is_empty() {
        small(month, 12.).or_else(|| month_in(month))
    } else if !date.is_empty() {
        month_above
    } else {
        None
    };
    let from = if year.is_empty() { None } else { day_of(year).and_then(|d| d.year) };
    if named.is_none() && from.is_none() {
        return None;
    }
    Some(DateParts { year: from, month: named, date: named.and_then(|_| small(date, 31.)), ..Default::default() })
}
/// Adds a line without a day to the one above it, or takes the day from there if it has a price of its own.
fn goes_on(sheet: &Sheet, cells: &mut Vec<String>, last: &mut Item) -> bool {
    let get = |f| cell_of(sheet, cells, f);
    let before = |f| cell_of(sheet, &last.cells, f);
    if !get(Odometer).is_empty() && !before(Odometer).is_empty() && get(Odometer) != before(Odometer) {
        return false;
    }
    if !get(Volume).is_empty() || (!get(Cost).is_empty() && !before(Cost).is_empty()) {
        for f in [Day, Date, Month, Year, Odometer, Shop, By, Car] {
            if let Some(i) = sheet.at(f)
                && cell(cells, i).is_empty()
            {
                if i >= cells.len() {
                    cells.resize(i + 1, String::new())
                }
                cells[i] = before(f).into()
            }
        }
        return false;
    }
    for (i, c) in cells.iter().enumerate().filter(|(_, c)| !c.is_empty()) {
        if i >= last.cells.len() {
            last.cells.resize(i + 1, String::new())
        }
        let old = &mut last.cells[i];
        if old != c {
            if !old.is_empty() {
                old.push_str(if sheet.fields.get(i) == Some(&Notes) { "\n" } else { ", " })
            }
            old.push_str(c)
        }
    }
    true
}
#[derive(Deserialize)]
struct Fields {
    fields: Vec<Field>,
}
bridge! {
    "cellOf" => |given| {
        let fields = given.get::<Fields>(0)?.fields;
        let line = given.get::<Line>(1)?;
        let f = given.get::<Field>(2)?;
        say(fields.iter().position(|&v|v==f).map_or("", |i|line.cell(i)))
    },
    "TO_DO" => |given| say(serde_json::json!({"$regex":[r"^\W*(?:(?:things? |work |stuff |list )?(?:still )?to[- ]?do(?: list| soon| next| later)?|(?:still |what )?needs?(?: (?:to be done|doing|work|attention|done|fixing))?|(?:upcoming|planned|future)(?: [a-z]+){0,3}|wish ?list|next (?:services?|maintenance|up)(?: due)?|coming up|due soon|reminders?|open items?|not done yet|still open)\W*$","i"]})),
    "itemsIn" => |given| say(items_in(&given.get(0)?, &given.get::<Vec<String>>(1)?)),
    "yearIn" => |given| or_undefined(year_in(&given.get::<String>(0)?)),
}
