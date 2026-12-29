//! Turns what a paper says into entries of the log, without asking wherever the paper and the log leave no doubt. What
//! wasn't clear stays out and is named, because a wrong day or mileage would put the whole care plan wrong.
use super::{
    paper::{Advice, Said, Visit, VisitKind},
    reminders::{MOST_REMINDERS, advised_by, is_clear, settled_by},
    twins::{InvoiceNumber, Read, is_same_shop, twin_of, twin_without_day, work_numbered},
};
use crate::{
    days::{days_between, is_day, last_day_of, may_be_same},
    finder::{
        bought::{Paid, settled_items},
        last::Logged,
    },
    format::format_money,
    jobs::{job_of, jobs_for},
    js::{
        Date,
        num::number,
        text::{len, slice},
    },
    logbook::open_noticed,
    mileage::{Driving, Stand, contradicts, km_on},
    name::first_year,
    now::CarNow,
    records::{
        self, Auto, DoneBy, Entry, Extra, Fuel, Kind, Money, NoticedEntry, Todo, Work, changed, changed_entry, free_moment, new_entry_of, only, papers_in,
    },
    same::Same,
    symptoms::{causes_for, symptom_of},
    words::{cut, ended, first_line},
};
use indexmap::IndexSet;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use serde_with::skip_serializing_none;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "ask", rename_all = "lowercase")]
pub enum Question {
    /// The days it could be.
    Day { choices: Vec<String> },
    /// Nothing on it could be told for sure. Choices are jobs that it could be.
    Work { choices: Vec<String> },
    /// A fill-up without a readable amount.
    Fuel,
    /// It is an estimate, and the log has no work that fits.
    Done,
    /// Parts were bought, and the log has no work that fits.
    Fitted,
    /// Nobody can tell what it is.
    What,
}
/// What the owner said to these.
#[skip_serializing_none]
#[derive(Default, Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Answers {
    pub on: Option<String>,
    pub jobs: Option<Vec<String>>,
    pub title: Option<String>,
    /// Whether the offered work was done or the parts are in the car.
    pub done: Option<bool>,
}
#[derive(Serialize)]
#[serde(untagged)]
pub enum ResultOfVisit {
    Filed {
        /// The one that the paper is about.
        entry: Entry,
        /// It was in the log before, so the paper only went to it.
        known: bool,
        /// All that has to be saved, new and changed ones.
        entries: Vec<Entry>,
    },
    /// It stays without an entry, and nobody has to do anything about it.
    Kept {
        kept: bool,
    },
    Ask(Question),
}
use ResultOfVisit::{Ask, Filed, Kept};
fn single(entry: Entry, known: bool) -> ResultOfVisit {
    Filed { entries: vec![entry.clone()], entry, known }
}
/// An offer this old has either been taken or it doesn't matter any more.
const OLD: f64 = 365.;

pub fn file_visit(visit: &Visit, papers: &[String], now: &CarNow, at: Date, answers: &Answers) -> Result<ResultOfVisit, String> {
    let desk = Desk { visit, papers, now, at, answers };
    match visit.is {
        VisitKind::Work => file_work(&desk),
        VisitKind::Fuel => file_fuel(&desk),
        VisitKind::Estimate => file_offer(&desk),
        VisitKind::Parts => file_parts(&desk),
        VisitKind::Other if has_work(answers) => file_work(&desk),
        VisitKind::Other => Ok(slip_of(&desk)?.unwrap_or(Ask(Question::What))),
    }
}
fn has_work(a: &Answers) -> bool {
    a.jobs.as_ref().is_some_and(|j| !j.is_empty()) || a.title.as_ref().is_some_and(|s| !s.is_empty())
}
struct Desk<'a> {
    visit: &'a Visit,
    papers: &'a [String],
    now: &'a CarNow,
    at: Date,
    answers: &'a Answers,
}

