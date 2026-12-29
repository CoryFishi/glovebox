//! Which jobs were done, by all that was said about them.

use super::{
    job_words::{Deed, Mention, are_pads, jobs_wanted, mentions_in, names_pads, names_part},
    paper::Said,
    visit_headings::Zone,
    visit_items::{Item, SET_OF_TIRES, are_tires, is_only_tires, legibility_of, pieces_of},
    visit_kind::{Topic, Trade},
    visit_lines::{legibility, pieces_at, place, says, shape_of},
    visit_moods::{Mood, moods_of},
    visit_parts::side_of,
    visit_told::{Meaning, Told},
};
use crate::js::{Re, text::len};
use indexmap::IndexMap;
use serde::Deserialize;
use std::{collections::HashSet, sync::LazyLock};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Findings {
    told: Vec<Told>,
    topic: Option<Topic>,
    trade: Option<Trade>,
    /// The jobs that what was bought is enough for. Two gallons of coolant weren't only topped up.
    enough: Enough,
    /// The paper calls itself an offer and a bill.
    is_doubtful: bool,
    /// It was printed before the work and says what is to be done.
    is_order: bool,
}
#[derive(Deserialize)]
struct Enough {
    #[serde(rename = "$set")]
    jobs: Vec<String>,
}

struct Witness<'a> {
    told: &'a Told,
    mention: Mention,
    /// How well it proves the job.
    proof: u8,
}

/// It says so or was charged, the part of it was charged, or only some of the fluid was.
const DONE: u8 = 3;
const FITTED: u8 = 2;
const LISTED: u8 = 1;
/// Things nobody pays for on the bill of a workshop without getting them fitted. A liter of something may only have been topped up.
const FITTING: &[&str] = &[
    "oil",
    "air-filter",
    "cabin-filter",
    "fuel-filter",
    "spark-plugs",
    "timing-belt",
    "drive-belt",
    "battery",
    "key-battery",
    "wipers",
    "front-pads",
    "rear-pads",
    "new-tires",
    "bulb",
    "tire-pressure",
    "software",
];
/// Only looking belongs to every visit. It counts if somebody writes it down as done.
const CHECKS: &[&str] =
    &["look-over", "inspection", "battery-check", "brake-check", "belt-check", "cooling-check", "chassis-check", "exhaust-check", "seat-belts"];
/// A card or a certificate is about nothing else.
const PAPERS: &[&str] = &["insurance", "registration"];
/// Whoever takes an engine apart fills it again. The oil for that is a part of the repair and no oil change.
static OPENED: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "lifter",
        "lifters",
        "head gasket",
        "head gaskets",
        "cylinder head",
        "cylinder heads",
        "timing chain",
        "timing chains",
        "timing cover",
        "oil pan gasket",
        "oil pan reseal",
        "replace oil pan",
        "replaced oil pan",
        "oil pan replacement",
        "oil pump",
        "camshaft",
        "camshafts",
        "crankshaft",
        "main seal",
        "short block",
        "long block",
        "piston",
        "pistons",
        "replace engine",
        "replaced engine",
        "install engine",
        "installed engine",
        "engine replacement",
        "engine replaced",
        "engine installed",
        "engine assembly",
        "engine overhaul",
        "new engine",
        "used engine",
        "rebuild engine",
        "engine rebuild",
        "install new engine",
        "replace the engine",
        "replaced the engine",
    ])
});
const REFILLED: [&str; 2] = ["oil", "coolant"];

