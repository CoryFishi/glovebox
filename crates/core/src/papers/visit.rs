use super::{
    job_words::jobs_wanted,
    paper::{About, Row, Said, Visit, VisitKind},
    visit_advice::advice_of,
    visit_car::{behind_car, car_on, name_other},
    visit_day::{CREATED, OPENED, day_of, days_in},
    visit_fuel::fuel_on,
    visit_halves::{apart, without_earlier},
    visit_headings::Zone,
    visit_items::items_of,
    visit_jobs::{jobs_of, with_pads},
    visit_kind::{Offer, Paper, Trade, is_bill, is_offer, is_order, is_store_on, kind_of, topic_of, trade_of},
    visit_lines::lines_of,
    visit_mileage::mileage_on,
    visit_money::{Bill, Kind, amounts_in, charged_in, cost_of},
    visit_note::{is_logged, is_named, is_note, mileage_in, noted},
    visit_number::number_of,
    visit_others::{Work, others_of},
    visit_parts::{goods_in, is_labor_paid, meant_by, parts_of, side_of, without_returned},
    visit_past::Stay,
    visit_private::{aside_in, is_no_name},
    visit_shop::shop_of,
    visit_split::{Pile, piles_of},
    visit_told::{Meaning, Told, told_in},
    visit_vin::vin_end_of,
    visit_zones::{headings_of, zones_of},
};
use crate::records::Money;

/// What the pages of a file say. They can be one long invoice or a stack of receipts.
pub fn visits_in(rows: &[Row], about: &About) -> Vec<Visit> {
    if is_report(rows) { vec![report_on(rows)] } else { piles_of(rows, about).into_iter().map(|pile| visit_on(pile, about)).collect() }
}

