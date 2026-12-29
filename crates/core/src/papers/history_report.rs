//! The reports that big services sell to people who want to buy a used car. Between titles, sales and good advice, they have what shops did to it.
use super::{
    history_columns::{is_whole, parts_of},
    history_events::{Event, events_in},
    history_grid::{READABLE, blurred_in},
    history_heads::Bit,
    history_letters::letters_of,
    history_stacked::stacked_in,
    history_told::{Item, OF_REPORT, Topic, is_picture, recall_in},
    history_words::{BELOW_NAME, is_address, is_state, is_town, without_town},
    paper::{About, Listed, Listing},
    table_days::{Dated, Told, day_of, days_of, order_of},
    table_entries::{Entry, in_pieces, is_office},
    table_groups::group_by,
    table_numbers::amount_of,
    table_work::work_in,
    visit_lines::{CLEAR, LEGIBLE, Line},
    visit_text::{name_of, sentence_of},
};
use crate::{
    format::{Units, to_km},
    js::{
        Re,
        text::{slice, trim},
    },
    name::{name_from, read_name},
    records::{self, DoneBy, Entry as Record},
    vin::without_vin,
};
use std::collections::HashSet;

/// `null` if a paper is no such report.
pub fn report_in(lines: &[Line], about: &About) -> Option<Listing> {
    let mut signs = HashSet::new();
    let is_surely = lines.iter().any(|l| {
        signs.extend(ON_EVERY_PAGE.matches(&l.text.to_lowercase()).into_iter().map(str::to_owned));
        signs.len() > 2
    });
    if !is_surely && lines.iter().filter(|l| OF_REPORT.test(&l.text)).take(2).count() < 2 {
        return None;
    }
    let (car, from) = (car_on_top(lines), writer_of(lines));
    let furniture = furniture_on(lines, [car.as_deref(), from.as_deref()]);
    let own: Vec<_> = lines.iter().filter(|line| !furniture.contains(&line.at)).cloned().collect();
    let parts = parts_of(&own);
    let letters = letters_of(lines);
    let events = if !parts.is_empty() { events_in(&parts, &letters) } else { stacked_in(&own, &letters) };
    // Its summary and its explanations are full of days and work, and none of that is a visit.
    if parts.is_empty() && events.is_empty() {
        return is_surely.then(Listing::default);
    }
    let said = |unit: &Re| lines.iter().filter(|l| unit.test(&l.text)).count();
    let (miles, kilometers) = (said(re!(r"\bmi(?:les)?\b", "i")), said(re!(r"\bkm\b|\bkilomet", "i")));
    let units = if miles == kilometers {
        about.units
    } else if miles > kilometers {
        Units::Us
    } else {
        Units::Metric
    };
    let days = days_in(&events, &About { units, ..about.clone() });
    let blurred = blurred_in(lines);
    let mut entries = vec![];
    let mut left = vec![];
    for (event, day) in events.iter().zip(days) {
        if let Some(day) = day.filter(|_| !blurred.contains(&event.line.page)) {
            let (found, is_clear) = entries_of(event, &day, units);
            for mut entry in found.into_iter().flat_map(in_pieces) {
                entry.line = Some(event.line.at as f64);
                entry.car = car.clone();
                entries.push(entry)
            }
            if !is_clear {
                left.push(event.line.at as f64)
            }
        } else if event.items.iter().any(|i| COUNTS.contains(&i.topic) || (event.is_dated && i.topic == Topic::Other)) {
            left.push(event.line.at as f64)
        }
    }
    Some(Listing { from, entries: settled(entries, &events), left, ..Listing::default() })
}
/// What the owner should know of, even if nobody can tell when it was.
const COUNTS: &[Topic] = &[Topic::Work, Topic::Serviced, Topic::Harm, Topic::Recall];
/// Three of these are on every page of a report, and on no other paper.
static ON_EVERY_PAGE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:vehicle serviced|vehicle offered for sale|motor vehicle dep\w*|(?:title|registration) (?:issued|or registration|event)|titled or registered|odometer reading reported|purchase reported|owner reported|(?:accident|damage) reported|total loss (?:reported|vehicle)|recent service highlights|damage severity scale|(?:ownership|additional|detailed|title) history|no (?:issues|recalls?|total loss|airbag deployment|open recalls|structural damage|accidents?) (?:reported|indicated)|service history records?|retail value|event date|data source|recall (?:date|type)|campaign description)\b",
        "g",
    )
});
fn writer_of(lines: &[Line]) -> Option<String> {
    let all = lines.iter().map(|l| l.text.as_str()).collect::<Vec<_>>().join("\n");
    if re!(r"\bcarfax\b", "i").test(&all) {
        Some("CARFAX".into())
    } else if re!(r"\bautocheck\b", "i").test(&all) {
        Some("AutoCheck".into())
    } else {
        re!(r"\b([A-Z]{5,}|[A-Z][a-z]+[A-Z][a-z]+)[™®]?\s+Vehicle History Report\b").exec(&all)?.get(1).map(str::to_owned)
    }
}
static PRINTED: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"https?:\/\/|\bpage \d+ of ?\d+\b|^\W*\d{1,2}\/\d{1,2}\/\d{2,4},? +\d{1,2}:\d\d", "i"));
/// A shop has no more than 'www.springfieldauto.com' below its name.
static FROM_WEB: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*(?:[\w-]+\.)+[a-z]{2,8}\/\S", "i"));
static PAGE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"^\W*(?:page )?\d{1,2} ?(?:of|\/) ?\d{1,2}\W*$", "i"));

