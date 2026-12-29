//! Makes out what a file is about, and which cars. One PDF can have the receipts of two cars, and one spreadsheet a whole fleet.
use super::{
    listed::by_car,
    made_out::{Cells, Known, Rows, history_on, rows_in, table_on, visits_on},
    paper::{About, Listed, Listing, OpenQuestion, Row, Visit, VisitKind, Written},
    pieces::clearness_of,
    stack::{Once, ReadIn, in_one_row, only_once},
    table_cars::{car_in, is_no_name},
    twins::log_tells_of,
    which_car::{Fit, Traces, Which, can_be_about, car_named_in, cars_for, miles_fit, named_as, names_car, traces_in, traces_of},
    workbook::Sheet,
};
use crate::{
    format::{Units, currency_for},
    js::text::{locale_compare, trim},
    name::read_name,
    now::CarNow,
    records::{Fuel, GloveboxRecord, Piece, Work, only},
    same::Same,
};
use indexmap::IndexSet;
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, sync::Weak};

pub type Matter = Same<MatterOnPaper>;
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "is", rename_all = "lowercase")]
pub enum MatterOnPaper {
    /// Its pages are counted through all of the files that belong together. nth: how many others come before it on each of them, if any do.
    Visit {
        visit: Box<Visit>,
        #[serde(skip_serializing_if = "Option::is_none")]
        nth: Option<Vec<f64>>,
    },
    /// What a spreadsheet or a printed history says about one car. Name is what it calls the car, and left has the lines that nobody could make sense of.
    List {
        listed: Vec<Listed>,
        #[serde(skip_serializing_if = "Option::is_none")]
        name: Option<String>,
        left: Vec<Written>,
    },
}
impl MatterOnPaper {
    pub fn visit(&self) -> Option<&Visit> {
        match self {
            Self::Visit { visit, .. } => Some(visit),
            _ => None,
        }
    }
}
/// What the log and the owner's settings say about papers in general. Language is one such as 'en-US'.
pub fn about_for(records: &[GloveboxRecord], units: Units, today: &str, language: &str) -> About {
    let works = only::<Work>(records);
    let fills = only::<Fuel>(records);
    let mut paid =
        works.iter().filter_map(|w| Some((&w.at, w.cost.as_ref()?))).chain(fills.iter().filter_map(|f| Some((&f.at, f.cost.as_ref()?)))).collect::<Vec<_>>();
    paid.sort_by(|a, b| locale_compare(b.0, a.0));
    let currency = paid.first().map_or_else(|| currency_for(language).to_string(), |(_, money)| money.currency.clone());
    let shops = works.iter().filter_map(|w| w.shop.clone()).collect::<IndexSet<_>>().into_iter().collect();
    About { today: today.into(), units, currency, day_first: Some(day_first(language)), shops: Some(shops) }
}
/// The order of the day and month in a short date, including places where it differs within a language.
fn day_first(language: &str) -> bool {
    let tag = language.to_ascii_lowercase();
    let mut parts = tag.split('-');
    let language = parts.next().unwrap_or_default();
    let region = parts.take_while(|p| p.len() > 1).find(|p| p.len() == 2 || p.len() == 3).unwrap_or_default();
    let among = |set: &str, s: &str| set.split_ascii_whitespace().any(|p| p == s);
    match language {
        "en" => among(
            "ae ag ai at au bb be bm bs bw bz cc ch ck cm ct cx cy cz dd de dg dk dm ee er es fi fj fk fm fr fx gb gd ge gg gh gi gm gs gy hk hu id ie il im in io it je jm ke ki kn ky lc lr ls lt lv mg mo ms mt mu mv mw my na nf ng nh nl no nr nu nz pc pg pk pl pn pt pw rh ro rw sb sc sd sg sh si sk sl ss sx sz tc tk to tt tv tz ua ug uk vc vg vu ws zm zw 001 150",
            region,
        ),
        "zh" => matches!(region, "hk" | "mo") && !tag.starts_with("zh-hans"),
        "es" => !matches!(region, "pa" | "pr" | "pz"),
        "fr" => region != "ca",
        "ku" => region != "iq" && !tag.starts_with("ku-arab"),
        "pa" => region != "pk" && !tag.starts_with("pa-arab"),
        "se" | "sv" => region == "fi",
        "uz" => region != "af" && !tag.starts_with("uz-arab"),
        _ => among(
            "agq sq am ar hy ars as asa ast az ba bm bas be bem bn bez bg bs br brx bua my ca ccp cs cgg ckb syr sa sr cy da dav de doi dje dsb dua nl dyo ebu et el ewo fo fi fy ga gd ka gl kok gu haw he hi hr hsb ia ig is id ie it jv yi kn kk kea kgp km rw ky kkj ksf kxv lo lv lb lij ln lu mk mai ml mi mr ms mgh mni ro mua nb nds nmg nn nnh no nqo nso nus oc pcm pl pms pt prg qu rm rn ru sc scn sk sl smn su sw szl ta tt te tg th tk to tr twq ug uk ur vec vi vmw wo xnr yav yo yrl iw in ji sh",
            language,
        ),
    }
}