fn file_work(d: &Desk) -> Result<ResultOfVisit, String> {
    let (v, papers, now) = (d.visit, d.papers, d.now);
    let WorkIn { jobs, open, is_open, title, more } = work_in(d);
    let number =
        v.number.as_ref().map(|n| InvoiceNumber { is_apart: Some(now.papers.iter().any(|p| p.apart == Some(true) && papers.contains(&p.id))), ..n.into() });
    let mut read = Work {
        jobs,
        title,
        done_by: (v.is == VisitKind::Work).then_some(DoneBy::Shop),
        shop: cut(value(&v.shop), 120),
        cost: sure(&v.cost).cloned(),
        odometer: sure(&v.odometer).copied(),
        ..Default::default()
    };
    let said = day_in(d);
    let known = if said.as_ref().is_ok_and(|day| day.sure) { None } else { twin_without_day(&Read::from(&read), number.as_ref(), &now.entries, &now.papers) };
    let day = if let Some(w) = &known {
        Day::sure(&w.on)
    } else {
        match said {
            Ok(day) => day,
            Err(q) => return Ok(Ask(q)),
        }
    };
    let (km, mileage_open) = mileage_in(v.odometer.as_ref(), &day.on, now);
    let unsure = fields(&[(!day.sure, "on"), (is_open, "jobs"), (mileage_open, "odometer"), (unclear(&v.shop), "shop"), (unclear(&v.cost), "cost")]);
    read.on = day.on;
    read.odometer = km;
    read.parts = parts_text(v.parts.iter().filter(|s| s.sure));
    read.text = text_beside(&more, None, &v.advice);
    let twin = known.or_else(|| twin_of(&Read::from(&read), number.as_ref(), &now.entries, &now.papers));
    if twin.is_none() && read.jobs.is_empty() && read.title.is_none() {
        return Ok(Ask(Question::Work { choices: open }));
    }
    // With two more things unclear, the entry would be a guess. Its owner has the paper in front of them.
    if twin.is_none() && !day.sure && unsure.len() > 2 {
        return Ok(Ask(Question::Day { choices: day.choices }));
    }
    let entry = if let Some(w) = &twin {
        filled_up(&Entry::Work(w.clone()), records::filled_in(&read.into()), papers, &unsure)?
    } else {
        read.papers = Some(papers.to_vec());
        read.auto = Some(Auto { unsure: (!unsure.is_empty()).then_some(unsure), ..Default::default() });
        fresh(&read.into(), now, d.at, &[])
    };
    let Entry::Work(work) = &entry else { unreachable!() };
    let added = work.jobs.iter().filter(|job| !twin.as_ref().is_some_and(|w| w.jobs.contains(job))).cloned().collect::<Vec<_>>();
    let bought = settled(v, &added, &work.on, true, now);
    let reminders = settled_by(work, &added, now);
    let mut entries = vec![entry.clone()];
    entries.extend(bought.into_iter().map(Entry::from));
    entries.extend(reminders.iter().cloned().map(Entry::Todo));
    entries.extend(reminders_from(v, work, d, &reminders));
    Ok(Filed { entry, known: twin.is_some(), entries })
}
fn sure<T>(said: &Option<Said<T>>) -> Option<&T> {
    said.as_ref().filter(|s| s.sure).map(|s| &s.value)
}
fn value(said: &Option<Said<String>>) -> Option<&str> {
    said.as_ref().map(|s| s.value.as_str())
}
fn unclear<T>(said: &Option<Said<T>>) -> bool {
    said.as_ref().is_some_and(|s| !s.sure)
}
fn fields(all: &[(bool, &str)]) -> Vec<String> {
    all.iter().filter(|(yes, _)| *yes).map(|(_, field)| field.to_string()).collect()
}