/// What stands on every page around the report, and what a browser prints there. `names` are those of the car and the report.
fn furniture_on(lines: &[Line], names: [Option<&str>; 2]) -> HashSet<usize> {
    let pages = group_by(lines, |line, _| line.page.to_bits());
    let edges: Vec<_> = pages.values().filter(|page| page.len() > 5).flat_map(|page| page[..2].iter().chain(&page[page.len() - 2..])).copied().collect();
    let like = group_by(edges.iter().copied(), |line, _| line.text.as_str());
    let is_around = |line: &&Line| {
        like[line.text.as_str()].len() as f64 >= 2f64.max(0.6 * pages.len() as f64)
            || line.cells.iter().all(|cell| is_whole(day_of(&cell.text)) || PAGE.test(&cell.text) || FROM_WEB.test(&cell.text))
            || line.cells.iter().any(|cell| {
                without_vin(&cell.text) != cell.text
                    || names.contains(&Some(cell.text.as_str()))
                    || (names[0].is_some() && called(&cell.text).as_deref() == names[0])
            })
    };
    lines.iter().filter(|l| is_picture(&l.text) || PRINTED.test(&l.text)).chain(edges.into_iter().filter(is_around)).map(|l| l.at).collect()
}

// Entries

fn days_in(events: &[Event], about: &About) -> Vec<Option<Told>> {
    let dated: Vec<_> = events
        .iter()
        .map(|e| Dated { day: e.day, stand: e.stand.as_ref().and_then(|s| amount_of(&s.text, false)).map(|a| a.value), ..Default::default() })
        .collect();
    let order = order_of(&dated, about);
    let days = days_of(&dated, order.day_first && (order.is_shown || about.units == Units::Metric), &about.today, None);
    let known: Vec<_> = days.iter().flatten().map(|day| &day.on).collect();
    let is_down = known.len() > 1 && known.first() > known.last();
    days.iter()
        .enumerate()
        .map(|(index, day)| {
            let sure = events[index].sure;
            let day = day.as_ref().filter(|_| sure >= LEGIBLE)?;
            // The days stand in their order, so one that doesn't fit in was misread.
            let before = days[..index].iter().rev().flatten().next().map_or(&day.on, |d| &d.on);
            let after = days[index + 1..].iter().flatten().next().map_or(&day.on, |d| &d.on);
            let (from, to) = if is_down { (after, before) } else { (before, after) };
            Some(Told { on: day.on.clone(), is_sure: day.is_sure && sure >= CLEAR && !(from <= to && (&day.on < from || &day.on > to)) })
        })
        .collect()
}

