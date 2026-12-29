use super::{
    history_columns::{WITH_DAY, is_whole},
    history_events::Event,
    history_heads::{Bit, is_words},
    history_letters::Letters,
    history_told::{PICTURE, Topic, is_picture, items_in},
    history_words::{BELOW_NAME, is_address, stand_in},
    table_days::day_of,
    visit_lines::{Line, clearness, legibility, place},
};
use crate::js::{Re, text::trim};
use std::sync::LazyLock;

/// On a phone, there is no place for columns: below 'Event Date - 05/07/2015' stand
/// 'Odometer - 7', 'Data Source - Service Facility' and 'Details - Oil changed'.
pub fn stacked_in(lines: &[Line], letters: &Letters) -> Vec<Event> {
    lines
        .chunk_by(|_, l| !l.cells.iter().any(|c| IS_HEADING.test(&c.text)))
        .filter(|section| !section.iter().any(|l| IN_SHORT.test(&l.text) || is_row(l)))
        .flat_map(|section| events_below(section, letters))
        .collect()
}

/// What stands above the events of each owner, or between the parts of a summary.
static IS_HEADING: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^\W*(?:(?:19|20)\d\d|(?:owner|event) \d+\b.*|(?:purchased|owned from|usage|type|where)\b *:.*|(?:[a-z/&-]+ ){1,4}(?:history|highlights|(?:history|value) report)|key services performed\b.*|service (?:&|and) comments?.*)\W*$",
        "i",
    )
});
/// Below it, each day stands behind what was done.
static IN_SHORT: LazyLock<Re> = LazyLock::new(|| Re::new(r"\bservice highlights\b|\bkey services performed\b", "i"));

fn events_below(lines: &[Line], letters: &Letters) -> Vec<Event> {
    let mut events: Vec<Event> = vec![];
    for (line, field, bit) in labeled(lines) {
        let first = WITH_DAY.exec(&bit.text).map_or("", |m| m.all());
        let on = day_of(first);
        let rest = trim(&bit.text[first.len()..]);
        if is_whole(on) && matches!(field, None | Some(Field::Day)) && (rest.is_empty() || stand_in(rest).is_some()) {
            let stand = if rest.is_empty() { None } else { stand_in(rest).map(|text| Bit { text, sure: bit.sure }) };
            events.push(Event {
                line: line.clone(),
                day: on,
                is_dated: true,
                sure: bit.sure,
                stand,
                source: vec![],
                told: vec![],
                items: vec![],
                lefts: vec![],
            })
        } else if let Some(open) = events.last_mut() {
            let topic = items_in(std::slice::from_ref(&bit)).first().map(|i| i.topic);
            let stand = match field {
                Some(Field::Stand) => Some(bit.text.clone()),
                Some(_) => None,
                None => stand_in(&bit.text),
            };
            let is_name = BELOW_NAME.test(&bit.text) || is_address(&bit.text) || open.told.is_empty() && topic == Some(Topic::Other);
            if let Some(text) = stand.filter(|s| !s.is_empty())
                && open.stand.is_none()
            {
                open.stand = Some(Bit { text, ..bit })
            } else if field == Some(Field::Source) || field.is_none() && is_name {
                open.source.push(bit)
            } else if field != Some(Field::Place) && topic != Some(Topic::Aside) {
                open.told.push(bit)
            }
        }
    }
    for event in &mut events {
        event.mend(letters)
    }
    events
}

/// In a table that nobody understood, a day has something else beside it.
fn is_row(line: &Line) -> bool {
    line.cells.iter().any(|c| is_whole(day_of(&c.text)))
        && line
            .cells
            .iter()
            .any(|c| !is_whole(day_of(&c.text)) && !LABEL.test(&c.text) && !IS_HEADING.test(&c.text) && stand_in(&c.text).is_none() && !is_picture(&c.text))
}
static LABEL: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^\W*(?:event |data )?(date|odometer|mileage|source|location|details?|comments?)(?: reading)?\b(?: *[-–—:]+ *| *$)", "i"));
#[derive(Clone, Copy, PartialEq, Eq)]
enum Field {
    Day,
    Stand,
    Source,
    Place,
    Told,
}

fn labeled(lines: &[Line]) -> Vec<(&Line, Option<Field>, Bit)> {
    // A label can also stand above what it is for.
    let mut above = None;
    let mut out = vec![];
    for line in lines {
        for c in &line.cells {
            let label = LABEL.exec(&c.text);
            let word = label.as_ref().map_or("", |m| m.or(1)).to_ascii_lowercase();
            let rest = &c.text[label.as_ref().map_or(0, |m| m.end())..];
            let words = PICTURE.replace(rest, "");
            let text = trim(&words);
            let field = match word.as_str() {
                "date" => Some(Field::Day),
                "odometer" | "mileage" => Some(Field::Stand),
                "source" => Some(Field::Source),
                "location" => Some(Field::Place),
                "detail" | "details" | "comment" | "comments" => Some(Field::Told),
                _ => above,
            };
            if text.is_empty() {
                above = field;
                continue;
            }
            above = None;
            let p = place(line, c.from, c.to);
            let sure = if is_words(text) { legibility(&p) } else { clearness(&p) };
            out.push((line, field, Bit { text: text.into(), sure }))
        }
    }
    out
}

#[test]
fn reads_labels_beside_or_above_their_values() {
    use super::{history_events::report_lines, history_letters::letters_of, history_told::Topic};
    let lines = report_lines(&[
        &["Event Date - 05/07/2015"],
        &["Odometer - 7"],
        &["Data Source - Rose Auto"],
        &["Location - Town"],
        &["Details - Oil changed"],
        &["Event Date"],
        &["06/12/2016"],
        &["Details - Battery replaced"],
    ]);
    let events = stacked_in(&lines, &letters_of(&lines));
    assert_eq!(events.len(), 2);
    assert_eq!(events[0].stand.as_ref().map(|b| b.text.as_str()), Some("7"));
    assert_eq!(events[0].source.len(), 1);
    assert_eq!(events[0].source[0].text, "Rose Auto");
    assert_eq!(events[0].items[0].text, "Oil changed");
    assert_eq!(events[1].day.and_then(|d| d.pair), Some([6., 12.]));
    assert_eq!(events[1].items[0].text, "Battery replaced");
    assert_eq!(events[1].items[0].topic, Topic::Work);
    assert!(events[1].stand.is_none() && events[1].lefts.is_empty());
}
bridge! {}