/// What the card reader printed says only when and how much, and that is enough to find the work it paid for.
fn slip_of(d: &Desk) -> Result<Option<ResultOfVisit>, String> {
    let (Some(day), Some(cost)) = (likely_day(d.visit.on.as_ref()), sure(&d.visit.cost)) else { return Ok(None) };
    only::<Work>(&d.now.entries).into_iter().find(|w| w.on == day && is_same_sum(w.cost.as_ref(), Some(cost))).map(|w| attached(w, d.papers)).transpose()
}
/// A new entry with a moment of its own, without fields that nobody knows.
pub fn fresh(filled: &Entry, now: &CarNow, at: Date, taken: &[Entry]) -> Entry {
    let free = free_moment(now.entries.iter().chain(taken).map(Entry::id), filled.kind(), &now.car.id, Some(at), 1);
    new_entry_of(&now.car.id, filled, Some(free))
}
pub fn filled_in(mut fields: Extra) -> Value {
    fields.retain(|_, value| value.get("$undef").is_none());
    Value::Object(fields)
}
struct Day {
    on: String,
    sure: bool,
    choices: Vec<String>,
}
impl Day {
    fn sure(on: &str) -> Self {
        Self { on: on.into(), sure: true, choices: vec![] }
    }
}
fn day_in(d: &Desk) -> Result<Day, Question> {
    if let Some(on) = d.answers.on.as_deref().filter(|s| !s.is_empty()) {
        return Ok(Day::sure(on));
    }
    let Some(said) = &d.visit.on else { return Err(Question::Day { choices: vec![] }) };
    let year = first_year(&d.now.car.name).unwrap_or(0.);
    let possible = std::iter::once(&said.value)
        .chain(said.or.iter().flatten())
        .filter(|day| is_day(day) && **day <= d.now.care.today && number(slice(day, 0, Some(4))) >= year)
        .collect::<Vec<_>>();
    let choices = possible.iter().copied().cloned().collect::<IndexSet<_>>().into_iter().collect();
    if let Some(&first) = possible.first() {
        let sure = said.sure && first == &said.value;
        // The first reading can't be right, and that leaves one.
        // Invoices have several days on them. The likeliest one is hardly ever far off, so it is worth more than a question.
        if sure || (first != &said.value && possible.len() == 1) || (first == &said.value && is_likely(said)) {
            return Ok(Day { on: first.clone(), sure, choices });
        }
    }
    Err(Question::Day { choices })
}
/// Kilometers around what the log expects where a mileage that was hard to read still counts.
const CLOSE: f64 = 1500.;
fn mileage_in(said: Option<&Said<f64>>, on: &str, now: &CarNow) -> (Option<f64>, bool) {
    let Some(said) = said else { return (None, false) };
    // Of two readings from one day, nobody knows which came first.
    let mileage = &now.care.mileage;
    let stands = mileage.stands.iter().filter(|s| !may_be_same(&s.on, on)).cloned().collect::<Vec<_>>();
    let mut possible = vec![];
    for &km in std::iter::once(&said.value).chain(said.or.iter().flatten()) {
        if !possible.contains(&km) && contradicts(&stands, &Stand { on: last_day_of(on), km }).is_none() {
            possible.push(km)
        }
    }
    if said.sure && possible.first() == Some(&said.value) {
        return (Some(said.value), false);
    }
    let days = stands.iter().map(|s| days_between(&s.on, on).abs()).fold(f64::INFINITY, f64::min);
    let guess = km_on(&Driving { stands, pace: mileage.pace, assumed: mileage.assumed }, on);
    possible.retain(|km| guess.is_some_and(|guess| (km - guess).abs() <= (CLOSE + 40. * days).min(4. * CLOSE)));
    if let [one] = possible[..] { (Some(one), false) } else { (None, true) }
}
/// What was done, as far as it is clear.
struct WorkIn {
    jobs: Vec<String>,
    open: Vec<String>,
    is_open: bool,
    title: Option<String>,
    more: Vec<String>,
}
fn work_in(d: &Desk) -> WorkIn {
    let (v, a) = (d.visit, d.answers);
    let here = jobs_for(&d.now.looks).into_iter().map(|j| j.id).collect::<IndexSet<_>>();
    let clear = v.jobs.iter().filter(|s| s.sure).map(|s| &s.value);
    let jobs = clear.clone().filter(|job| here.contains(job.as_str())).chain(a.jobs.iter().flatten()).cloned().collect::<IndexSet<_>>();
    let answered = a.jobs.is_some() || a.title.as_ref().is_some_and(|s| !s.is_empty());
    let open = if answered {
        vec![]
    } else {
        v.jobs
            .iter()
            .filter(|s| !s.sure)
            .flat_map(|s| std::iter::once(&s.value).chain(s.or.iter().flatten()))
            .filter(|id| here.contains(id.as_str()) && !jobs.contains(*id))
            .cloned()
            .collect::<IndexSet<_>>()
            .into_iter()
            .collect()
    };
    // This car has no such part as far as Glovebox knows, but it is what the paper says.
    let foreign = clear.filter(|job| !here.contains(job.as_str())).filter_map(|job| job_of(job).map(|j| j.done.to_string()));
    let mut lines = v.others.iter().filter(|s| s.sure).map(|s| s.value.clone()).chain(foreign).collect::<Vec<_>>();
    // Whoever answers may well use the words of the paper.
    if let Some(own) = a.title.as_ref().filter(|s| !s.is_empty()) {
        let words = words_of(own);
        lines.retain(|line| !words.contains(&words_of(line)));
        lines.insert(0, own.clone())
    }
    let Headed { title, more } = headed(&lines);
    WorkIn { jobs: jobs.into_iter().collect(), is_open: !open.is_empty() || (!answered && v.others.iter().any(|s| !s.sure)), open, title, more }
}
/// Only whole words, with a space around each: 'A/C' isn't in 'Replace battery'.
fn words_of(text: &str) -> String {
    format!(" {} ", re!(r"[\p{L}\p{N}]+", "gu").matches(&text.to_lowercase()).join(" "))
}