/// Jobs of which the paper says somewhere that nobody wanted or needed them.
fn declined_in(told: &[Told]) -> HashSet<String> {
    told.iter()
        .filter(|one| {
            (one.is == Meaning::Wants && one.moods.contains(&Mood::Not))
                || (one.is == Meaning::None
                    && one.moods.contains(&Mood::Never)
                    && !matches!(one.zone, Some(Zone::Terms | Zone::Said))
                    && !re!(r#"\bno charge"#, "i").test(&one.text))
        })
        .flat_map(|one| jobs_wanted(&one.text))
        .collect()
}

pub fn jobs_of(told: &[Told], topic: Option<&Topic>, trade: Option<Trade>, enough: &[String], is_doubtful: bool, is_order: bool) -> Vec<Said<String>> {
    if let Some(topic) = topic.filter(|t| PAPERS.contains(&t.job.as_str())) {
        return vec![about_topic(topic)];
    }
    let declined = declined_in(told);
    // 'Air filter - DECLINED', and somewhere else a line for it with 0.00: that is only a line of the form.
    let meant = |w: &Witness| {
        !declined.contains(&w.mention.job)
            || w.mention.past
            || w.told.moods.contains(&Mood::Done)
            || (w.told.item.price.unwrap_or_default() > 0. && w.told.item.is_charged != Some(false))
    };
    let mut by_job: IndexMap<String, Vec<Witness>> = IndexMap::new();
    for witness in witnesses_of(told, trade, enough, is_order).into_iter().filter(meant) {
        by_job.entry(witness.mention.job.clone()).or_default().push(witness)
    }
    for job in REFILLED {
        // What the owner has paid for is new, whatever else was done.
        let inside = |w: &Witness| {
            w.mention.how == Deed::Named
                && w.told.item.price.unwrap_or_default() == 0.
                && told
                    .iter()
                    .any(|one| one.section == w.told.section && !matches!(one.is, Meaning::Wants | Meaning::None) && OPENED.test(&shape_of(&one.text)))
        };
        if by_job.get(job).is_some_and(|all| all.iter().all(inside)) {
            by_job.shift_remove(job);
        }
    }
    // A test looks at many things, and all of it together is the test.
    if topic.is_some() {
        by_job.retain(|job, _| !CHECKS.contains(&job.as_str()))
    }
    // 'Visual inspection  PASS' is a step of a smog test.
    if by_job.contains_key("inspection")
        && by_job
            .get("look-over")
            .is_some_and(|all| all.iter().all(|w| re!(r#"\bvisual\b"#, "i").test(&w.told.item.text) && w.told.item.price.unwrap_or_default() == 0.))
    {
        by_job.shift_remove("look-over");
    }
    // New tires come with all rotations to come. None of them was done today.
    if by_job.contains_key("new-tires")
        && by_job.get("tire-rotation").is_some_and(|all| all.iter().all(|w| re!(r#"\blife(?:time)?\b"#, "i").test(&w.told.item.text)))
    {
        by_job.shift_remove("tire-rotation");
    }
    // Whoever buys winter tires gets them mounted, and whoever has them put on for the season gets no new ones.
    if let (Some(bought), Some(swapped)) = (by_job.get("new-tires"), by_job.get("tire-swap")) {
        if bought.iter().all(|w| w.mention.how == Deed::Mount) {
            by_job.shift_remove("new-tires");
        } else if swapped.iter().all(|w| w.mention.how != Deed::Swap) {
            by_job.shift_remove("tire-swap");
        }
    }
    let unclear = !is_engine_filter(by_job.get("air-filter").map(Vec::as_slice), by_job.get("cabin-filter").map(Vec::as_slice));
    // The work was about the filter of the cabin, and this is the part for it.
    if unclear && by_job.get("air-filter").is_some_and(|all| all.iter().all(|w| w.mention.is_vague == Some(true))) {
        by_job.shift_remove("air-filter");
    }
    let points = if topic.is_some() { vec![] } else { points_of(told) };
    // One point of a long list is no job of its own, unless something was really tested.
    by_job.retain(|job, all| {
        !(CHECKS.contains(&job.as_str()) && job != "look-over" && all.iter().all(|w| points.contains(&w.told.item) && !TESTED.test(&w.told.item.text)))
    });
    let mut jobs = vec![];
    if let Some(topic) = topic.filter(|t| !by_job.contains_key(&t.job)) {
        jobs.push(about_topic(topic))
    }
    let looked = !by_job.contains_key("look-over") && !points.is_empty();
    for (value, witnesses) in by_job {
        if let Some(mut said) = proven_by(&witnesses, declined.contains(&value)) {
            if value == "air-filter" && unclear {
                said.sure = false
            }
            jobs.push(said);
        }
    }
    if looked {
        jobs.push(look_over(&points))
    }
    if is_doubtful {
        for job in &mut jobs {
            job.sure = false
        }
    }
    jobs
}

/// Many bills call the filter of the cabin just 'air filter' in one of its two lines, the one for the work or the one for the part.
fn is_engine_filter(engine: Option<&[Witness]>, cabin: Option<&[Witness]>) -> bool {
    let (Some(engine), Some(cabin)) = (engine, cabin) else { return true };
    if engine.iter().any(|w| re!(r#"\b(?:eng(?:ine)?|motor|cleaner|clnr|intake)\b"#, "i").test(&w.told.text)) {
        return true;
    }
    let part = |w: &Witness| w.mention.how == Deed::Named;
    !(engine.iter().all(part) && !cabin.iter().any(part) || cabin.iter().all(part) && !engine.iter().any(part))
}

static ANY_PADS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:brake|brk|disc|ceramic|metallic)\b[^.;]*\bpads?\b(?! (?:wear|sensors?|slides?|sliders?|hardware|clips?|pins?|grease|lube))|\bpads? ?(?:and|&|\+|\/) ?rotors?\b|\bbrake job\b"##,
        "i",
    )
});
static NEW_PADS: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r##"\b(?:replaced?|install(?:ed)?|new)\b[^.;]{0,30}\bpads?\b(?! (?:wear|sensors?|slides?|sliders?|hardware|clips?|pins?|grease|lube))|\bpads?\b[^.;]{0,20}\b(?:replaced|installed)\b"##,
        "i",
    )
});
static NOT_NEW: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:clean|lub|adjust|inspect|check|measur|sensor)"##, "i"));
static PADS_AT: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\b(?:(?:brake|brk|disc|ceramic|semi-?metallic|metallic|organic) )*(?:pads?|shoes?|job)\b"##, "i"));
/// With a side, 'pads thin, replaced hoses' would say just as little about new ones.
fn is_about_pads(text: &str) -> bool {
    (ANY_PADS.test(text) || NEW_PADS.test(text)) && !NOT_NEW.test(text) && are_pads(&PADS_AT.replace(text, "front $&"))
}

/// 'Brake pads  189.00': they are in front or in the rear, and only the owner can tell.
pub fn with_pads(mut jobs: Vec<Said<String>>, told: &[Told]) -> Vec<Said<String>> {
    let paid = |one: &Told| (one.item.price.unwrap_or_default() > 0. && one.item.is_charged != Some(false)) || one.moods.contains(&Mood::Done);
    if jobs.iter().any(|j| matches!(j.value.as_str(), "front-pads" | "rear-pads")) {
        return jobs;
    }
    let Some((index, pads)) = told
        .iter()
        .enumerate()
        .find(|(_, one)| one.is == Meaning::Did && if one.zone == Some(Zone::Note) { names_pads(&one.text) } else { paid(one) && is_about_pads(&one.text) })
    else {
        return jobs;
    };
    let from = pieces_of(&pads.item, Some(pads.from), Some(pads.to));
    // 'Found front pads at 2 mm. Installed new pads.'
    let found = side_of(
        &told[..index]
            .iter()
            .filter(|one| {
                one.section == pads.section
                    && one.is != Meaning::None
                    && (one.is == Meaning::Wants || one.moods.contains(&Mood::Looked) || one.moods.contains(&Mood::Bad))
                    && !one.moods.contains(&Mood::Not)
                    && re!(r#"\bpads?\b"#, "i").test(&one.text)
            })
            .map(|one| format!("brake {}", one.text))
            .collect::<Vec<_>>(),
    );
    if let Some(found) = found
        && !(if found == "front-pads" { re!(r#"\b(?:rear|rr)\b"#, "i") } else { re!(r#"\b(?:front|frt)\b"#, "i") }).test(&pads.text)
    {
        jobs.push(Said::new(found, from, pads.moods.contains(&Mood::Done) && legibility_of(&pads.item, Some(pads.from), Some(pads.to)) > 0.8));
        return jobs;
    }
    // New rotors in front are a hint.
    let value = side_of(&told.iter().filter(|one| one.is == Meaning::Did && paid(one)).map(|one| one.text.as_str()).collect::<Vec<_>>())
        .unwrap_or_else(|| "front-pads".into());
    let other = if value == "front-pads" { "rear-pads" } else { "front-pads" };
    jobs.push(Said { value, or: Some(vec![other.into()]), from, sure: false });
    jobs
}

/// Words that are in the rules don't have to be as clear as numbers.
const READABLE: f64 = 0.5;

fn about_topic(topic: &Topic) -> Said<String> {
    let p = place(&topic.line, 0, len(&topic.line.text));
    Said::new(topic.job.clone(), pieces_at(&p), !topic.is_open && legibility(&p) > READABLE)
}

fn proven_by(witnesses: &[Witness], declined: bool) -> Option<Said<String>> {
    let clear = |w: &Witness| legibility_of(&w.told.item, Some(w.told.from + w.mention.from), Some(w.told.from + w.mention.to));
    let best = witnesses.iter().min_by(|a, b| b.proof.cmp(&a.proof).then_with(|| clear(b).total_cmp(&clear(a))))?;
    let from = pieces_of(&best.told.item, Some(best.told.from + best.mention.from), Some(best.told.from + best.mention.to));
    let sure = best.proof > if declined { FITTED } else { LISTED } && clear(best) > if witnesses.len() > 1 { 0.6 } else { 0.8 };
    Some(Said::new(best.mention.job.clone(), from, sure))
}

fn named(job: String, text: &str) -> Mention {
    super::job_words::JobMention { job, how: Deed::Named, past: false, from: 0, to: len(text), is_vague: None }.into()
}
/// What a line names. With tires, the price tells more than the words.
fn mentions_of(one: &Told) -> Vec<Mention> {
    let mut mentions = mentions_in(&one.text);
    if (are_tires(&one.item) || (one.zone == Some(Zone::Note) && is_only_tires(&one.text))) && !mentions.iter().any(|m| m.job == "new-tires") {
        mentions.retain(|m| m.job != "tire-rotation");
        mentions.insert(0, named("new-tires".into(), &one.text));
        return mentions;
    }
    if one.item.price.unwrap_or_default() >= SET_OF_TIRES {
        for m in &mut mentions {
            if m.job == "tire-swap" && matches!(m.how, Deed::Named | Deed::Replace) {
                *m = m.with(|m| m.job = "new-tires".into())
            }
        }
    }
    mentions
}

/// What was done, with how it is known.
fn witnesses_of<'a>(told: &'a [Told], trade: Option<Trade>, enough: &[String], is_order: bool) -> Vec<Witness<'a>> {
    let listed = included_in(told);
    let mut all = vec![];
    for (i, one) in told.iter().enumerate() {
        let done = one.is == Meaning::Did;
        // 'A  CHANGE OIL & FILTER' on a work order will be done today, if nothing comes up.
        let listed = listed.contains(&i) || (is_order && one.is == Meaning::Named && one.section > 0 && one.zone != Some(Zone::Checks));
        if is_only_found(one) {
            all.extend(jobs_wanted(&one.text).into_iter().map(|job| Witness { told: one, mention: named(job, &one.text), proof: LISTED }));
            continue;
        }
        if !(done || listed || one.is == Meaning::Looked || (one.is == Meaning::Wants && one.moods.contains(&Mood::Looked))) {
            continue;
        }
        for mention in mentions_of(one) {
            // A look at the car comes with every service that has a price.
            let proof = if listed {
                if mention.how == Deed::Named {
                    0
                } else if trade == Some(Trade::Wash) {
                    DONE
                } else if mention.job == "look-over" {
                    FITTED
                } else {
                    LISTED
                }
            } else {
                proof_of(one, &mention, enough)
            };
            // Whatever was found when somebody looked, only the looking was done.
            if proof > 0 && (done || listed || CHECKS.contains(&mention.job.as_str())) {
                all.push(Witness { told: one, mention, proof })
            }
        }
    }
    // A code stands for everything the maker has checked then. What the mechanic wrote down is what was checked.
    let code = |w: &Witness| w.mention.how == Deed::Service && CHECKS.contains(&w.mention.job.as_str());
    let own: HashSet<_> =
        all.iter().filter(|w| CHECKS.contains(&w.mention.job.as_str()) && w.mention.job != "look-over" && !code(w)).map(|w| &w.mention.job).collect();
    if own.len() > 1 {
        all.retain(|w| !code(w))
    }
    all
}

/// 'FRONT PADS WORN  189.00': somebody has paid for it, so they are probably new now. A leak can be anywhere.
fn is_only_found(one: &Told) -> bool {
    one.item.is_charged == Some(true)
        && one.is == Meaning::Named
        && (one.moods.contains(&Mood::Bad) || one.moods.contains(&Mood::Wish))
        && !re!(r#"\b(?:leak|seep|drip|nois)"#, "i").test(&one.text)
}

fn proof_of(one: &Told, m: &Mention, enough: &[String]) -> u8 {
    let done = one.moods.contains(&Mood::Done);
    if m.is_vague == Some(true) || one.moods.contains(&Mood::Before) || (one.zone == Some(Zone::Unclear) && !m.past && !done) {
        return LISTED;
    }
    if one.zone == Some(Zone::Note) {
        return if done { DONE } else { LISTED };
    }
    let priced = one.item.price.is_some() || one.item.is_paid == Some(true) || (one.is == Meaning::Did && re!(r#"\blabou?r\b"#, "i").test(&one.item.text));
    if m.how == Deed::Named {
        if !priced || one.zone == Some(Zone::Checks) {
            return 0;
        }
        return if FITTING.contains(&m.job.as_str()) || enough.contains(&m.job) { FITTED } else { LISTED };
    }
    // 'A1 SERVICE COMPLETED', 'tires set to 35 psi' and 'BATTERY TEST 512 CCA, PASS'
    let told = m.past
        || (one.is == Meaning::Did && (done || one.zone == Some(Zone::Work) || one.is_worked))
        || (CHECKS.contains(&m.job.as_str()) && (one.is == Meaning::Looked || one.moods.contains(&Mood::Looked)));
    if told || priced { DONE } else { 0 }
}

/// 'Tire rotation' without a price of its own, right below 'Summer package  79.95'.
fn included_in(told: &[Told]) -> HashSet<usize> {
    let mut found = HashSet::new();
    let mut over: Option<&Item> = None;
    let mut end = 0;
    for (index, one) in told.iter().enumerate() {
        let item = &one.item;
        // Behind a gap or a sum begins something else.
        if item.line.at > end + 1 {
            over = None
        }
        end = item.parts.last().map_or(item.line.at, |p| p.place.line.at);
        if one.is == Meaning::Did && item.price.unwrap_or_default() > 0. {
            over = Some(item)
        } else if one.is == Meaning::Named
            && over.is_some_and(|p| item.line.page == p.line.page && item.left > p.left - 0.03 && item.left < p.left + 0.12)
            && len(&one.text) < 90
        {
            found.insert(index);
        } else if one.is != Meaning::Did {
            over = None
        }
    }
    found
}

fn is_deed_first(text: &str) -> bool {
    !moods_of(re!(r#"^\W*[A-Za-z]+"#).exec(text).map_or("", |m| m.all())).is_empty()
}
static TESTED: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\btest(?:ed|s)?\b|\b(?:cca|volts?)\b"##, "i"));
static MEASURED: LazyLock<Re> = LazyLock::new(|| Re::new(r##"\d ?(?:psi|mm|%|cca|volts?|v|\/ ?32)\b"##, "i"));
/// A cross in the same row, below 'GREEN', 'YELLOW' or 'RED'.
fn is_marked(item: &Item) -> bool {
    item.line.cells.iter().any(|cell| re!(r#"^\W*x\W*$|^\s*[✓✔☑✗✘●]\s*$"#, "i").test(&cell.text))
}

/// Four points or more, each with how it was found: 'Coolant  OK', 'Lights  OK'.
fn points_of(told: &[Told]) -> Vec<Item> {
    let mut items = vec![];
    for one in told {
        let item = &one.item;
        if item.price.unwrap_or_default() != 0. || len(&one.text) >= 50 || !names_part(&one.text) || is_deed_first(&one.text) {
            continue;
        }
        if (one.is == Meaning::Looked
            || (one.is == Meaning::Wants && one.moods.contains(&Mood::Looked))
            || (one.zone == Some(Zone::Checks) && (one.is == Meaning::Did || (one.is == Meaning::Named && (MEASURED.test(&one.text) || is_marked(item))))))
            && !items.contains(item)
        {
            items.push(item.clone())
        }
    }
    if items.len() > 3 { items } else { vec![] }
}

fn look_over(points: &[Item]) -> Said<String> {
    Said::new(
        "look-over".to_owned(),
        points.iter().flat_map(|i| pieces_of(i, None, None)).collect(),
        points.iter().filter(|i| legibility_of(i, None, None) > READABLE).nth(3).is_some(),
    )
}

bridge! {
    "jobsOf" => |given| {
        let f: Findings = given.get(0)?;
        say(jobs_of(&f.told, f.topic.as_ref(), f.trade, &f.enough.jobs, f.is_doubtful, f.is_order))
    },
    "withPads" => |given| say(with_pads(given.get(0)?, &given.get::<Vec<Told>>(1)?)),
}