/// What is sold about a used car has the days and miles of many years, and explains words like 'total loss'. Garages that only tell such a company about their work name it once or twice, and they want to be paid.
fn is_report(rows: &[Row]) -> bool {
    rows.iter().filter(|r| re!(r#"\b(?:car ?fax|auto ?check|nmvtis|vinaudit|clearvin)\b"#, "i").test(&r.text)).nth(3).is_some()
        && rows.iter().any(|r| re!(r#"\bvehicle history|\bhistory report"#, "i").test(&r.text))
        && !rows.iter().any(|r| re!(r#"\b(?:total|balance|amount due)\b[^a-z]*\d\.\d\d(?!\d)"#, "i").test(&r.text))
}

/// Only which car it is about.
fn report_on(rows: &[Row]) -> Visit {
    let lines = lines_of(rows);
    let mut pages = vec![];
    for row in rows {
        if !pages.contains(&row.page) {
            pages.push(row.page)
        }
    }
    Visit { pages, is: VisitKind::Other, car: car_on(&lines, None), vin_end: vin_end_of(&lines), ..Default::default() }
}

/// What the customer wrote before stands below the answer of the shop.
fn without_quote(rows: &[Row]) -> &[Row] {
    if let Some(at) = rows.iter().position(|r| re!(r#"\bwrote:\s*$|^\W*original message\W*$"#, "i").test(&r.text))
        && rows[..at].iter().any(|r| re!(r#"\d\.\d\d(?!\d)|\$ ?\d"#).test(&r.text))
    {
        &rows[..at]
    } else {
        rows
    }
}

/// 'Front brake service, choose one', and below it three kinds of pads. A letter has it all in a sentence: 'Front pads would be $412.'
fn offered_in(told: &[Told], mut jobs: Vec<String>) -> Vec<String> {
    if jobs.is_empty() {
        let words: indexmap::IndexSet<_> =
            told.iter().filter(|one| one.is == Meaning::Wants && re!(r#"[$£€] ?\d"#).test(&one.text)).flat_map(|one| jobs_wanted(&one.text)).collect();
        if !words.is_empty() {
            return words.into_iter().collect();
        }
    }
    if !jobs.iter().any(|j| matches!(j.as_str(), "front-pads" | "rear-pads")) {
        jobs.extend(side_of(&told.iter().filter(|one| matches!(one.is, Meaning::Did | Meaning::Named)).map(|one| one.text.as_str()).collect::<Vec<_>>()));
    }
    jobs
}

/// What nobody wanted can stand above the total and cost more than the whole bill. That says nothing against the total.
fn cost_without(told: &[Told], bill: &mut Bill, about: &About, cost: Said<Money>) -> Said<Money> {
    let mut refused = vec![];
    for one in told {
        let item = &one.item;
        if !(one.is == Meaning::Wants || one.zone == Some(Zone::Advice))
            || told.iter().any(|other| &other.item == item && other.is != Meaning::Wants && other.zone != Some(Zone::Advice))
        {
            continue;
        }
        refused.extend(item.parts.iter().map(|p| &p.place.line));
        if let Some(amount) = &item.amount {
            refused.push(&amount.line)
        }
    }
    if refused.is_empty() {
        return cost;
    }
    let amounts = std::mem::take(&mut bill.amounts);
    bill.amounts = amounts.iter().filter(|a| a.kind != Kind::Item || !refused.contains(&&a.line)).cloned().collect();
    let rest = cost_of(bill, about);
    bill.amounts = amounts;
    rest.filter(|rest| rest.sure && rest.value.amount == cost.value.amount).unwrap_or(cost)
}

fn visit_on(Pile { pages, rows }: Pile, about: &About) -> Visit {
    let lines = lines_of(&apart(&without_earlier(without_quote(&rows))));
    let fuel = fuel_on(&lines, about);
    let amounts = amounts_in(&lines);
    let offer = is_offer(&lines, &amounts);
    let plan = is_order(&lines, &amounts);
    let shop = shop_of(&lines, about);
    let shop_name = shop.as_ref().map(|s| s.value.as_str());
    let car = car_on(&lines, shop_name);
    let mut bill = Bill { lines, amounts, fuel: fuel.as_ref().and_then(|f| f.cost), is_offer: offer == Offer::Yes };
    let lines = &bill.lines;
    let amounts = &bill.amounts;
    let days = days_in(lines, about);
    let on = day_of(
        &days,
        about,
        if offer == Offer::Yes {
            Some(CREATED)
        } else if plan {
            Some(OPENED)
        } else {
            None
        },
    );
    let car_line = car.as_ref().and_then(|c| lines.iter().find(|line| c.from.iter().any(|piece| line.pieces.contains(piece))));
    let stood = mileage_on(lines, about, car_line);
    let total = cost_of(&bill, about);
    let vin_end = vin_end_of(lines);
    let number = number_of(lines);
    let owed = offer != Offer::Yes && is_bill(lines, amounts);
    let charged = if owed { charged_in(&bill) } else { None };
    let items = items_of(lines, amounts, charged.as_ref());
    let own = offer == Offer::No && is_note(lines, &items, amounts, shop.as_ref());
    let odometer = if own { mileage_in(lines, stood, about, car.as_ref()) } else { stood };
    let mut headings = headings_of(&items, amounts, offer == Offer::Yes);
    if own {
        headings.retain(|one| !is_named(one))
    }
    let dated: Vec<_> = days.iter().map(|d| d.line.clone()).collect();
    let aside = aside_in(&items, &dated, car.as_ref(), shop.as_ref());
    let zones = zones_of(&items, amounts, &headings, offer == Offer::Yes, owed, &aside);
    let stay = Stay { days, on, odometer, units: about.units };
    let titles: Vec<_> = headings.into_iter().map(|h| h.item).collect();
    let sentences = told_in(&items, &zones, &titles, &stay);
    let Stay { on, mut odometer, .. } = stay;
    let told =
        if own && (on.is_some() || odometer.is_some()) { noted(&sentences, car.as_ref(), is_logged(on.as_ref(), odometer.as_ref(), about)) } else { sentences };
    let mut cost = total.map(|total| if total.sure { total } else { cost_without(&told, &mut bill, about, total) });
    let lines = &bill.lines;
    let amounts = &bill.amounts;
    let topic = topic_of(lines, &items, amounts);
    let trade = trade_of(lines);
    let paper = Paper {
        lines: bill.lines,
        items,
        amounts: bill.amounts,
        told,
        has_odometer: odometer.is_some(),
        has_fuel: fuel.is_some(),
        is_order: plan,
        topic,
        trade,
    };
    let is = if offer == Offer::Yes { VisitKind::Estimate } else { kind_of(&paper) };
    let Paper { ref lines, ref amounts, items, told, topic, .. } = paper;
    let work = is == VisitKind::Work;
    // A certificate or a printout names many parts, but sells none.
    let sold = if matches!(is, VisitKind::Other | VisitKind::Fuel) || topic.is_some() || matches!(trade, Some(Trade::Wash | Trade::Tow)) {
        vec![]
    } else {
        goods_in(&items, &told, &zones, lines, amounts, is == VisitKind::Parts, work && is_store_on(lines, odometer.is_some()))
    };
    let bought: Vec<_> = sold.iter().map(|g| g.item.clone()).collect();
    let goods = without_returned(sold, &items);
    let enough = meant_by(&goods);
    let mut jobs = if work { with_pads(jobs_of(&told, topic.as_ref(), trade, &enough, offer == Offer::Maybe, plan), &told) } else { vec![] };
    let shortened = |mut said: Said<String>| {
        said.value = behind_car(&said.value, car.as_ref());
        said
    };
    let mut others: Vec<_> = if work || is == VisitKind::Estimate {
        others_of(Work {
            told: &told,
            goods: &goods,
            bought: &bought,
            amounts,
            trade,
            shop: shop_name,
            has_labor: is_labor_paid(&items, &bought, amounts),
            is_tested: topic.as_ref().is_some_and(|t| t.job != "look-over"),
            is_offer: is == VisitKind::Estimate,
            has_jobs: !jobs.is_empty(),
        })
        .into_iter()
        .map(shortened)
        .filter(|s| !s.value.is_empty() && !is_no_name(&s.value, car.as_ref()))
        .collect()
    } else {
        vec![]
    };
    let advice = if work {
        let done: Vec<_> = jobs.iter().map(|j| j.value.as_str()).collect();
        let other: Vec<_> = others.iter().map(|j| j.value.as_str()).collect();
        advice_of(lines, &told, &done, &other, topic.as_ref(), about)
    } else {
        vec![]
    };
    let meant = match is {
        VisitKind::Parts => Some(enough),
        VisitKind::Estimate => Some(offered_in(&told, jobs_of(&told, None, trade, &enough, false, false).into_iter().map(|j| j.value).collect())),
        _ => None,
    };
    // The work on two cars has no place in the log of one of them.
    let priced = items.iter().filter(|i| i.price.is_some() && i.is_sum != Some(true)).map(|i| i.line.at);
    let shared = work
        && car.as_ref().is_some_and(|c| {
            let first = priced.clone().min().unwrap_or(lines.len());
            let end = priced.max().map_or(0, |at| at + 1);
            name_other(lines.get(first..end).unwrap_or_default(), c)
        });
    let mut parts: Vec<_> =
        parts_of(&goods, if work { &told } else { &[] }).into_iter().map(shortened).filter(|s| !is_no_name(&s.value, car.as_ref())).collect();
    if shared {
        if let Some(s) = &mut odometer {
            s.sure = false
        }
        if let Some(s) = &mut cost {
            s.sure = false
        }
        for s in jobs.iter_mut().chain(&mut others).chain(&mut parts) {
            s.sure = false
        }
    }
    Visit {
        pages,
        is,
        on,
        odometer,
        shop,
        cost,
        jobs,
        others,
        parts,
        advice,
        meant,
        vin_end,
        car,
        number,
        liters: fuel.filter(|_| is == VisitKind::Fuel).map(|f| f.liters),
    }
}

bridge! {
    "visitsIn" => |given| say(visits_in(&given.get::<Vec<Row>>(0)?, &given.get(1)?)),
}