#[skip_serializing_none]
#[derive(Serialize)]
pub struct Headed {
    pub title: Option<String>,
    pub more: Vec<String>,
}
/// As many lines as fit into a title, and the others.
pub fn headed(lines: &[String]) -> Headed {
    let mut title = String::new();
    let mut more = vec![];
    for line in lines {
        let longer = if title.is_empty() { line.clone() } else { format!("{title}, {line}") };
        if len(&longer) <= 120 { title = longer } else { more.push(line.clone()) }
    }
    Headed { title: if title.is_empty() { cut(more.first().map(String::as_str), 120) } else { Some(title) }, more }
}
/// With semicolons, because many have a comma of their own: 'Brake rotor, front BD126153, 2'.
pub fn parts_text<'a>(parts: impl IntoIterator<Item = &'a Said<String>>) -> Option<String> {
    cut(Some(&parts.into_iter().map(|s| s.value.as_str()).collect::<Vec<_>>().join("; ")), 500)
}
/// What a paper says that has no field of its own.
pub fn text_beside(more: &[String], seller: Option<&str>, advice: &[Advice]) -> Option<String> {
    let mut lines = vec![];
    if !more.is_empty() {
        lines.push(ended(&format!("Also: {}", more.join(", "))))
    }
    if let Some(seller) = seller.filter(|s| !s.is_empty()) {
        lines.push(ended(&format!("Parts from {seller}")))
    }
    if !advice.is_empty() {
        lines.push(format!("The shop said: {}", advice.iter().map(|a| ended(&a.text)).collect::<Vec<_>>().join(" ")))
    }
    cut(Some(&lines.join("\n")), 2000)
}

