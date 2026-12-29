use crate::records::{Entry, HowOver, NoticedEntry, Over, Work, changed, only};
use std::collections::HashSet;
/// What changes for the problems in the log when work is saved, changed or deleted. What it fixed is over since then,
/// and what it no longer fixes goes on again, unless other work fixed it too. None stands for work that isn't there.
pub fn noticed_after(entries: &[Entry], before: Option<&Work>, after: Option<&Work>) -> Vec<NoticedEntry> {
    let work = only::<Work>(entries);
    let by_others: HashSet<_> = work.iter().filter(|w| before.is_none_or(|b| w.id != b.id)).flat_map(|w| w.fixes.iter().flatten()).collect();
    only::<NoticedEntry>(entries)
        .iter()
        .filter_map(|entry| {
            let over = entry.over.as_ref();
            let is_fixed = over.is_some_and(|o| o.how == HowOver::Fixed);
            let fixes = |w: &Work| w.fixes.as_ref().is_some_and(|ids| ids.contains(&entry.id));
            let was = before.is_some_and(fixes);
            let Some(after) = after.filter(|w| fixes(w)) else {
                return (was && is_fixed && !by_others.contains(&entry.id)).then(|| changed(&**entry, |e| e.over = None, None));
            };
            // Its day moves along with the work. What came back since then stays open.
            let is_new = if was { is_fixed && over.is_some_and(|o| before.is_some_and(|b| o.on == b.on) && o.on != after.on) } else { !is_fixed };
            is_new.then(|| {
                changed(
                    &**entry,
                    |e| {
                        e.over = Some(Over {
                            on: after.on.clone(),
                            how: HowOver::Fixed,
                            text: over.and_then(|o| o.text.clone()).filter(|t| !t.is_empty()),
                            ..Default::default()
                        })
                    },
                    None,
                )
            })
        })
        .collect()
}
/// The work as it is without having fixed this.
pub fn without_fix(work: &Work, id: &str) -> Work {
    changed(
        work,
        |w| {
            if let Some(ids) = &mut w.fixes {
                ids.retain(|one| one != id);
                if ids.is_empty() {
                    w.fixes = None
                }
            }
        },
        None,
    )
}
#[test]
fn removes_only_the_named_fix() {
    let work = Work { fixes: Some(vec!["a".into(), "b".into(), "a".into()]), ..Default::default() };
    let other = without_fix(&work, "a");
    assert_eq!(other.fixes, Some(vec!["b".into()]));
    assert!(without_fix(&other, "b").fixes.is_none());
}
bridge! {
"noticedAfter"=>|g|say(noticed_after(&g.get::<Vec<_>>(0)?,g.get::<Option<_>>(1)?.as_ref(),g.get::<Option<_>>(2)?.as_ref())),
"withoutFix"=>|g|say(without_fix(&g.get(0)?,&g.get::<String>(1)?)),
}