/// `isClear` is false if there is something in it that nobody could make sense of.
fn entries_of(event: &Event, day: &Told, units: Units) -> (Vec<Entry>, bool) {
    use Topic::*;
    let items = &event.items;
    let those = |topics: &[Topic]| items.iter().filter(|i| topics.contains(&i.topic)).collect::<Vec<_>>();
    let has = |topic| items.iter().any(|i| i.topic == topic);
    let stand = event.stand.as_ref();
    let odometer = stand.filter(|s| s.sure >= LEGIBLE).and_then(|s| amount_of(&s.text, false)).map(|a| to_km(a.value, units));
    let is_doubted = stand.is_some_and(|s| s.sure < CLEAR || has(Rollback));
    let unsure = |mut entry: Entry, more: &[(bool, &str)]| {
        let mut all = vec![];
        if !day.is_sure {
            all.push("on".to_owned())
        }
        all.extend(more.iter().filter(|(b, _)| *b).map(|(_, s)| s.to_string()));
        entry.unsure = (!all.is_empty()).then_some(all);
        entry
    };
    let mut found = vec![];
    let recall = recall_in(items);
    let (work, is_serviced) = (has(Work), has(Serviced));
    if work || is_serviced {
        let own = those(&[Work, Other]);
        let is_hard = own.iter().any(|i| i.sure < READABLE);
        let descriptions = if own.is_empty() { those(&[Serviced]) } else { own };
        let mut words: Vec<_> = descriptions.iter().map(|i| sentence_of(&i.text)).collect();
        if let Some(r) = &recall {
            words.push(r.text.clone())
        }
        let (done_by, shop, hard_shop) = shop_in(&event.source);
        let told = work_in(&words.join("; "));
        let filled = records::Work { on: day.on.clone(), odometer, jobs: told.jobs, title: told.title, text: told.text, done_by, shop, ..Default::default() };
        found.push(unsure(Entry::new(filled, None), &[(is_doubted, "odometer"), (is_hard, "jobs"), (hard_shop, "shop")]))
    } else if let Some(odometer) = odometer {
        found.push(unsure(Entry::new(records::Mileage { on: day.on.clone(), odometer, ..Default::default() }, None), &[(is_doubted, "odometer")]))
    }
    let note = |items: &[&Item]| unsure(Entry::new(records::Note { on: Some(day.on.clone()), text: text_of(items), ..Default::default() }, None), &[]);
    if has(Harm) {
        let topics: &[Topic] = if work || is_serviced { &[Harm] } else { &[Harm, Other] };
        found.push(note(&those(topics)))
    }
    if !work {
        if let Some(r) = recall {
            found.push(Entry::new(records::Todo { text: r.text, job: Some("recall".into()), ..Default::default() }, None))
        } else if has(Recall) {
            found.push(note(&those(&[Recall, Other])))
        }
    }
    let is_clear = !has(Other) || found.iter().any(|e| !matches!(e.filled, Record::Mileage(_))) || has(Filed);
    (found, is_clear)
}
fn text_of(items: &[&Item]) -> String {
    let words = items.iter().map(|i| sentence_of(&i.text)).collect::<Vec<_>>().join(". ");
    re!(r"([.!?])\. ", "g").replace(&words, "$1 ").into_owned()
}
static STATE: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r" (?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|P[AR]|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])$|, ?[\w|]{1,2}$",
        "",
    )
});
/// 'Service Facility' is all that some reports tell.
static ANY_SHOP: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"^(?:(?:independent|other|service|repair|dealer|maintenance|inspection) )*(?:source|facility|shop|records?|provider|center)$", "i")
});
fn shop_in(source: &[Bit]) -> (Option<DoneBy>, Option<String>, bool) {
    let end = source.iter().enumerate().position(|(i, b)| {
        is_address(&b.text) || BELOW_NAME.test(&b.text) || (i > 0 && (STATE.test(&b.text) || is_town(&b.text, source.get(i + 1).map_or("", |b| &b.text))))
    });
    let own = &source[..end.unwrap_or(source.len())];
    let words = own.iter().map(|b| b.text.as_str()).collect::<Vec<_>>().join(" ");
    let name = name_of(&without_town(&without_vin(&words)));
    let name = slice(&name, 0, Some(120));
    if is_office(name) || is_state(name) {
        return (None, None, false);
    }
    let is_named = re!(r"[a-z]{2}", "i").test(name) && !ANY_SHOP.test(name);
    (Some(DoneBy::Shop), is_named.then(|| name.to_owned()), is_named && own.iter().any(|b| b.sure < READABLE))
}