/// What the log already has stays as the owner wrote it. The paper only adds what is missing, and auto comes back
/// only for what is still open.
pub fn filled_up(known: &Entry, read: Value, papers: &[String], unsure: &[String]) -> Result<Entry, String> {
    let mut value = serde_json::to_value(known).map_err(|e| e.to_string())?;
    let Some(fields) = value.as_object_mut() else { unreachable!() };
    let mut gaps = Extra::new();
    if let Value::Object(mut read) = read {
        read.shift_remove("by");
        let on = read.shift_remove("on");
        let jobs = read.shift_remove("jobs");
        gaps.extend(read.into_iter().filter(|(field, v)| !fields.contains_key(field) && v.get("$undef").is_none()));
        // Whoever did it at home has no shop, even if the parts came from one.
        if matches!(known,Entry::Work(w) if w.done_by==Some(DoneBy::Owner)) {
            gaps.shift_remove("shop");
        }
        if let (Some(old), Some(Value::String(on))) = (known.on(), on)
            && len(&on) > len(old)
            && on.starts_with(old)
        {
            gaps.insert("on".into(), on.into());
        }
        if let (Entry::Work(w), Some(Value::Array(jobs))) = (known, jobs) {
            let jobs = jobs.iter().filter_map(Value::as_str);
            if jobs.clone().any(|job| !w.jobs.iter().any(|id| id == job)) {
                gaps.insert("jobs".into(), json!(w.jobs.iter().map(String::as_str).chain(jobs).collect::<IndexSet<_>>()));
            }
        }
    }
    let before = known.auto();
    let earlier = before.and_then(|a| a.unsure.as_deref()).unwrap_or_default();
    let open = earlier
        .iter()
        .chain(unsure)
        .filter(|f| {
            let missing = !gaps.contains_key(*f) && if matches!(f.as_str(), "on" | "jobs") { earlier.contains(f) } else { !fields.contains_key(*f) };
            missing || (*f == "full" && before.is_some())
        })
        .collect::<IndexSet<_>>();
    fields.shift_remove("auto");
    if !open.is_empty() {
        let mut auto = before.cloned().unwrap_or_default();
        auto.unsure = Some(open.into_iter().cloned().collect());
        fields.insert("auto".into(), json!(auto));
    } else if before.is_some_and(|a| a.touched != Some(true)) {
        fields.insert("auto".into(), json!({}));
    }
    fields.extend(gaps);
    fields.insert("papers".into(), json!(papers_in(known).iter().chain(papers).collect::<IndexSet<_>>()));
    let full = serde_json::from_value(value).map_err(|e| e.to_string())?;
    Ok(changed_entry(known, |_| full, None))
}

/// What a receipt for parts takes off the shopping list, even while its owner still has to say whether they are in the car.
pub fn bought_on(v: &Visit, now: &CarNow) -> Vec<Todo> {
    if v.is == VisitKind::Parts
        && let Some(on) = likely_day(v.on.as_ref()).filter(|s| !s.is_empty())
    {
        settled(v, v.meant.as_deref().unwrap_or_default(), on, false, now)
    } else {
        vec![]
    }
}
fn settled(v: &Visit, jobs: &[String], on: &str, done: bool, now: &CarNow) -> Vec<Todo> {
    if !now.entries.iter().any(|e| matches!(e,Entry::Todo(t) if t.buy.is_some())) {
        return vec![];
    }
    let lines = v.parts.iter().filter(|s| s.sure).map(|s| s.value.clone()).collect();
    settled_items(
        &Paid { lines, jobs: jobs.to_vec(), on: on.into(), done },
        &Logged { entries: now.entries.clone(), looks: now.looks.clone(), care: (&now.care).into() },
    )
}

/// What the shop wants to do next, as long as that is news.
fn reminders_from(visit: &Visit, work: &Work, d: &Desk, settled: &[Same<Todo>]) -> Vec<Entry> {
    let mut made = vec![];
    let mut new = vec![];
    for advised in advised_by(visit, work, d.now, settled) {
        let todo = Todo { papers: Some(d.papers.to_vec()), auto: Some(Auto::default()), ..advised.todo };
        if let Some(last) = advised.last {
            made.push(
                changed(
                    &*last,
                    |t| {
                        t.by = todo.by;
                        t.text = todo.text;
                        t.papers = todo.papers;
                        t.auto = todo.auto;
                        if todo.job.is_some() {
                            t.job = todo.job
                        }
                        if todo.due.is_some() {
                            t.due = todo.due
                        }
                    },
                    Some(d.at),
                )
                .into(),
            );
        } else {
            new.push(todo)
        }
    }
    made.extend(listing(new, d));
    made
}
fn listing(todos: Vec<Todo>, d: &Desk) -> Vec<Entry> {
    let mut made = vec![];
    for todo in todos {
        made.push(fresh(&todo.into(), d.now, d.at, &made))
    }
    made
}
/// A day has a form of its own, so even one that was hard to read is right nine times out of ten, unless the paper has another one.
fn is_likely(s: &Said<String>) -> bool {
    !s.from.is_empty() && is_clear(&s.from, s.or.as_ref().is_none_or(Vec::is_empty).then_some(0.4))
}
fn likely_day(s: Option<&Said<String>>) -> Option<&str> {
    s.filter(|s| s.sure || is_likely(s)).map(|s| s.value.as_str())
}

