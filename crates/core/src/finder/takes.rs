use super::{
    fits::{Fit, Known, common_needs, fits_of, is_none},
    supplies::{Supply, supplies_for},
};
use crate::sort::InOrder;
use crate::{
    care::{Care, CareItem, services_of},
    jobs::Effort,
    looks::Looks,
    models::Tells,
};
use serde::{Deserialize, Serialize};
/// Something that a job takes from the store.
#[derive(Serialize)]
pub struct Take {
    pub supply: &'static Supply,
    /// What fits, as far as somebody has written it down.
    pub fits: Vec<Fit>,
    /// The job only takes it then: 'If the old ones are worn'. None if it always does.
    pub when: Option<String>,
}
pub fn takes_of(job: &str, looks: &Looks, care: &Known) -> Vec<Take> {
    let mut takes: Vec<_> = supplies_for(looks)
        .into_iter()
        .filter_map(|s| {
            let sometimes = s.maybe.unwrap_or_default().iter().find(|(k, _)| *k == job).map(|(_, v)| *v);
            if !s.jobs.contains(&job) && sometimes.is_none() {
                return None;
            }
            let fits = fits_of(s, care, Some(job));
            if is_none(&fits) {
                return None;
            }
            let needs = common_needs(&fits);
            let when = if !needs.is_empty() {
                Some(format!("Only with {}", needs.join(" and ")))
            }
            // The manual of this car wants a new one every time.
            else if fits.iter().any(|f| f.tells == Some(Tells::New)) {
                None
            } else {
                sometimes.map(Into::into)
            };
            Some(Take { supply: s, fits, when })
        })
        .collect();
    takes.order_by_key(|t| t.when.is_some());
    takes
}
/// What this car has none of, and the job is about nothing else: fluid for electric steering.
pub fn none_for(job: &str, looks: &Looks, care: &Known) -> Option<Take> {
    let mut first = None;
    for s in supplies_for(looks).into_iter().filter(|s| s.jobs.contains(&job)) {
        let fits = fits_of(s, care, Some(job));
        if !is_none(&fits) {
            return None;
        }
        first.get_or_insert(Take { supply: s, fits, when: None });
    }
    first
}
#[derive(Serialize)]
pub struct DueTakes {
    pub item: CareItem,
    pub takes: Vec<Take>,
}
/// What the jobs surely take that are due now or soon, each part once. A shop brings its own parts, so what a shop does
/// isn't in here.
pub fn due_takes(looks: &Looks, care: &Care) -> Vec<DueTakes> {
    let mut told = std::collections::HashSet::new();
    let known = Known::from(care);
    services_of(care)
        .into_iter()
        .flat_map(|s| s.items)
        .filter(|i| i.job.effort != Effort::Shop)
        .filter_map(|item| {
            let takes: Vec<_> = takes_of(item.job.id, looks, &known).into_iter().filter(|t| t.when.is_none() && told.insert(t.supply.id)).collect();
            (!takes.is_empty()).then_some(DueTakes { item, takes })
        })
        .collect()
}
/// Lines of what a job needs that are parts. All others are tools and rags.
pub fn is_part(line: &str) -> bool {
    re!(r"^(?:Oil of|A new |New |A quart|Ready-mixed|The fluid|A jug|Throttle cleaner|White lithium grease|Washer fluid)").test(line)
}
#[derive(Deserialize)]
struct ForCar<T> {
    looks: Looks,
    care: T,
}
bridge! {
"takesOf"=>|g|{let n=g.get::<ForCar<Known>>(1)?;say(takes_of(&g.get::<String>(0)?,&n.looks,&n.care))},
"noneFor"=>|g|{let n=g.get::<ForCar<Known>>(1)?;say(none_for(&g.get::<String>(0)?,&n.looks,&n.care))},
"dueTakes"=>|g|{let n=g.get::<ForCar<Care>>(0)?;say(due_takes(&n.looks,&n.care))},
"isPart"=>|g|say(is_part(&g.get::<String>(0)?)),
}
