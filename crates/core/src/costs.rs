use crate::sort::InOrder;
use crate::{
    js::text::{locale_compare, slice},
    records::{Entry, happened_on},
};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Costs {
    /// '2026'
    pub year: String,
    pub currency: String,
    pub work: f64,
    pub fuel: f64,
}
/// What the car cost, newest year first. Currencies are never added up.
pub fn costs_of(entries: &[Entry]) -> Vec<Costs> {
    let mut all = IndexMap::new();
    for entry in entries {
        let Some(cost) = (match entry {
            Entry::Work(one) => one.cost.as_ref(),
            Entry::Fuel(one) => one.cost.as_ref(),
            _ => None,
        }) else {
            continue;
        };
        let year = slice(&happened_on(entry), 0, Some(4)).to_owned();
        let costs = all.entry(format!("{year}{}", cost.currency)).or_insert_with(|| Costs { year, currency: cost.currency.clone(), work: 0., fuel: 0. });
        if matches!(entry, Entry::Work(_)) { costs.work += cost.amount } else { costs.fuel += cost.amount }
    }
    let mut all: Vec<_> = all.into_values().collect();
    all.order_by(|a, b| locale_compare(&b.year, &a.year).then_with(|| locale_compare(&a.currency, &b.currency)));
    all
}
bridge! {"costsOf"=>|g|say(costs_of(&g.get::<Vec<_>>(0)?)),}