fn file_fuel(d: &Desk) -> Result<ResultOfVisit, String> {
    let (v, now) = (d.visit, d.now);
    let day = match day_in(d) {
        Ok(day) => day,
        Err(q) => return Ok(Ask(q)),
    };
    let Some(&liters) = sure(&v.liters) else { return Ok(Ask(Question::Fuel)) };
    let (km, open) = mileage_in(v.odometer.as_ref(), &day.on, now);
    let cost = sure(&v.cost);
    let fills = only::<Fuel>(&now.entries);
    let twin = fills.iter().find(|f| may_be_same(&f.on, &day.on) && ((f.liters - liters).abs() < 0.2 || is_same_sum(f.cost.as_ref(), cost)));
    // No receipt tells whether the tank was full, but most people have a habit.
    let last = &fills[..fills.len().min(5)];
    let full = last.len() > 1 && last.iter().filter(|f| f.full).count() * 2 > last.len();
    let unsure = fields(&[(true, "full"), (!day.sure, "on"), (open, "odometer"), (unclear(&v.cost), "cost")]);
    let entry = if let Some(twin) = twin {
        let mut read = Extra::new();
        if let Some(km) = km {
            read.insert("odometer".into(), km.into());
        }
        if let Some(cost) = cost {
            read.insert("cost".into(), json!(cost));
        }
        filled_up(&Entry::Fuel(twin.clone()), read.into(), d.papers, &unsure[1..])?
    } else {
        let fuel = Fuel {
            on: day.on,
            odometer: km,
            liters,
            full,
            cost: cost.cloned(),
            text: cut(value(&v.shop), 500),
            papers: Some(d.papers.to_vec()),
            auto: Some(Auto { unsure: Some(unsure), ..Default::default() }),
            ..Default::default()
        };
        fresh(&fuel.into(), now, d.at, &[])
    };
    Ok(single(entry, twin.is_some()))
}
pub fn is_same_sum(a: Option<&Money>, b: Option<&Money>) -> bool {
    a.zip(b).is_some_and(|(a, b)| a.amount > 0. && a.currency == b.currency && (a.amount - b.amount).abs() < 0.005)
}
/// Days in which offered work is usually done.
const TAKEN: f64 = 120.;
fn file_offer(d: &Desk) -> Result<ResultOfVisit, String> {
    let (v, now) = (d.visit, d.now);
    let meant = v.meant.as_deref().unwrap_or_default();
    let day = likely_day(v.on.as_ref());
    let taken = |w: &Work| {
        let done = meant.iter().filter(|id| w.jobs.contains(id)).count();
        // Another shop can have done one thing of it by chance.
        done > 0 && if is_same_shop(w.shop.as_deref(), value(&v.shop)) == Some(false) { done == meant.len() + v.others.len() } else { done * 2 >= meant.len() }
    };
    let work = work_numbered(v.number.as_ref().map(InvoiceNumber::from).as_ref(), value(&v.shop), &now.entries, &now.papers).or_else(|| {
        let day = day?;
        only::<Work>(&now.entries)
            .into_iter()
            .rfind(|w| w.on.as_str() >= slice(day, 0, Some(len(&w.on) as isize)) && days_between(day, &w.on) <= TAKEN && taken(w))
    });
    if let Some(work) = work {
        return attached(work, d.papers);
    }
    let Some(done) = d.answers.done else {
        return Ok(if day.is_some_and(|s| days_between(s, &now.care.today) > OLD) { Kept { kept: true } } else { Ask(Question::Done) });
    };
    if !done {
        let mut offer = String::from("Estimate");
        if let Some(shop) = value(&v.shop) {
            offer.push_str(&format!(" from {shop}"))
        }
        if let Some(cost) = sure(&v.cost) {
            offer.push_str(&format!(": {}", format_money(cost)))
        }
        return Ok(planned(d, &offer));
    }
    // The bill may have come out differently, so what the offer says about money and miles stays on the paper.
    let visit = Visit {
        is: VisitKind::Work,
        cost: None,
        odometer: None,
        on: Some(Said::new(day.unwrap_or_default().into(), vec![], false)),
        jobs: as_done(meant),
        ..v.clone()
    };
    file_work(&Desk { visit: &visit, ..*d })
}
fn as_done(meant: &[String]) -> Vec<Said<String>> {
    meant.iter().map(|id| Said::new(id.clone(), vec![], true)).collect()
}
fn attached(work: Same<Work>, papers: &[String]) -> Result<ResultOfVisit, String> {
    Ok(single(filled_up(&Entry::Work(work), json!({}), papers, &[])?, true))
}

