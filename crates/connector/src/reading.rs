//! The tools that only look things up.
use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![
        tool(
            "list_cars",
            "List the cars",
            "Lists the owner’s cars, each with how it is today in one line: check-ups, mileage, what needs a look, what is due and which problems are still open. Use it when it isn’t clear which car is meant, or for a question about all of them. For one car, get_car tells far more and doesn’t need this first.",
            Looks,
            &[],
            json!({}),
        ),
        tool(
            "get_car",
            "Get everything about a car",
            "The best place to begin with any question about a car. Returns the whole report: the car itself, what Glovebox suggests today and why, the problems the owner noticed, the newest check-up with its codes, the log (the newest 40 entries), the care plan, fuel economy, costs and the readings over time. It ends with the keys of open problems and to-dos, which other tools take. It is long, so once in a conversation is usually enough: after a change, the answer of the tool that made it says what is different.",
            Looks,
            &[],
            json!({
                "car": car()
            }),
        ),
        tool(
            "get_log",
            "Search the log of a car",
            "Searches the log of one car and returns the entries that fit, newest first, each with its key. Use it for what get_car leaves out (older entries, fill-ups, mileage readings, check-ups) and to find the key of an entry. Without any filter, it returns the newest entries of every kind. If nothing fits, nobody logged it, which doesn’t mean that it was never done: ask the owner.",
            Looks,
            &[],
            json!({
                "car": car(),
                "kind": described(json!({"type": "string", "enum": ["work", "problem", "service_message", "fuel", "mileage", "to_do", "note", "check_up"]}), "Only this kind. work: service and repairs. problem: what the owner noticed. service_message: the car’s own display asked for service. to_do: reminders, open and done."),
                "search": described(words(200), "One or a few words that the entry has to have, such as a part, a job, a shop or a noise. Endings and small typos don’t matter."),
                "since": described(day(), "Only from this day on, as 2026-12-27, 2026-12 or 2026."),
                "limit": json!({"default": 30, "type": "integer", "minimum": 1, "maximum": 200})
            }),
        ),
        tool(
            "get_care_plan",
            "Get the care plan",
            "Tells what a car needs and when, going by its owner’s manual, its log and what the owner decided. Without job, it returns every job in the plan with its state (asked for by the car, due, soon, later, not in the log), its interval, the source of that, and the ids of all other jobs. With job, it returns that one in full: the steps, parts and tools, the amounts and part numbers known for this car, what to be careful about, the signs that it is time, and when it was done before. Use it with job when the owner asks how to do something, because amounts and parts differ by car and engine. For what to buy and where, get_parts has more. What it doesn’t list, Glovebox doesn’t know: say so if you add something from elsewhere.",
            Looks,
            &[],
            json!({
                "car": car(),
                "job": described(job(), "Only this job, in full")
            }),
        ),
        tool(
            "find_symptoms",
            "Find what a noise, light or smell can mean",
            "Finds what an owner’s words can mean, such as “squeaks when I brake” or “battery light”. For the best match, it returns what it usually means, whether the car can still be driven, the usual causes with the easiest check first, and what this car’s log and its newest check-up say about the same parts. Others that may be meant follow in short, so that you can ask the owner what tells them apart. Use it before you answer from general knowledge, because it leaves out what this car doesn’t have and what was already ruled out. These are common causes, never a finding about this car. It saves nothing: once the owner agrees, log_problem takes the id of the symptom from here.",
            Looks,
            &["words"],
            json!({
                "car": car(),
                "words": described(words(300), "What the owner hears, sees, smells or feels, in a few of their own words. Or the id of a symptom, for that one in full.")
            }),
        ),
        tool(
            "get_check_up",
            "Get one check-up",
            "Returns one check-up in full, judged by the ones before it: codes, what stands out, what the car didn’t answer and all readings. get_car already has the newest one, so use this for an older one. The raw conversation with the car is long and only helps to look at something Glovebox doesn’t decode or to find a bug in it.",
            Looks,
            &[],
            json!({
                "car": car(),
                "number": described(json!({"default": 1, "type": "integer", "minimum": 1, "maximum": 9007199254740991_i64}), "1 is the newest, 2 the one before it, and so on, as numbered in the table of get_car"),
                "include_raw": described(json!({"default": false, "type": "boolean"}), "Adds the raw conversation with the car")
            }),
        ),
        tool(
            "compare_check_ups",
            "Compare two check-ups",
            "Returns what changed between any two check-ups of a car, what was logged in between, and their readings side by side. Use it to see whether a repair helped or since when something is different. The order of the two doesn’t matter.",
            Looks,
            &["newer", "older"],
            json!({
                "car": car(),
                "newer": described(json!({"type": "integer", "minimum": 1, "maximum": 9007199254740991_i64}), "Its number, with 1 for the newest"),
                "older": described(json!({"type": "integer", "minimum": 1, "maximum": 9007199254740991_i64}), "The number of the one to compare it with")
            }),
        ),
    ]
}