/// Files is a single one, or the photos of one invoice. If nobody can tell what it is, that is what it says.
pub fn matters_in(files: &[Same<ReadIn>], about: &About, cars: &[CarNow]) -> Vec<Matter> {
    let sheets = files.iter().flat_map(|file| file.sheets.iter().flatten()).collect::<Vec<_>>();
    if !sheets.is_empty() {
        return lists_in(&sheets, about, cars);
    }
    let pages = files.iter().map(|f| f.pages).sum::<f64>() as usize;
    let print = print_in(files, about);
    let rows = &print.rows;
    if rows.is_empty() {
        return vec![unknown(pages)];
    }
    let history = likeliest(|how| history_on(rows, how), about, cars);
    if let Some(history) = history.as_ref() {
        let (listed, left) =
            as_written(history, |i| Written { text: rows.get(i).map(|r| r.text.replace('\t', " ")).unwrap_or_default(), ..Default::default() });
        return by_name(listed, left);
    }
    let visits = without_covers(&visits_on(rows, about), rows, files);
    if visits.is_empty() { vec![unknown(pages)] } else { in_turn(with_all_pages(visits, pages, &print.again)) }
}
struct Print {
    rows: Rows,
    again: Vec<(f64, f64)>,
}
struct Stack {
    files: Vec<(f64, Weak<Vec<Piece>>)>,
    readings: Vec<(About, Same<Print>)>,
}
/// The same files as one and the same list, by which to find what was made out of them.
fn print_in(files: &[Same<ReadIn>], about: &About) -> Same<Print> {
    thread_local! {static STACKS:Known<Vec<Piece>,Vec<Stack>>=Known::default();}
    let make = || {
        let Once { pieces, again } = if files.len() > 1 { only_once(files, about) } else { Once { pieces: in_one_row(files), again: vec![] } };
        Same::new(Print { rows: rows_in(&pieces), again })
    };
    let Some(first) = files.first() else { return make() };
    STACKS.with(|stacks| {
        stacks.with(&first.pieces, |before| {
            let same = |stack: &Stack| {
                stack.files.len() == files.len()
                    && stack.files.iter().zip(files).all(|((pages, pieces), file)| *pages == file.pages && pieces.ptr_eq(&file.pieces.weak()))
            };
            let mut stack = if let Some(i) = before.iter().position(same) {
                before.remove(i)
            } else {
                Stack { files: files.iter().map(|f| (f.pages, f.pieces.weak())).collect(), readings: vec![] }
            };
            let found = if let Some(i) = stack.readings.iter().position(|(how, _)| how == about) { stack.readings.remove(i).1 } else { make() };
            stack.readings.insert(0, (about.clone(), found.clone()));
            stack.readings.truncate(4);
            before.insert(0, stack);
            before.truncate(4);
            found
        })
    })
}

