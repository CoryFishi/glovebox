//! Finds what an owner means in a long list, such as the symptoms or the jobs, whatever words and endings they use.

use crate::js::{num, text::len};
use crate::sort::InOrder;
use std::{collections::HashSet, sync::LazyLock};
/// They are in every other question and tell nothing apart.
static FILLERS: LazyLock<HashSet<&str>> = LazyLock::new(|| {
    "a about after all always am an and any are as at be been before broke broken but by came can cant car cars come comes coming could did didnt do
  does doesnt doing dont feel feeling feels for from get gets getting go goes going gone got had has have having how i if ill im in into is isnt it
  its ive just keeps kind like lot lots make makes making me my no not now of on only or our really seems so some something sometimes sound sounds
  suddenly than that the their them then there they this to too truck up vehicle very was we went what when whenever where which while why will with
  wont would you your"
        .split_whitespace()
        .collect()
});

struct Word {
    whole: String,
    /// Without its ending: 'brak' for 'brakes', 'braking' and 'brake', 'stal' for 'stalls' and 'stalling'.
    stem: String,
}

fn stem_of(word: &str) -> String {
    let stem = re!(r"^(.{3,}?)(?:ies|ing|ed|es|s|y|e)$").replace(word, "$1");
    re!(r"(.)\1$").replace(&stem, "$1").into_owned()
}
fn words_of(text: &str) -> Vec<Word> {
    let lower = text.to_lowercase();
    let words = re!(r"['’]", "g").replace(&lower, "");
    let words = re!(r"\ba\/c\b", "g").replace(&words, "ac");
    re!(r"[^\p{L}\p{N}]+", "u")
        .split(&words)
        .into_iter()
        .filter(|w| len(w) > 1 && !FILLERS.contains(w))
        .map(|w| Word { whole: w.into(), stem: stem_of(w) })
        .collect()
}
/// From 0 to 1. The more of a word is typed, the better it fits, so the list settles while the owner is still typing.
fn fit(typed: &Word, word: &Word) -> f64 {
    if typed.whole == word.whole {
        1.
    } else if typed.stem == word.stem {
        0.95
    } else if word.whole.starts_with(&typed.whole) {
        len(&typed.whole) as f64 / len(&word.whole) as f64
    } else {
        0.
    }
}
/// One letter wrong, missing, too many or swapped with the next one: 'squeek', 'transmision', 'strat'. The first one is usually right.
fn almost(a: &[u16], b: &[u16]) -> bool {
    if a.len() > b.len() {
        return almost(b, a);
    }
    // Short words are too much alike for this: 'hit' and 'hiss', 'try' and 'tray'.
    if a.len() < 4 {
        return false;
    }
    let at = a.iter().zip(b).take_while(|(x, y)| x == y).count();
    if at == 0 {
        return false;
    }
    let tail = |word: &[u16], n: usize| n.min(word.len());
    let swapped = a.get(at) == b.get(at + 1) && a.get(at + 1) == b.get(at) && a[tail(a, at + 2)..] == b[tail(b, at + 2)..];
    swapped || a[at..] == b[tail(b, at + 1)..] || a[tail(a, at + 1)..] == b[tail(b, at + 1)..]
}
/// Whether there are only words such as "the" or "my car" in it. For those, a search gives back everything.
pub fn says_nothing(text: &str) -> bool {
    words_of(text).is_empty()
}

/// The items that fit what was typed, best first, and all of them if it says nothing. The callback tells where to look and how much a hit there counts.
pub fn rank<'a, T: Clone>(text: &str, items: &'a [T], texts_of: impl Fn(&'a T) -> Vec<(&'a str, f64)>) -> Vec<T> {
    let typed = words_of(text);
    if typed.is_empty() {
        return items.to_vec();
    }
    let words: Vec<Vec<_>> = items
        .iter()
        .map(|item| texts_of(item).into_iter().flat_map(|(part, weight)| words_of(part).into_iter().map(move |word| (word, weight))).collect())
        .collect();
    let mut entries: Vec<_> = items.iter().map(|item| (item, 0.)).collect();
    let hits_of =
        |fits: &dyn Fn(&Word) -> f64| words.iter().map(|words| words.iter().map(|(word, weight)| weight * fits(word)).fold(0., f64::max)).collect::<Vec<_>>();
    for word in typed {
        let mut hits = hits_of(&|other| fit(&word, other));
        // A word that is somewhere in the list is no typo, or 'fuses' would find 'fumes'.
        if !hits.iter().any(|h| *h != 0.) {
            let stem: Vec<_> = word.stem.encode_utf16().collect();
            hits = hits_of(&|other| f64::from(almost(&stem, &other.stem.encode_utf16().collect::<Vec<_>>())));
        }
        let count = hits.iter().filter(|h| **h != 0.).count();
        if count == 0 {
            continue;
        }
        // 'Eggs' says more than 'light', because only one item has it.
        let rarity = num::ln(1. + items.len() as f64 / count as f64);
        for ((_, score), hit) in entries.iter_mut().zip(hits) {
            *score += hit * rarity;
        }
    }
    let best = entries.iter().map(|(_, s)| *s).fold(0., f64::max);
    // Not 'best / 3', which rounds: a hit that counts exactly a third would come and go with the length of the list.
    entries.retain(|(_, s)| *s > 0. && *s * 3. >= best);
    entries.order_by(|a, b| b.1.total_cmp(&a.1));
    entries.into_iter().map(|(item, _)| item.clone()).collect()
}

#[test]
fn endings_typos_and_ties() {
    let items = ["brakes", "braking", "transmission", "fumes", "fuses"];
    let find = |text: &str| rank(text, &items, |s| vec![(*s, 1.)]);
    assert_eq!(find("my car"), items);
    assert_eq!(find("brake"), ["brakes", "braking"]);
    assert_eq!(find("transmision"), ["transmission"]);
    assert_eq!(find("fuses"), ["fuses"]);
}

bridge! {
    "saysNothing" => |g| say(says_nothing(&g.get::<String>(0)?)),
    // Only the page looks for its texts itself, so this gives back their places.
    "ranked" => |g| {
        let texts = g.get::<Vec<Vec<(String, f64)>>>(1)?;
        let places: Vec<_> = (0..texts.len()).collect();
        say(rank(&g.get::<String>(0)?, &places, |at| texts[*at].iter().map(|(text, weight)| (text.as_str(), *weight)).collect()))
    },
}