use crate::{
    answers::*,
    filled_in::about_entry,
    finding::{empty_text, key_of, with_every, with_some},
    garage::{Found, Garage},
    know_how::{job_text, symptom_text},
    waiting::{inbox_text, unclear_entries, waiting_text},
};
use glovebox_core::{
    care::{CareState, due_text, other_jobs},
    compare::headline_of,
    days::{format_on, last_day_of},
    find::says_nothing,
    for_claude::{care_plan_text, entry_line, mileage_text, quoted},
    format::{Units, format_guess, format_moment},
    jobs::{job_of, jobs_for},
    js::text,
    logbook::{name_of, open_noticed},
    now::{CarNow, car_now, why_no_check_up},
    records::{Entry, Kind, Todo, cars_in, happened_on, only},
    report::{car_report, check_up_text, comparison_text},
    symptom_list::Symptom,
    symptoms::{find_symptoms, symptom_of, symptoms_for},
    words::{listed, lower},
};
use glovebox_files::Done;
fn unreadable_text(files: &[String]) -> String {
    when!(
        !files.is_empty(),
        format!(
            "{} in the folder could not be read, so something may be missing here: {}{}.",
            count(files.len(), "file", "files"),
            files[..5.min(files.len())].join(", "),
            when!(files.len() > 5, " and more")
        )
    )
}
pub fn read(name: &str, args: &Args, garage: &Garage) -> Done<String> {
    let units = garage.units;
    if name == "list_cars" {
        let all = garage.load()?;
        let mut lines = vec![];
        for car in cars_in(&all.records) {
            lines.push(format!("- {}", car_line(&car_now(&car, &all.records, units, None)?, units)));
        }
        return Ok(paragraphs!(
            if lines.is_empty() { empty_text(&garage.root) } else { lines.join("\n") },
            inbox_text(&all.inbox),
            unreadable_text(&all.unreadable)
        ));
    }
    let now = garage.find(|_| Ok(args.get("car").map(str::to_owned)))?;
    Ok(match name {
        "get_car" => {
            let papers = paragraphs!(inbox_text(&now.all.inbox), waiting_text(&now));
            paragraphs!(
                text::trim_end(&car_report(&now, units, &Default::default())),
                when!(!papers.is_empty(), format!("## Papers\n\n{papers}")),
                keys_text(&now.entries),
                unreadable_text(&now.all.unreadable)
            )
        }
        "get_log" => log_text(&now, args)?,
        "get_care_plan" => {
            if let Some(id) = args.get("job") {
                let job = jobs_for(&now.looks).into_iter().find(|j| j.id == id).ok_or_else(|| {
                    format!(
                        "Glovebox has no such job for this car: {} ({id}). It goes by the body and the engine that the owner chose, or else by the car’s name.",
                        job_of(id).map_or("undefined", |j| j.name)
                    )
                })?;
                job_text(&job, &now)
            } else {
                plan_text(&now)
            }
        }
        "find_symptoms" => symptoms_text(&now, args.s("words")),
        "get_check_up" => {
            let number = args.num("number").unwrap_or(1.) as usize;
            let Some(check) = now.check_ups.get(number - 1) else {
                if !now.check_ups.is_empty() {
                    return Err(format!("This car has {}, so there is no number {number}.", count(now.check_ups.len(), "check-up", "check-ups")).into());
                }
                return Err(if now.takes_adapter {
                    "This car has no check-up yet. For one, the owner needs an adapter in the car’s OBD-II port and Glovebox.".into()
                } else {
                    format!("This car has no check-up. {}", why_no_check_up(&now.looks)).into()
                });
            };
            paragraphs!(check_up_text(check, &now, units, true), when!(args.yes("include_raw"), format!("Raw conversation:\n{}", check.log.join("\n"))))
        }
        "compare_check_ups" => {
            let mut numbers = ["newer", "older"].map(|k| args.num(k).unwrap_or(1.) as usize);
            numbers.sort();
            let [first, second] = numbers;
            let n = now.check_ups.len();
            if second > n || first == second {
                return Err(if n > 1 {
                    format!("Choose two different numbers from 1 to {n}.")
                } else {
                    format!("Comparing takes two check-ups, and this car has {}.", if n == 0 { "none" } else { "1" })
                }
                .into());
            }
            comparison_text(&now.check_ups[first - 1], &now.check_ups[second - 1], &now, units)
        }
        "get_parts" => crate::parts::get_parts(&now, args),
        _ => return Err(format!("Unknown tool {name}").into()),
    })
}
/// The beginning is the same for every car, so that a list of them can be read down.
fn car_line(now: &CarNow, units: Units) -> String {
    let car = &now.car;
    let unclear = unclear_entries(now).len();
    let problems = open_noticed(&now.entries).iter().map(|e| format!("“{}”", name_of(e))).collect::<Vec<_>>();
    let due = together(
        now.care
            .items
            .iter()
            .filter(|i| matches!(i.state, CareState::AskedNow | CareState::Due))
            .map(|i| (lower(i.job.short), lower(&due_text(i, &now.care, units)))),
    );
    let state = if let Some((latest, earlier)) = now.check_ups.split_first() {
        format!("{}, latest {}: {}", count(now.check_ups.len(), "check-up", "check-ups"), format_moment(&latest.at), headline_of(latest, earlier, units).text)
    } else if now.takes_adapter {
        "no check-ups yet".into()
    } else {
        "takes no check-ups".into()
    };
    join(
        [
            format!(
                "{}{}{}: {state}",
                car.name,
                car.nickname.as_deref().filter(|n| !n.is_empty()).map(|n| format!(" (“{n}”)")).unwrap_or_default(),
                when!(car.pretend == Some(true), " (pretend car)")
            ),
            format!("In short: {}", lower(&now.verdict.text)),
            format!("Mileage: {}", now.care.mileage.now.map_or_else(|| "not known".into(), |km| format!("about {}", format_guess(km, units)))),
            when!(!problems.is_empty(), format!("Still open: {}", listed(&problems))),
            when!(!due.is_empty(), format!("Due: {}", due.iter().map(|(jobs, when)| format!("{jobs} ({when})")).collect::<Vec<_>>().join("; "))),
            when!(!now.waiting.is_empty(), format!("Papers without an entry: {}", now.waiting.len())),
            when!(unclear > 0, format!("Not clear on their papers: {}", count(unclear, "entry", "entries"))),
        ],
        ". ",
    )
}
/// What the tools that change something ask for. Everything else has its key in get_log.
fn keys_text(entries: &[Entry]) -> String {
    let problems = bullets("Open problems:", open_noticed(entries).iter().map(|e| format!("“{}”: {}", name_of(e), key_of(&e.id))));
    let todos = bullets("Open to-dos:", only::<Todo>(entries).iter().filter(|e| e.done.is_none()).map(|e| format!("{}: {}", quoted(&e.text), key_of(&e.id))));
    when!(!problems.is_empty() || !todos.is_empty(), paragraphs!("## Keys for the other tools", problems, todos))
}
fn log_text(now: &Found, args: &Args) -> Done<String> {
    let search = args.s("search");
    if !search.is_empty() && says_nothing(search) {
        return Err(format!("“{search}” has no word in it that tells entries apart. Search for a part, a job, a shop or a noise.").into());
    }
    // Record kinds have the names of the first version. These say to Claude what they are.
    let kind = match args.s("kind") {
        "problem" => "noticed",
        "service_message" => "asked",
        "to_do" => "to-do",
        "check_up" => "check-up",
        k => k,
    };
    let in_time = now
        .entries
        .iter()
        .filter(|e| {
            e.kind() != Kind::Plan
                && (kind.is_empty() || e.kind().name() == kind)
                && args.get("since").is_none_or(|since| last_day_of(&happened_on(e)).as_str() >= since)
        })
        .cloned()
        .collect::<Vec<_>>();
    let words = |e: &Entry| searchable(e, now);
    let mut entries = if search.is_empty() { in_time.clone() } else { with_every(search, &in_time, words) };
    let partly = !search.is_empty() && entries.is_empty();
    if partly {
        let some = with_some(search, &in_time, words);
        // Keep the log's date order without scanning the ranked matches again for each entry.
        let matches: std::collections::HashSet<_> = some.iter().map(Entry::id).collect();
        entries = in_time.into_iter().filter(|e| matches.contains(e.id())).collect();
    }
    let n = entries.len();
    if n == 0 {
        let logged = now.entries.iter().filter(|e| e.kind() != Kind::Plan).collect::<Vec<_>>();
        return Ok(logged.last().map_or_else(
            || "The log of this car is still empty.".into(),
            |e| {
                format!(
                    "Nothing in the log of this car fits. It has {}, back to {}. Nobody logged this, but it may still have happened.",
                    count(logged.len(), "entry", "entries"),
                    format_on(&happened_on(e))
                )
            },
        ));
    }
    let title = if partly {
        format!("Nothing in the log of the {} has all of “{search}”. {} a part of it", now.car.name, count(n, "entry has", "entries have"))
    } else {
        format!("{} in the log of the {}", count(n, "entry", "entries"), now.car.name)
    };
    let limit = args.num("limit").unwrap_or(30.) as usize;
    let more = n.saturating_sub(limit);
    let lines = entries
        .iter()
        .take(limit)
        .map(|e| {
            let about = if let Entry::CheckUp(c) = e {
                format!("check-up number {}", now.check_ups.iter().position(|one| one == c).map_or(0, |i| i + 1))
            } else {
                about_entry(e, now)
            };
            format!("- {} ({about})", entry_line(e, now, now.units))
        })
        .collect::<Vec<_>>();
    Ok(paragraphs!(
        format!("{title}{}:", when!(n > 1, ", newest first")),
        lines.join("\n"),
        when!(
            more > 0,
            format!(
                "{more} older {} left out. Raise the limit or search for something to see {}.",
                if more == 1 { "one is" } else { "ones are" },
                if more == 1 { "it" } else { "them" }
            )
        )
    ))
}
/// The line, and what else people call the same thing.
fn searchable(e: &Entry, now: &Found) -> String {
    let line = entry_line(e, now, now.units);
    let mut words = vec![line.as_str()];
    match e {
        Entry::Work(w) => {
            for j in w.jobs.iter().filter_map(|id| job_of(id)) {
                words.push(j.name);
                words.extend(j.words);
            }
        }
        Entry::Noticed(n) => {
            if let Some(s) = n.symptom.as_deref().and_then(symptom_of) {
                words.extend(s.words);
            }
        }
        _ => {}
    }
    words.join(" ")
}
fn plan_text(now: &Found) -> String {
    let others = other_jobs(&now.car, &now.care).iter().map(|j| format!("{} ({})", lower(j.name), j.id)).collect::<Vec<_>>();
    paragraphs!(
        format!("# Care plan of the {}", now.car.name),
        format!("Mileage: {}.", mileage_text(&now.care, now.units)),
        care_plan_text(&now.care, now.units, true).unwrap_or_else(|| "Nothing is in the plan of this car.".into()),
        when!(!others.is_empty(), format!("Not in the plan, but Glovebox knows them: {}.", others.join(", ")))
    )
}
/// The best match in full. Of the others only so much that Claude can ask for the difference.
fn symptoms_text(now: &Found, words: &str) -> String {
    let known = symptoms_for(&now.looks);
    let same = known.iter().find(|s| s.id == words.to_lowercase() || s.name.to_lowercase() == words.to_lowercase());
    let found = if let Some(s) = same {
        vec![*s]
    } else if says_nothing(words) {
        vec![]
    } else {
        find_symptoms(words, &now.looks)
    };
    let names = |some: &[&Symptom]| some.iter().map(|s| format!("{} ({})", s.name, s.id)).collect::<Vec<_>>().join("; ");
    let Some((best, others)) = found.split_first() else {
        return format!(
            "Nothing Glovebox knows fits “{words}”. Ask the owner to describe it in other words, or see if one of these is meant: {}.\n\nIf none of them is, log_problem also takes it without a symptom.",
            names(&known)
        );
    };
    let entry = open_noticed(&now.entries).into_iter().find(|n| n.symptom.as_deref() == Some(best.id));
    let open =
        entry.as_ref().map(|e| format!("Already in the log as an open problem since {} (key {}).\n", format_on(&e.on), key_of(&e.id))).unwrap_or_default();
    paragraphs!(
        format!("{}These are common causes, not a finding about this car.", when!(same.is_none(), format!("The best match for “{words}”. "))),
        format!("## {} ({})\n{open}{}", best.name, best.id, symptom_text(best, now, entry.as_ref())),
        bullets(
            "If the owner means something else, it may be one of these. Call this again with the id for all of it:",
            others.iter().take(2).map(|s| format!("{} ({}): {}{}", s.name, s.id, s.means, s.driving.map(|d| format!(" {}", d.text)).unwrap_or_default()))
        ),
        when!(others.len() > 2, format!("Less likely: {}.", names(&others[2..14.min(others.len())])))
    )
}