/// It goes on the list, one reminder for each job.
fn planned(d: &Desk, about: &str) -> ResultOfVisit {
    let v = d.visit;
    let meant = v.meant.as_deref().unwrap_or_default();
    let names = if meant.is_empty() {
        vec![(None, first_line(v.others.first().map(|s| s.value.as_str())))]
    } else {
        meant.iter().take(MOST_REMINDERS).map(|id| (Some(id.clone()), job_of(id).map_or(id.as_str(), |j| j.name).into())).collect()
    };
    let todos = names
        .into_iter()
        .map(|(job, name)| {
            let text = [name, ended(about)].into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join("\n");
            Todo { text: cut(Some(&text), 500).unwrap_or_default(), job, papers: Some(d.papers.to_vec()), auto: Some(Auto::default()), ..Default::default() }
        })
        .collect();
    let entries = listing(todos, d);
    Filed { entry: entries[0].clone(), known: false, entries }
}
/// Days after buying parts in which they are usually put in. Some buy them just after.
const FITTED: (f64, f64) = (3., 60.);
fn file_parts(d: &Desk) -> Result<ResultOfVisit, String> {
    let (v, now) = (d.visit, d.now);
    let meant = v.meant.as_deref().unwrap_or_default();
    if meant.is_empty() && !has_work(d.answers) {
        return Ok(Ask(Question::Work { choices: vec![] }));
    }
    let own = likely_day(v.on.as_ref()).filter(|s| !s.is_empty()).and_then(|day| {
        only::<Work>(&now.entries).into_iter().rfind(|w| {
            let days = days_between(day, &w.on);
            w.done_by != Some(DoneBy::Shop) && w.jobs.iter().any(|id| meant.contains(id)) && days >= -FITTED.0 && days <= FITTED.1
        })
    });
    if let Some(own) = own {
        let mut read = Extra::new();
        if let Some(parts) = parts_text(v.parts.iter().filter(|s| s.sure)) {
            read.insert("parts".into(), parts.into());
        }
        if let Some(cost) = sure(&v.cost) {
            read.insert("cost".into(), json!(cost));
        }
        return Ok(single(filled_up(&Entry::Work(own), read.into(), d.papers, &[])?, true));
    }
    let Some(done) = d.answers.done else { return Ok(Ask(Question::Fitted)) };
    if !done {
        return Ok(planned(d, &format!("The parts are here{}", value(&v.shop).map(|s| format!(", from {s}")).unwrap_or_default())));
    }
    // The shop only sold them.
    let visit = Visit { shop: None, odometer: None, jobs: as_done(meant), advice: vec![], ..v.clone() };
    let result = file_work(&Desk { visit: &visit, ..*d })?;
    let Filed { entry: Entry::Work(work), known: false, mut entries } = result else { return Ok(result) };
    let entry = Entry::Work(work.with(|w| {
        w.done_by = Some(DoneBy::Owner);
        if v.shop.is_some() && w.text.as_deref().is_none_or(str::is_empty) {
            w.text = text_beside(&[], value(&v.shop), &[])
        }
    }));
    for one in &mut entries {
        if one.id() == entry.id() {
            *one = entry.clone()
        }
    }
    Ok(Filed { entry, known: false, entries })
}
/// Open problems that this work is a usual cure for. Only the owner knows whether they are gone.
pub fn maybe_fixed(work: &Work, now: &CarNow) -> Vec<Same<NoticedEntry>> {
    open_noticed(&now.entries)
        .into_iter()
        .filter(|one| {
            one.on <= work.on
                && one
                    .symptom
                    .as_deref()
                    .and_then(symptom_of)
                    .is_some_and(|s| causes_for(s, &now.looks).iter().any(|cause| cause.job.as_ref().is_some_and(|job| work.jobs.contains(job))))
        })
        .collect()
}
#[derive(Deserialize)]
struct Beside {
    more: Vec<String>,
    seller: Option<String>,
    advice: Vec<Advice>,
}
#[derive(Deserialize)]
struct When {
    now: CarNow,
    at: Date,
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_long_line_does_not_hide_the_next_one() {
        let long = "A".repeat(121);
        let result = headed(&[long.clone(), "Quick change".into()]);
        assert_eq!(result.title.as_deref(), Some("Quick change"));
        assert_eq!(result.more, vec![long]);
        assert_eq!(
            parts_text(&[Said::new("Rotor, front".into(), vec![], true), Said::new("Seal".into(), vec![], true)]).as_deref(),
            Some("Rotor, front; Seal")
        );
        assert_eq!(
            text_beside(&["Cleaned".into()], Some("Cactus"), &[Advice { text: "Check".into(), ..Default::default() }]).as_deref(),
            Some("Also: Cleaned.\nParts from Cactus.\nThe shop said: Check.")
        );
        assert!(!is_same_sum(Some(&Money::new(0., "USD")), Some(&Money::new(0., "USD"))));
    }
    #[test]
    fn reminders_have_separate_seconds() {
        let at = Date(0);
        let car = records::new_car("2020 Gem", Some(at)).into();
        let now = crate::now::car_now(&car, &[], crate::format::Units::Us, Some("2026-01-01")).expect("test car");
        let todo = Entry::from(Todo::default());
        let first = fresh(&todo, &now, at, &[]);
        assert_eq!(fresh(&todo, &now, at, &[first]).id(), "2020-gem/19700101T000001Z-to-do");
    }
}
bridge! {
    "fileVisit"=>|g|say(file_visit(&g.get(0)?,&g.get::<Vec<_>>(1)?,&g.get(2)?,g.get(3)?,&g.get::<Option<_>>(4)?.unwrap_or_default())?),
    "fresh"=>|g|{let when:When=g.get(2)?;let entry=records::from_filled(g.get::<Kind>(0)?,filled_in(g.get(1)?)).map_err(|e|e.to_string())?;
        say(fresh(&entry,&when.now,when.at,&g.get::<Option<Vec<_>>>(3)?.unwrap_or_default()))},
    "filledIn"=>|g|say(filled_in(g.get(0)?)),
    "headed"=>|g|say(headed(&g.get::<Vec<_>>(0)?)),
    "partsText"=>|g|or_undefined(parts_text(&g.get::<Vec<_>>(0)?)),
    "textBeside"=>|g|{let b:Beside=g.get(0)?;or_undefined(text_beside(&b.more,b.seller.as_deref(),&b.advice))},
    "filledUp"=>|g|say(filled_up(&g.get(0)?,g.get(1)?,&g.get::<Vec<_>>(2)?,&g.get::<Option<Vec<_>>>(3)?.unwrap_or_default())?),
    "boughtOn"=>|g|say(bought_on(&g.get(0)?,&g.get(1)?)),
    "isSameSum"=>|g|say(is_same_sum(g.get::<Option<_>>(0)?.as_ref(),g.get::<Option<_>>(1)?.as_ref())),
    "maybeFixed"=>|g|say(maybe_fixed(&g.get(0)?,&g.get(1)?)),
}