/// Leaves out what is said twice, and what is done by now.
fn settled(entries: Vec<Listed>, events: &[Event]) -> Vec<Listed> {
    let works: Vec<_> = entries.iter().filter_map(|e| if let Record::Work(w) = &e.filled { Some(w.clone()) } else { None }).collect();
    let fixed: Vec<_> = events.iter().filter(|e| e.items.iter().any(|i| i.topic == Topic::Work && re!(r"\brecall?s?\b", "i").test(&i.text))).collect();
    let numbers: HashSet<_> = fixed.iter().filter_map(|e| recall_in(&e.items)).flat_map(|r| r.numbers).collect();
    let mut seen = HashSet::new();
    entries
        .into_iter()
        .filter_map(|entry| {
            let key = serde_json::to_string(&(entry.kind(), &entry.filled)).ok()?;
            if !seen.insert(key) {
                return None;
            }
            if let Record::Mileage(m) = &entry.filled {
                return (!works.iter().any(|w| w.on == m.on && w.odometer.unwrap_or(0.) >= m.odometer)).then_some(entry);
            }
            let Record::Todo(todo) = &entry.filled else { return Some(entry) };
            let event = events.iter().find(|e| Some(e.line.at as f64) == entry.line)?;
            if recall_in(&event.items)?.numbers.iter().any(|n| numbers.contains(n)) {
                return None;
            }
            // One of them was fixed later, and nobody knows which one.
            let is_maybe_done = fixed.iter().any(|e| e.line.at > event.line.at && recall_in(&e.items).is_none());
            if is_maybe_done {
                let mut note = Listed::new(records::Note { text: todo.text.clone(), ..Default::default() }, entry.line);
                note.car = entry.car;
                Some(note)
            } else {
                Some(entry)
            }
        })
        .collect()
}

// The car

static BODY: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"\b(?:\d ?(?:dr|doors?|d)|sedan|suv|coupe|wagon|hatchback|convertible|pickup|van|\d\.\d ?l|v\d|gasoline|diesel|hybrid)\b", "i")
});

/// It stands above its VIN: '2015 SUBARU' and below that 'OUTBACK LIMITED'.
fn car_on_top(lines: &[Line]) -> Option<String> {
    let vin = re!(r"^\W*vin\b", "i");
    if let Some((at, edge)) = lines.iter().enumerate().find_map(|(at, l)| l.cells.iter().find(|c| vin.test(&c.text)).map(|c| (at, c.left))) {
        let above: Vec<_> = lines[at.saturating_sub(5)..at]
            .iter()
            .filter(|l| l.page == lines[at].page)
            .filter_map(|l| l.cells.iter().find(|c| (c.left - edge).abs() < 0.02).map(|c| c.text.as_str()))
            .collect();
        if let Some(from) = above.iter().rposition(|s| re!(r"^(?:19|20)\d\d [A-Z]", "i").test(s)) {
            let joined = std::iter::once(above[from]).chain(above[from + 1..].iter().copied().filter(|s| !BODY.test(s))).collect::<Vec<_>>().join(" ");
            if let Some(car) = called(&joined) {
                return Some(car);
            }
        }
    }
    lines.iter().flat_map(|l| &l.cells).find_map(|c| called(re!(r"\b(?:19|20)\d\d [A-Z][^:(|,]{3,50}(?=$|[:(|,])", "i").exec(&c.text)?.all()))
}
fn called(name: &str) -> Option<String> {
    let name = read_name(&re!(r" *(?:\bvin\b|…).*$", "i").replace(&without_vin(slice(name, 0, Some(120))), ""));
    // 'CIVIC LX/EX/SI' has every kind that there is.
    let own = re!(r" ?\S*\/.*$").replace(&name.model, "");
    let own = trim(&own);
    let (year, make) = (name.year.as_deref()?, name.make.as_deref()?);
    (!own.is_empty()).then(|| name_from(Some(year), Some(make), Some(own)))
}

bridge! {
    "reportIn" => |given| say(report_in(&given.get::<Vec<Line>>(0)?, &given.get(1)?)),
}
