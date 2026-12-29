use crate::{format::Units, js::text::len};
/// A value from the manual, taken apart, so that what somebody looks up for the second time stands out.
#[derive(serde::Serialize)]
pub struct FactParts {
    /// 'SAE 5W-30', or the number of an amount. Empty if the whole value reads as a sentence.
    pub head: String,
    /// 'qt'
    pub unit: String,
    /// 'that meets GM6094M', or the same amount in other units.
    pub rest: String,
}
/// Longer than this it is no name or number that can stand large.
const LONGEST: usize = 24;
/// '4.0 qt (3.8 L)' starts with quarts or with liters, as the owner counts.
pub fn fact_parts(value: &str, units: Units) -> FactParts {
    let parts = re!(r"^(.+?)(?:, | (?=that |\())(.+)$").exec(value);
    let (first, more) = parts.as_ref().map_or((value, ""), |m| (m.or(1), m.or(2)));
    if len(first) > LONGEST || first.contains(". ") {
        return FactParts { head: String::new(), unit: String::new(), rest: value.into() };
    }
    let rest = re!(r"^\((.+?)\)").replace(more, "$1").into_owned();
    let amount = re!(r"^([\d.,]+) (\D+)$");
    let Some(one) = amount.exec(first) else { return FactParts { head: first.into(), unit: String::new(), rest } };
    let mut others = rest.split(", ");
    if units == Units::Metric
        && let Some(metric) = amount.exec(others.next().unwrap_or_default())
    {
        return FactParts { head: metric.or(1).into(), unit: metric.or(2).into(), rest: std::iter::once(first).chain(others).collect::<Vec<_>>().join(", ") };
    }
    FactParts { head: one.or(1).into(), unit: one.or(2).into(), rest }
}
bridge! {"factParts"=>|g|say(fact_parts(&g.get::<String>(0)?,g.get(1)?)),}
