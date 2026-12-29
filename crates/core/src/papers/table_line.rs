//! Reads lines that say everything in a row, such as '3/14/20 oil change, 84,207 mi, $45 at Desert Auto'.
use super::{
    job_words::jobs_in,
    table_blocks::{Blocks, Line, Table, TableLine},
    table_columns::{Sheet, content_of, is_counter},
    table_days::{day_in, day_of},
    table_heads::{Field, Field::*, UNNAMED, head_of},
    table_work::{is_wish, is_work},
};
use crate::js::{
    Caps,
    num::number,
    text::{len, slice, trim},
};
use crate::sort::InOrder;
use serde::Serialize;

const FIELDS: [Field; 7] = [Day, Odometer, What, Shop, Volume, Price, Cost];
/// `what` is what is left of the line.
#[derive(Default, Serialize)]
pub struct Said {
    pub day: String,
    pub odometer: String,
    pub what: String,
    pub shop: String,
    pub volume: String,
    pub price: String,
    pub cost: String,
}
impl Said {
    fn get(&self, field: Field) -> &str {
        match field {
            Day => &self.day,
            Odometer => &self.odometer,
            What => &self.what,
            Shop => &self.shop,
            Volume => &self.volume,
            Price => &self.price,
            Cost => &self.cost,
            _ => "",
        }
    }
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Found {
    pub text: String,
    pub from: usize,
    pub to: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_apart: Option<bool>,
}
/// A list without columns, or one whose commas were taken for their borders. Its first day tells where it begins.
pub fn list_in(blocks: &Blocks, shops: &[String]) -> Option<Sheet> {
    let mut all = blocks.loose.clone();
    if let Some(t) = blocks.tables.first() {
        if blocks.tables.len() > 1 || !t.is_bare || t.lines.iter().filter(|l| is_cut(l)).count() * 2 <= t.lines.len() {
            return None;
        }
        all.extend(t.lines.iter().cloned())
    }
    let mut days = all.iter().enumerate().filter(|(_, l)| day_at(&whole_of(&l.cells)).is_some());
    let from = days.next()?.0;
    days.next()?;
    Some(sheet_of_lines(&all[from..], all[..from].iter().map(|l| whole_of(&l.cells)).collect(), shops))
}
/// The day at the start of the line ends in the middle of a cell: '3/14/20 oil change'
fn is_cut(line: &Line) -> bool {
    day_at(&whole_of(&line.cells)).is_some_and(|day| day.from < 4 && !(1..=line.cells.len()).any(|end| len(&whole_of(&line.cells[..end])) == day.to))
}
/// All of a line. A comma can have cut '84,207' in two.
pub fn whole_of(cells: &[String]) -> String {
    let filled: Vec<_> = cells.iter().filter(|c| !c.is_empty()).collect();
    let mut line = filled.first().map_or_else(String::new, |c| c.to_string());
    for pair in filled.windows(2) {
        let (before, cell) = (pair[0], pair[1]);
        let label = re!(r"^[a-z][^\d,]{1,30}$", "i").test(before) && re!(r"^[\p{Sc}\d]", "u").test(cell);
        line.push_str(if re!(r"\d$").test(before) && re!(r"^\d{3}(?!\d)").test(cell) {
            ","
        } else if before.ends_with(':') {
            " "
        } else if label {
            ": "
        } else {
            ", "
        });
        line.push_str(cell)
    }
    line
}
/// The lines of a list without columns, as if somebody had put them into some.
pub fn sheet_of_lines(lines: &[Line], titles: Vec<String>, shops: &[String]) -> Sheet {
    let texts: Vec<_> = lines.iter().map(|l| whole_of(&l.cells)).collect();
    let said = with_stands(|bare| {
        texts
            .iter()
            .map(|t| if re!(r"^\W*(?:19|20)\d\d\W*$").test(t) { Said { day: t.clone(), ..Default::default() } } else { story_in(t, shops, bare) })
            .collect()
    });
    let lines = lines.iter().zip(said).map(|(l, s)| l.with_cells(FIELDS.iter().map(|&f| s.get(f).into()).collect())).collect();
    Sheet { table: Table { titles, heads: vec![UNNAMED.clone(); FIELDS.len()], is_bare: true, lines }, fields: FIELDS.to_vec(), is_minus: None }
}
/// '3/14/2025 @ 84,207' below 'Last done' has two things in it.
pub fn with_stands_apart(mut table: Table) -> Table {
    if table.heads.iter().any(|h| h.means.contains(&Odometer) || h.means.contains(&Start)) {
        return table;
    }
    let column = table.heads.iter().enumerate().position(|(i, h)| {
        let filled: Vec<_> = table.lines.iter().map(|l| l.cell(i)).filter(|s| !s.is_empty()).collect();
        !matches!(h.means.first(), Some(Due | Every)) && filled.iter().filter(|c| stand_beside(c).is_some()).count() * 2 > filled.len()
    });
    if let Some(i) = column {
        for l in &mut table.lines {
            let (day, stand) = stand_beside(l.cell(i)).unwrap_or_else(|| (l.cell(i).into(), String::new()));
            let mut cells = l.cells.clone();
            cells.resize(table.heads.len(), String::new());
            cells[i] = day;
            cells.push(stand);
            *l = l.with_cells(cells)
        }
        table.heads.push(head_of("Mileage"));
    }
    table
}
fn stand_beside(cell: &str) -> Option<(String, String)> {
    let day = day_at(cell)?;
    let rest = without(cell, &day);
    let stand = re!(r"^[\s·@(,;:|/–—-]*(?:at )?(~?\d[\d,.]*(?: ?k)?(?: ?(?:mi(?:les)?|kms?))?)[\s·),;:|–—-]*$", "i").exec(&rest)?.get(1)?;
    (number(&re!(r"\D", "g").replace(stand, "")) * if re!("k$", "i").test(stand) { 1000. } else { 1. } >= 1000.).then(|| (day.text, stand.into()))
}
/// What each column can also be called. A table that has one of them doesn't need another.
const ALIKE: &[(Field, &[Field])] = &[(Odometer, &[Odometer, Start, Trip]), (Cost, &[Cost, Price, Share, Job]), (Shop, &[Shop, By, Station])];
/// Adds the columns that a table lacks if its words have them: 'Oil change at Desert Auto, $45'
pub fn with_words_read(mut sheet: Sheet, shops: &[String]) -> Sheet {
    let lacks: Vec<_> = ALIKE.iter().filter_map(|(f, similar)| (!similar.iter().any(|&s| sheet.has(s))).then_some(*f)).collect();
    let Some(what) = sheet.at(What).filter(|_| !lacks.is_empty()) else { return sheet };
    let said = with_stands(|bare| {
        sheet
            .lines
            .iter()
            .map(|l| {
                let words = l.cell(what);
                if !words.is_empty() && !is_wish(words) && is_work(words) {
                    read_out(words, &lacks, shops, bare)
                } else {
                    Said { what: words.into(), ..Default::default() }
                }
            })
            .collect()
    });
    let found: Vec<_> = lacks.into_iter().filter(|&f| said.iter().any(|one| !one.get(f).is_empty())).collect();
    if found.is_empty() {
        return sheet;
    }
    let width = sheet.heads.len();
    for (l, one) in sheet.lines.iter_mut().zip(said) {
        let mut cells: Vec<_> = (0..width).map(|i| if i == what { one.what.clone() } else { l.cell(i).into() }).collect();
        cells.extend(found.iter().map(|&f| one.get(f).to_string()));
        *l = l.with_cells(cells)
    }
    sheet.heads.resize(width + found.len(), UNNAMED.clone());
    sheet.fields.extend(found);
    sheet
}
/// Numbers without a unit are its mileage only if they rise with the days.
fn with_stands(read: impl Fn(bool) -> Vec<Said>) -> Vec<Said> {
    let said = read(true);
    let lines: Vec<_> = said.iter().map(|s| TableLine { cells: vec![s.odometer.clone()], ..Default::default() }.into()).collect();
    if is_counter(&content_of(&lines, 0, false)) { said } else { read(false) }
}
/// A remark across the columns of a table: 'Sold it 5/3/2026 with 120,000 miles'. `null` if there is no column for its words.
pub fn remark_in(sheet: &Sheet, line: &str, shops: &[String]) -> Option<Vec<String>> {
    let words = sheet.at(What).or_else(|| sheet.at(Notes))?;
    let said = story_in(line, shops, false);
    let others: Vec<_> = [Odometer, Cost, Shop].into_iter().filter(|&f| !said.get(f).is_empty()).collect();
    let placed = others.iter().all(|&f| sheet.has(f));
    Some(
        sheet
            .fields
            .iter()
            .enumerate()
            .map(|(i, &f)| {
                if i == words {
                    if placed { said.what.clone() } else { line.into() }
                } else if f == Day || (placed && others.contains(&f)) {
                    said.get(f).into()
                } else {
                    String::new()
                }
            })
            .collect(),
    )
}
/// What isn't about work or gas stays as somebody wrote it.
fn story_in(line: &str, shops: &[String], bare: bool) -> Said {
    let said = said_in(line, shops, bare);
    if !said.volume.is_empty() || is_work(&said.what) || !jobs_in(&said.what).is_empty() {
        return said;
    }
    let what = if let Some(d) = day_at(line)
        && d.from < 4
    {
        tidy(&without(line, &d))
    } else {
        line.into()
    };
    Said { day: said.day, odometer: said.odometer, what, ..Default::default() }
}
pub fn said_in(line: &str, shops: &[String], takes_bare: bool) -> Said {
    let day = day_at(line);
    let mut said = read_out(&day.as_ref().map_or_else(|| line.into(), |d| without(line, d)), &[Odometer, Cost, Shop, Price, Volume], shops, takes_bare);
    if let Some(day) = day {
        said.what = tidy(&said.what);
        said.day = day.text
    }
    said
}
/// Takes some things out of a line. `takesBare`: a number without a unit can be the mileage.
fn read_out(line: &str, wanted: &[Field], shops: &[String], bare: bool) -> Said {
    let mut said = Said::default();
    let mut rest = line.to_owned();
    for field in [Price, Cost, Odometer, Volume] {
        if !wanted.contains(&field) {
            continue;
        }
        let found = match field {
            Price => price_in(&rest),
            Cost => cost_in(&rest),
            Odometer => stand_in(&rest, bare),
            _ => volume_in(&rest, !said.price.is_empty()),
        };
        if let Some(f) = found {
            rest = without(&rest, &f);
            match field {
                Price => said.price = f.text,
                Cost => said.cost = f.text,
                Odometer => said.odometer = f.text,
                _ => said.volume = f.text,
            }
        }
    }
    if wanted.contains(&Shop)
        && let Some(shop) = shop_in(&rest, shops)
    {
        if shop.is_apart == Some(true) {
            rest = without(&rest, &shop)
        }
        said.shop = shop.text
    }
    // Nobody wants to read their own story with pieces missing.
    let sentences = re!(r"(?<=\p{L}{3}|\d)[.!?]\s+(?=\p{Lu})", "u").split(line);
    let story = sentences.len() > 1 && sentences.iter().any(|s| re!(r"\s+").split(s).len() > 6);
    said.what = if rest == line { rest } else { tidy(if story { line } else { &rest }) };
    said
}
fn without(line: &str, f: &Found) -> String {
    format!("{} · {}", slice(line, 0, Some(f.from as isize)), slice(line, f.to as isize, None))
}
fn tidy(words: &str) -> String {
    let w = re!(r"\(\s*·\s*\)|\[\s*·\s*\]", "g").replace(words, "·");
    let w = re!(r"[\s·|•,;:–—-]*·[\s·|•,;:–—-]*", "g").replace(&w, " · ");
    let w = re!(r"^[\s·|•,;:.–—-]+|[\s·|•,;:–—-]+$", "g").replace(&w, "");
    let w = re!(r" · (?=\()", "g").replace(&w, " ").replace(" · ", ", ");
    re!(r"\s+", "g").replace(&w, " ").into_owned()
}
/// At the start of a line, even '3/14' and '2019' are days.
pub fn day_at(line: &str) -> Option<Found> {
    let words: Vec<_> = re!(r"[^\s,]+,?", "g").all(line).take(4).collect();
    for last in words.iter().rev() {
        let start = words[0].start() + re!(r"^[-–—•*(]*").exec(words[0].all())?.end();
        let text = re!(r"[\s:;,–—-]+$").replace(&line[start..last.end()], "");
        if day_of(&text).is_some() {
            let from = len(&line[..start]);
            return Some(Found { text: text.to_string(), from, to: from + len(&text), is_apart: None });
        }
    }
    let d = day_in(line)?;
    Some(Found { text: slice(line, d.from as isize, Some(d.to as isize)).into(), from: d.from, to: d.to, is_apart: None })
}
fn found(m: &Caps<'_>, group: usize) -> Option<Found> {
    let text = m.get(group).filter(|s| !s.is_empty())?;
    Some(Found { text: trim(text).into(), from: len(&m.input()[..m.start()]), to: len(&m.input()[..m.end()]), is_apart: None })
}
/// '@ $3.45/gal'
fn price_in(line: &str) -> Option<Found> {
    re!(r"(?:@|at)? ?((?:(?:us|ca)?\p{Sc} ?\d(?:[\d,]*\d)?(?:\.\d{1,3})?|\d[\d.,]* ?(?:€|£|dollars|bucks|usd|cad|eur)(?![a-z]))|\d\.\d{2,3}) ?(?:\/|per|a) ?(?:gal(?:lon)?|g|l|lit(?:er|re))\b", "iu").exec(line).and_then(|m|found(&m,1)).or_else(||found(&re!(r"@ ?(\p{Sc}? ?\d\.\d{2,3})(?![\d.])","iu").exec(line)?,1))
}
/// With several prices, only the total is what it cost.
fn cost_in(line: &str) -> Option<Found> {
    let all: Vec<_> =
        re!(r"(?:(?:us|ca)?\p{Sc} ?\d(?:[\d,]*\d)?(?:\.\d{1,3})?|\d[\d.,]* ?(?:€|£|dollars|bucks|usd|cad|eur)(?![a-z]))", "giu").all(line).collect();
    let one = if all.len() == 1 {
        &all[0]
    } else {
        all.iter().find(|m| {
            re!(r"\b(?:total|paid|cost|came to|all in|altogether)\W*$", "i").test(&line[..m.start()])
                || re!(r"^ ?(?:total|all in|altogether|out the door)\b", "i").test(&line[m.end()..])
        })?
    };
    let before = re!(r"(?:\b(?:(?:total|paid|cost|came to|all in|altogether|for)\b[\s:=]*)+)$", "i").exec(&line[..one.start()]).map_or(0, |m| len(m.all()));
    let after = re!(r"^ ?(?:total|all in|altogether|out the door|paid|cash)\b", "i").exec(&line[one.end()..]).map_or(0, |m| len(m.all()));
    let mut f = found(one, 0)?;
    f.from -= before;
    f.to += after;
    Some(f)
}
static NOT_NOW: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:every|each|in|after|next|due|until|till|within|another|last(?:ed)?|warranty|good for|only|than|over|under|by)\b\W*(?:\w+\W+)?$",
        "i",
    )
});
/// '84,207 mi', '84k', 'odo 84207' and, if it could be one, '84207'.
fn stand_in(line: &str, takes_bare: bool) -> Option<Found> {
    let mut first = None;
    for m in re!(r"(?<![\w\p{Sc}#./-])(?:(?:at|@) ?)?(?:(?:odo(?:meter)?|mileage|miles?)\b[\s:@=]*)?(~? ?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d)?(?: ?k\b)?(?: ?(?:miles?|mi|kms?|kilometers?)\b)?)(?![\d/%-]|\.\d| ?(?:qts?|quarts?|psi|mm|cca|amps?|w\b|v\b|v6|v8))", "giu").all(line){
let text=m.or(1);
let value=number(&re!(r"[^\d.]","g").replace(text,""))*if re!("k","i").test(&re!("km|kilo","gi").replace(text,"")){1000.}else{1.};
let bare=!re!("^(?:at |@ ?)?[a-z]","i").test(m.all())&&!re!("k|mi","i").test(text);
let other=NOT_NOW.test(&line[..m.start()])||re!(r"^\W*(?:service|check|maintenance|interval|warranty|tune|tires?|points?|miles? (?:service|check|warranty))\b","i").test(&line[m.end()..]);
if !(1000.0..=999999.).contains(&value)||other||(bare&&(!takes_bare||value<10000.||!re!(r"^\W*(?:\d{5,6}|\d{2,3},\d{3})\W*$").test(text))){continue}
if !bare{return found(&m,1)}
if first.is_none(){first=found(&m,1)}
}
    first
}
/// 'A gallon of coolant' isn't gas.
fn volume_in(line: &str, has_price: bool) -> Option<Found> {
    let m = re!(r"(?<![\w.])(\d{1,3}(?:\.\d{1,3})? ?(?:gal(?:lon)?s?|lit(?:er|re)s?|l))\b", "i").exec(line)?;
    if has_price || re!(r"\b(?:gas|fuel|petrol|diesel|fill(?:ed)?(?: |-)?up|filled|regular|unleaded|premium)\b", "i").test(line) { found(&m, 1) } else { None }
}
/// A period ends the name, but not in 'St. Louis Tire'.
const NAME: &str = r"[A-Z0-9][\w'’&-]*(?:\.(?=\w)[\w'’&-]*|(?<=\b(?:[A-Z]|St|Mt|Ft|Dr|Jr|Sr|Bros|Co|Mr|Mrs))\.)*(?: (?:[A-Z&][\w'’&-]*(?:\.(?=\w)[\w'’&-]*|(?<=\b(?:[A-Z]|St|Mt|Ft|Dr|Jr|Sr|Bros|Co|Mr|Mrs))\.)*|of|and|the))*";
static SHOP_WORDS: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^(?!(?:driver|passenger|manufacturer|dad|mom)\b)[A-Z]\w*['’]s [A-Z]|\b(?:auto(?:motive)?|garage|motors?|tires?|lube|mufflers?|exhaust|radiator|body|towing|express|center|service|shop|dealer(?:ship)?|repairs?|brakes?|mechanics?|customs|collision|glass|transmissions?|honda|toyota|ford|chevrolet|chevy|gmc|buick|nissan|subaru|hyundai|kia|mazda|jeep|dodge|ram|bmw|volkswagen|vw|lexus|acura)\b",
        "i",
    )
});
/// A shop the owner knows, or '… at Desert Auto', or 'New tires - Desert Tire'.
pub fn shop_in(line: &str, shops: &[String]) -> Option<Found> {
    let lower = line.to_lowercase();
    let mut known: Vec<_> = shops.iter().filter(|s| len(s) > 2).collect();
    known.order_by_key(|s| std::cmp::Reverse(len(s)));
    for name in known {
        let key = name.to_lowercase();
        let word = |b: &u8| b.is_ascii_alphanumeric() || *b == b'_';
        if !lower.char_indices().any(|(i, _)| {
            lower[i..].starts_with(&key) && !lower.as_bytes()[..i].last().is_some_and(word) && !lower.as_bytes().get(i + key.len()).is_some_and(word)
        }) {
            continue;
        }
        let from = len(&lower[..lower.find(&key)?]);
        let prefix = slice(line, 0, Some(from as isize));
        let before = re!(r"(?:[-–—·(,@]|\b(?:at|by))\s*$", "i").exec(prefix);
        return Some(Found {
            text: name.clone(),
            from: before.as_ref().map_or(from, |m| len(&prefix[..m.start()])),
            to: from + len(name),
            is_apart: Some(before.is_some()),
        });
    }
    let named = re!(format!(r"(?:\b(?:[Aa]t|[Bb]y)|@) (?:the )?({NAME})")).exec(line);
    if let Some(m) = named
        && !re!(r"^\d").test(m.or(1))
        && jobs_in(m.or(1)).is_empty()
    {
        return Some(Found { is_apart: Some(true), ..found(&m, 1)? });
    }
    let behind = re!(format!(r"(?:\s[-–—·]\s+|\(|,\s+)({NAME})\)?\W*$")).exec(line)?;
    let name = behind.or(1);
    if name.contains(' ') && SHOP_WORDS.test(name) && jobs_in(name).is_empty() { Some(Found { is_apart: Some(true), ..found(&behind, 1)? }) } else { None }
}
bridge! {
    "listIn" => |given| say(list_in(&given.get(0)?, &given.get::<Vec<String>>(1)?)),
    "wholeOf" => |given| say(whole_of(&given.get::<Vec<String>>(0)?)),
    "sheetOfLines" => |given| say(sheet_of_lines(&given.get::<Vec<Line>>(0)?, given.get(1)?, &given.get::<Vec<String>>(2)?)),
    "withStandsApart" => |given| say(with_stands_apart(given.get(0)?)),
    "withWordsRead" => |given| say(with_words_read(given.get(0)?, &given.get::<Vec<String>>(1)?)),
    "remarkIn" => |given| say(remark_in(&given.get(0)?, &given.get::<String>(1)?, &given.get::<Vec<String>>(2)?)),
    "saidIn" => |given| say(said_in(&given.get::<String>(0)?, &given.get::<Vec<String>>(1)?, given.get::<Option<bool>>(2)?.unwrap_or(true))),
    "dayAt" => |given| say(day_at(&given.get::<String>(0)?)),
    "shopIn" => |given| say(shop_in(&given.get::<String>(0)?, &given.get::<Vec<String>>(1)?)),
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn position_and_words_in_a_single_line() {
        let text = "• 3/14/2024 Oil change at Desert Auto";
        let day = day_at(text).expect("a day");
        assert_eq!((day.from, day.to, day.text.as_str()), (1, 11, " 3/14/2024"));
        let shop = shop_in(text, &[]).expect("a shop");
        assert_eq!((shop.from, shop.to, shop.text.as_str(), shop.is_apart), (23, 37, "Desert Auto", Some(true)));
        let line = TableLine { at: 4, cells: vec![text.into()], ..Default::default() }.into();
        let sheet = sheet_of_lines(&[line], vec![], &[]);
        assert_eq!(sheet.lines[0].cells, [" 3/14/2024", "", "Oil change", "Desert Auto", "", "", ""]);
    }
}
