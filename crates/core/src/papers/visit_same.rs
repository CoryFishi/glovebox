//! Tells whether two sentences are about the same thing. Papers name most things more than once.
use super::{
    job_words::parts_named,
    visit_lines::{says, shape_of},
    visit_words::{Cache, plain_of},
};
use crate::js::Re;
use indexmap::IndexSet;
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;
/// Tells whether two sentences are about the same thing. Papers name most things more than once.

static SIDES: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:left|right|front|rear|upper|lower|inner|outer|driver|passenger)$", ""));
static EMPTY: LazyLock<Re> = LazyLock::new(|| {
    Re::new(
        r"^(?:and|the|for|with|from|new|set|both|two|all|assembly|asm|service|labor|old|out|off|was|were|has|been|includ\w*|system|complimentary|perform\w*|vehicle|car)$",
        "",
    )
});
static REPLACED: LazyLock<Re> = LazyLock::new(|| {
    says(&[
        "replaced",
        "replace",
        "replacement",
        "installed",
        "install",
        "installation",
        "remove",
        "removed",
        "rebuilt",
        "swapped",
        "changed",
        "fitted",
        "renewed",
    ])
});
/// 'Tire hotel' is where the other tires are stored.
static STORED: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:hotel|stor(?:e|ed|age|ing))$", ""));

const OPPOSITES: [(&str, &str); 5] = [("left", "right"), ("front", "rear"), ("upper", "lower"), ("inner", "outer"), ("driver", "passenger")];
fn stem_of(word: &str) -> String {
    if STORED.test(word) { "store".into() } else { re!(r"(?:ed|es|s|ing)$").replace(word, "").chars().take(6).collect() }
}
#[derive(Default, Clone, Debug, Serialize, Deserialize)]
pub struct Content {
    pub words: IndexSet<String>,
    pub sides: IndexSet<String>,
}
/// The words that say what a sentence is about, without where it is and what was done.
pub fn content_of(text: &str) -> Content {
    static CACHE: LazyLock<Cache<Content>> = LazyLock::new(Cache::default);
    CACHE.get(text, |s| {
        // 'HOSE ASM,RR BRK' is the part for 'replaced rear brake hose'.
        let mut own = Content::default();
        for m in re!("[a-z]{3,}", "g").all(&plain_of(s).text) {
            let w = m.all();
            if SIDES.test(w) {
                own.sides.insert(w.into());
            } else if !EMPTY.test(w) && !REPLACED.test(&shape_of(w)) {
                own.words.insert(stem_of(w));
            }
        }
        own
    })
}
/// The left one and the right one are two.
fn apart(a: &Content, b: &Content) -> bool {
    OPPOSITES.iter().any(|&(one, other)| {
        [(a, b), (b, a)].iter().any(|(x, y)| x.sides.contains(one) && !x.sides.contains(other) && y.sides.contains(other) && !y.sides.contains(one))
    })
}
pub fn is_same(one: &str, other: &str) -> bool {
    let (a, b) = (content_of(one), content_of(other));
    let (few, many) = if a.words.len() <= b.words.len() { (&a, &b) } else { (&b, &a) };
    if few.words.is_empty() {
        return many.words.is_empty();
    }
    if few.words.contains("store") && many.words.contains("store") {
        return true;
    }
    !apart(&a, &b) && few.words.intersection(&many.words).count() as f64 > few.words.len() as f64 * 0.6
}
/// Whether text has all the words of something that finding names: 'play in wheel bearing' and 'replaced wheel hub and bearing'.
pub fn is_about(text: &str, finding: &str) -> bool {
    let own = content_of(text);
    !apart(&own, &content_of(finding))
        && parts_named(finding).iter().any(|s| {
            let words = content_of(s).words;
            !words.is_empty() && words.is_subset(&own.words)
        })
}
bridge! {
"contentOf"=>|g|{let c=content_of(&g.get::<String>(0)?);say(serde_json::json!({"words":say_set(c.words)?,"sides":say_set(c.sides)?}))},
"isSame"=>|g|say(is_same(&g.get::<String>(0)?,&g.get::<String>(1)?)),
"isAbout"=>|g|say(is_about(&g.get::<String>(0)?,&g.get::<String>(1)?)),
}