/// Below this, a page can say more than was read on it.
const CLEAR: f64 = 0.8;
fn says_nothing(v: &Visit) -> bool {
    v.is == VisitKind::Other
        && v.cost.is_none()
        && v.odometer.is_none()
        && v.liters.is_none()
        && v.jobs.is_empty()
        && v.others.is_empty()
        && v.parts.is_empty()
        && v.advice.is_empty()
        && v.meant.as_ref().is_none_or(Vec::is_empty)
}
/// A file full of receipts can have a cover or a summary too. Its owner is only asked what a page is about if nothing else in the file says so.
fn without_covers(visits: &[Visit], rows: &[Row], files: &[Same<ReadIn>]) -> Vec<Visit> {
    let covers = visits
        .iter()
        .map(|v| {
            says_nothing(v)
                && clearness_of(rows.iter().filter(|r| v.pages.contains(&r.page)).flat_map(|r| &r.pieces).map(|p| (p.text.as_str(), p.sure))) >= CLEAR
        })
        .collect::<Vec<_>>();
    if !covers.contains(&true) {
        return visits.to_vec();
    }
    let file_of = files.iter().enumerate().flat_map(|(i, f)| std::iter::repeat_n(i, f.pages as usize)).collect::<Vec<_>>();
    let tell = visits.iter().enumerate().filter(|(i, _)| !covers[*i]).flat_map(|(_, v)| &v.pages).map(|p| file_of.get(*p as usize)).collect::<HashSet<_>>();
    visits
        .iter()
        .enumerate()
        .filter(|(i, v)| !covers[*i] || !v.pages.iter().any(|p| tell.contains(&file_of.get(*p as usize))))
        .map(|(_, v)| v.clone())
        .collect()
}
fn unknown(pages: usize) -> Matter {
    MatterOnPaper::Visit { visit: Box::new(Visit { pages: (0..pages).map(|i| i as f64).collect(), ..Default::default() }), nth: None }.into()
}
/// A page that says nothing, such as the back of an invoice, goes with the one before it. Two receipts can lie on one page.
fn with_all_pages(mut visits: Vec<Visit>, pages: usize, again: &[(f64, f64)]) -> Vec<Visit> {
    let mut whose = vec![vec![]; pages];
    for (i, v) in visits.iter_mut().enumerate() {
        for p in v.pages.drain(..) {
            if let Some(all) = whose.get_mut(p as usize) {
                all.push(i)
            }
        }
    }
    for p in 0..pages {
        if whose[p].is_empty() {
            let from = again.iter().find(|(n, _)| *n == p as f64).map(|(_, n)| *n as usize).or_else(|| p.checked_sub(1));
            whose[p] = from.and_then(|i| whose.get(i)).cloned().unwrap_or_else(|| vec![0]);
        }
        for &i in &whose[p] {
            visits[i].pages.push(p as f64)
        }
    }
    visits
}
fn in_turn(visits: Vec<Visit>) -> Vec<Matter> {
    let mut before = std::collections::HashMap::new();
    visits
        .into_iter()
        .map(|v| {
            let nth = v
                .pages
                .iter()
                .map(|p| {
                    let count = before.entry(*p as usize).or_insert(0.);
                    let n = *count;
                    *count += 1.;
                    n
                })
                .collect::<Vec<_>>();
            MatterOnPaper::Visit { visit: Box::new(v), nth: nth.iter().any(|n| *n > 0.).then_some(nth) }.into()
        })
        .collect()
}
fn lists_in(sheets: &[&Sheet], about: &About, cars: &[CarNow]) -> Vec<Matter> {
    let mut read = vec![];
    let mut names = IndexSet::new();
    for sheet in sheets {
        let cells: Cells = sheet.cells.clone().into();
        let found = likeliest(|how| table_on(&cells, how), about, cars);
        let Some(listing) = found.as_ref() else { continue };
        let car = car_named_in(&sheet.name, cars).map(|now| now.car.name.clone()).or_else(|| called_car(&sheet.name, &traces_in(&listing.entries, None).days));
        names.extend(car.iter().cloned());
        let (listed, left) = as_written(listing, |i| Written {
            text: cells.get(i).into_iter().flatten().filter(|s| !trim(s).is_empty()).map(String::as_str).collect::<Vec<_>>().join(", "),
            row: Some(i as f64 + 1.),
            sheet: (sheets.len() > 1).then(|| sheet.name.clone()),
        });
        read.push((&sheet.name, car, listed, left));
    }
    // If one sheet is named after a car, 'Betsy' next to it is another one, but 'Fuel' isn't.
    let mut listed = vec![];
    let mut left = vec![];
    for (name, car, entries, rest) in read {
        let car = car.or_else(|| {
            let first = names.first()?;
            if !is_no_name(name) { Some(name.clone()) } else { (names.len() == 1).then(|| first.clone()) }
        });
        for mut one in entries {
            if one.car.as_deref().is_none_or(str::is_empty) && car.as_ref().is_some_and(|s| !s.is_empty()) {
                one.car = car.clone()
            }
            listed.push(one);
        }
        left.extend(rest);
    }
    by_name(listed, left)
}
fn as_written(listing: &Listing, written: impl Fn(usize) -> Written) -> (Vec<Listed>, Vec<Written>) {
    let listed = listing.entries.iter().map(|one| Listed { written: Some(written(one.line.unwrap_or_default() as usize)), ..one.clone() }).collect();
    (listed, listing.left.iter().map(|i| written(*i as usize)).collect())
}
/// Lines that nobody could make sense of don't tell their car either, so they go with the first one.
fn by_name(listed: Vec<Listed>, mut left: Vec<Written>) -> Vec<Matter> {
    if listed.is_empty() {
        return vec![unknown(0)];
    }
    by_car(&listed).into_iter().map(|(name, listed)| MatterOnPaper::List { listed, name, left: std::mem::take(&mut left) }.into()).collect()
}
/// What a file doesn't tell is taken the way that fits the log best.
fn likeliest(read: impl Fn(&About) -> Same<Option<Listing>>, about: &About, cars: &[CarNow]) -> Same<Option<Listing>> {
    let first = read(about);
    let Some(open) = first.as_ref().and_then(|l| l.open.as_ref()).filter(|o| !o.is_empty()) else { return first };
    let mut units = vec![about.units];
    if open.contains(&OpenQuestion::Units) {
        units.push(if about.units == Units::Us { Units::Metric } else { Units::Us })
    }
    let mut orders = vec![about.day_first];
    if open.contains(&OpenQuestion::Days) {
        orders.push(Some(!about.day_first.unwrap_or(false)))
    }
    let mut best = first.clone();
    let mut fit = f64::NEG_INFINITY;
    for unit in units {
        for &order in &orders {
            let way = read(&About { units: unit, day_first: order, ..about.clone() });
            if let Some(listing) = way.as_ref() {
                let score = fit_of(listing, about, cars);
                if score > fit {
                    best = way;
                    fit = score;
                }
            }
        }
    }
    best
}
fn fit_of(listing: &Listing, about: &About, cars: &[CarNow]) -> f64 {
    let days = listing.entries.iter().filter_map(|one| one.filled.on().filter(|s| !s.is_empty())).collect::<Vec<_>>();
    let early = days.iter().filter(|day| **day > about.today.as_str()).count() as f64 / days.len().max(1) as f64;
    let mut fits = vec![];
    for (name, listed) in by_car(&listing.entries) {
        let traces = traces_in(&listed, name.as_deref());
        fits.extend(cars.iter().map(|now| miles_fit(&now.care.mileage, &traces.stands)));
    }
    f64::from(fits.contains(&Fit::Yes)) - f64::from(!fits.is_empty() && fits.iter().all(|f| *f == Fit::No)) - 2. * early
}
/// The car of each of them. Name is what the file was called, and in_view the car on whose page it came in.
pub fn cars_of<'a>(matters: &[Matter], cars: &'a [CarNow], name: &str, in_view: Option<&str>) -> Vec<Which<'a>> {
    let title = re!(r"\.\w+$").replace(name, "").replace('_', " ");
    let named = car_named_in(&title, cars).map(|now| now.car.id.as_str());
    let mut traces = matters
        .iter()
        .map(|matter| {
            let mut t = traces_for(matter);
            t.in_log_of = Some(
                cars.iter().filter(|now| matter.visit().is_some_and(|v| log_tells_of(v, &now.entries, &now.papers))).map(|now| now.car.id.clone()).collect(),
            );
            t
        })
        .collect::<Vec<_>>();
    if named.is_none()
        && !traces.iter().any(names_car)
        && let Some(called) = called_car(&title, &traces.iter().flat_map(|t| t.days.iter().cloned()).collect::<Vec<_>>())
    {
        for t in &mut traces {
            t.named = Some(named_as(&called));
            t.is_clear = Some(true);
        }
    }
    cars_for(&traces, cars, named, in_view)
}
/// The car that a file or a sheet is named after, also if the log doesn't have it. In '2024 Civic repairs', the year is rather that of the repairs.
fn called_car(title: &str, days: &[String]) -> Option<String> {
    let name = car_in(title)?;
    if let Some(year) = read_name(&name).year
        && !days.is_empty()
        && days.iter().all(|d| d.starts_with(&year))
    {
        None
    } else {
        Some(name)
    }
}
/// What on a paper can be about the car that it lies with.
pub fn meant_for(matters: &[Matter], now: &CarNow) -> Vec<Matter> {
    let are = can_be_about(&matters.iter().map(|m| traces_for(m)).collect::<Vec<_>>(), now);
    matters.iter().zip(are).filter(|(_, yes)| *yes).map(|(m, _)| m.clone()).collect()
}
pub fn names_its_car(matter: &Matter) -> bool {
    names_car(&traces_for(matter))
}
fn traces_for(matter: &Matter) -> Traces {
    match &**matter {
        MatterOnPaper::Visit { visit, .. } => traces_of(visit),
        MatterOnPaper::List { listed, name, .. } => traces_in(listed, name.as_deref()),
    }
}
#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Hint {
    name: Option<String>,
    in_view: Option<String>,
}
bridge! {
    "aboutFor"=>|g|say(about_for(&g.get::<Vec<_>>(0)?,g.get(1)?,&g.get::<String>(2)?,&g.get::<String>(3)?)),
    "mattersIn"=>|g|say(matters_in(&g.get::<Vec<_>>(0)?,&g.get(1)?,&g.get::<Vec<_>>(2)?)),
    "carsOf"=>|g|{let h=g.get::<Option<Hint>>(2)?.unwrap_or_default();say(cars_of(&g.get::<Vec<_>>(0)?,&g.get::<Vec<_>>(1)?,h.name.as_deref().unwrap_or_default(),h.in_view.as_deref()))},
    "meantFor"=>|g|say(meant_for(&g.get::<Vec<_>>(0)?,&g.get(1)?)),
    "namesItsCar"=>|g|say(names_its_car(&g.get(0)?)),
}
