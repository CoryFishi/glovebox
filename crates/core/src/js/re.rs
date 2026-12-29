//! Regular expressions with the rules of JavaScript: `re!(r"(\d+) mi", "gi")`.
//!
//! `regress` follows those rules exactly, but it is slow to say no. In front of it stands a gate from the `regex` crate:
//! the same pattern without its conditions, which matches whenever the exact one can.
//!
//! In the page the browser's own engine is asked. It is there already, so the page loads no second one.

use std::borrow::Cow;
use std::ops::Range;
#[cfg(feature = "gate")]
use std::sync::{
    OnceLock,
    atomic::{AtomicU32, Ordering},
};

/// Worth building a gate for, because making one takes as long as this many tries without.
#[cfg(feature = "gate")]
const OFTEN: u32 = 48;

#[cfg(target_arch = "wasm32")]
use super::host::patterns::{Exact, Found};

#[cfg(not(target_arch = "wasm32"))]
type Found = regress::Match;
#[cfg(not(target_arch = "wasm32"))]
struct Exact(regress::Regex);
#[cfg(not(target_arch = "wasm32"))]
impl Exact {
    fn new(pattern: &str, flags: &str) -> Self {
        // Without u, [a-z] with i still means only ASCII letters. Folding the range
        // as Unicode would also admit ſ and K into words we can split at any byte.
        let expanded;
        let pattern = if flags.contains('i') && !flags.contains(['u', 'v']) && (pattern.contains("a-z") || pattern.contains("A-Z")) {
            static CLASSES: std::sync::LazyLock<regress::Regex> =
                std::sync::LazyLock::new(|| regress::Regex::new(r"\\.|\[(?:\\.|[^\]\\])*\]").expect("character classes"));
            expanded = CLASSES.replace_all_with(pattern, |found| {
                let class = &pattern[found.range()];
                if let Some(range) = ["a-z", "A-Z"].into_iter().find(|range| class.contains(range))
                    && !class.chars().any(|c| !c.is_ascii() && c.is_alphabetic())
                {
                    format!("(?-i:{})", class.replacen(range, "a-zA-Z", 1))
                } else {
                    class.into()
                }
            });
            expanded.as_str()
        } else {
            pattern
        };
        Self(regress::Regex::with_flags(pattern, flags).unwrap_or_else(|error| panic!("/{pattern}/{flags}: {error}")))
    }
    fn test(&self, text: &str) -> bool {
        self.0.find(text).is_some()
    }
    fn first(&self, text: &str, from: usize) -> Option<Found> {
        self.0.find_from(text, from).next()
    }
    fn all<'r, 't>(&'r self, text: &'t str) -> impl Iterator<Item = Found> + use<'r, 't> {
        self.0.find_iter(text)
    }
}

pub struct Re {
    exact: Exact,
    global: bool,
    #[cfg(feature = "gate")]
    source: (Box<str>, bool, bool),
    #[cfg(feature = "gate")]
    tries: AtomicU32,
    #[cfg(feature = "gate")]
    gate: OnceLock<Option<regex::Regex>>,
}

/// A regular expression that is made once, where it stands. Pattern and flags are the same as in JavaScript.
#[macro_export]
macro_rules! re {
    ($pattern:expr) => {
        $crate::re!($pattern, "")
    };
    ($pattern:expr, $flags:expr) => {{
        static RE: std::sync::LazyLock<$crate::js::Re> = std::sync::LazyLock::new(|| $crate::js::Re::new($pattern, $flags));
        &*RE
    }};
}

/// One match. Places are in bytes.
#[derive(Clone, Debug)]
pub struct Caps<'t> {
    text: &'t str,
    found: Found,
}

impl<'t> Caps<'t> {
    /// Group `at`, or the whole match for 0. `None` where it took no part, which is `undefined` in JavaScript.
    pub fn get(&self, at: usize) -> Option<&'t str> {
        self.range(at).map(|range| &self.text[range])
    }
    /// Group `at`, or nothing.
    pub fn or(&self, at: usize) -> &'t str {
        self.get(at).unwrap_or("")
    }
    pub fn all(&self) -> &'t str {
        &self.text[self.found.range()]
    }
    pub fn name(&self, name: &str) -> Option<&'t str> {
        self.found.named_group(name).map(|range| &self.text[range])
    }
    pub fn range(&self, at: usize) -> Option<Range<usize>> {
        self.found.group(at)
    }
    pub fn start(&self) -> usize {
        self.found.start()
    }
    pub fn end(&self) -> usize {
        self.found.end()
    }
    /// The text it was found in.
    pub fn input(&self) -> &'t str {
        self.text
    }
    pub fn len(&self) -> usize {
        self.found.groups().count()
    }
    pub fn is_empty(&self) -> bool {
        false
    }

    /// What `$1`, `$<name>`, `$&` and `$$` stand for in a replacement.
    fn expand(&self, with: &str, into: &mut String) {
        let mut rest = with;
        while let Some(at) = rest.find('$') {
            into.push_str(&rest[..at]);
            rest = &rest[at + 1..];
            let digits = rest.bytes().take(2).take_while(u8::is_ascii_digit).count();
            let fits = (1..=digits).rev().find(|&count| (1..self.len()).contains(&rest[..count].parse().unwrap_or(0)));
            if let Some(count) = fits {
                into.push_str(self.or(rest[..count].parse().unwrap_or(0)));
                rest = &rest[count..];
            } else if let Some(more) = rest.strip_prefix('$') {
                into.push('$');
                rest = more;
            } else if let Some(more) = rest.strip_prefix('&') {
                into.push_str(self.all());
                rest = more;
            } else if let Some((name, more)) =
                rest.strip_prefix('<').and_then(|more| more.split_once('>')).filter(|_| self.found.named_groups().next().is_some())
            {
                into.push_str(self.name(name).unwrap_or(""));
                rest = more;
            } else {
                into.push('$');
            }
        }
        into.push_str(rest);
    }
}

impl Re {
    /// Panics if the pattern is wrong, because it is a part of this program.
    pub fn new(pattern: impl AsRef<str>, flags: &str) -> Self {
        let pattern = pattern.as_ref();
        let kept: String = flags.chars().filter(|flag| "imsuv".contains(*flag)).collect();
        let exact = Exact::new(pattern, &kept);
        Self {
            exact,
            global: flags.contains('g'),
            #[cfg(feature = "gate")]
            source: (pattern.into(), flags.contains('i'), flags.contains('m')),
            #[cfg(feature = "gate")]
            tries: AtomicU32::new(0),
            #[cfg(feature = "gate")]
            gate: OnceLock::new(),
        }
    }

    #[cfg(feature = "gate")]
    fn may_match(&self, text: &str) -> bool {
        if self.gate.get().is_none() && self.tries.fetch_add(1, Ordering::Relaxed) < OFTEN {
            return true;
        }
        let gate = self.gate.get_or_init(|| {
            let (pattern, ignores_case, many_lines) = &self.source;
            regex::RegexBuilder::new(&loosened(pattern)?).case_insensitive(*ignores_case).multi_line(*many_lines).dot_matches_new_line(true).build().ok()
        });
        // In a negated class a wider definition of space or word can turn a match into a miss.
        gate.as_ref().is_none_or(|gate| gate.is_match(text) || (!text.is_ascii() && text.contains(['\u{85}', 'ſ', 'K'])))
    }
    #[cfg(not(feature = "gate"))]
    fn may_match(&self, _: &str) -> bool {
        true
    }

    /// `re.test(text)`
    pub fn test(&self, text: &str) -> bool {
        self.may_match(text) && self.exact.test(text)
    }

    /// The first match: `re.exec(text)`, and `text.match(re)` without the flag `g`.
    pub fn exec<'t>(&self, text: &'t str) -> Option<Caps<'t>> {
        self.exec_from(text, 0)
    }

    /// The first match that begins at this byte or later: `re.exec(text)` with a `lastIndex`.
    pub fn exec_from<'t>(&self, text: &'t str, from: usize) -> Option<Caps<'t>> {
        if from > text.len() || !self.may_match(text) {
            return None;
        }
        self.exact.first(text, from).map(|found| Caps { text, found })
    }

    /// `text.matchAll(re)`
    pub fn all<'r, 't>(&'r self, text: &'t str) -> impl Iterator<Item = Caps<'t>> + use<'r, 't> {
        self.may_match(text).then(|| self.exact.all(text)).into_iter().flatten().map(move |found| Caps { text, found })
    }

    /// The texts of all matches: `text.match(re)` with the flag `g`. Empty where that is `null`.
    pub fn matches<'t>(&self, text: &'t str) -> Vec<&'t str> {
        self.all(text).map(|caps| caps.all()).collect()
    }

    /// `text.search(re)`, in bytes
    pub fn search(&self, text: &str) -> Option<usize> {
        self.exec(text).map(|caps| caps.start())
    }

    /// `text.replace(re, '…$1…')`: every match with the flag `g`, and the first one without it.
    pub fn replace<'t>(&self, text: &'t str, with: &str) -> Cow<'t, str> {
        self.put(text, |caps, into| caps.expand(with, into))
    }

    /// `text.replace(re, (all, one) => …)`
    pub fn replace_by<'t, S: AsRef<str>>(&self, text: &'t str, mut by: impl FnMut(&Caps<'t>) -> S) -> Cow<'t, str> {
        self.put(text, |caps, into| into.push_str(by(caps).as_ref()))
    }

    fn put<'t>(&self, text: &'t str, mut put: impl FnMut(&Caps<'t>, &mut String)) -> Cow<'t, str> {
        let mut out = String::new();
        let mut done = 0;
        let mut any = false;
        let first = if self.global { None } else { self.exec(text) };
        for caps in first.into_iter().chain(self.global.then(|| self.all(text)).into_iter().flatten()) {
            any = true;
            out.push_str(&text[done..caps.start()]);
            put(&caps, &mut out);
            done = caps.end();
        }
        if !any {
            return Cow::Borrowed(text);
        }
        out.push_str(&text[done..]);
        Cow::Owned(out)
    }

    /// `text.split(re)` for a pattern without groups.
    pub fn split<'t>(&self, text: &'t str) -> Vec<&'t str> {
        self.split_with(text).into_iter().map(|part| part.unwrap_or("")).collect()
    }

    /// `text.split(re)`, with the groups of each match between the parts, as JavaScript does it.
    pub fn split_with<'t>(&self, text: &'t str) -> Vec<Option<&'t str>> {
        if text.is_empty() {
            return if self.exec(text).is_some() { vec![] } else { vec![Some("")] };
        }
        let mut parts = vec![];
        let mut begun = 0;
        for caps in self.all(text) {
            // One that is empty parts nothing at the very end or right after another.
            if caps.end() == begun || caps.start() >= text.len() {
                continue;
            }
            parts.push(Some(&text[begun..caps.start()]));
            parts.extend((1..caps.len()).map(|at| caps.get(at)));
            begun = caps.end();
        }
        parts.push(Some(&text[begun..]));
        parts
    }
}

/// The pattern without lookarounds, word boundaries and references to groups, in the form the `regex` crate reads.
/// `None` where that can't be done safely.
#[cfg(feature = "gate")]
fn loosened(pattern: &str) -> Option<String> {
    let signs: Vec<char> = pattern.chars().collect();
    let next = |at: usize| signs.get(at + 1).copied();
    let mut out = String::with_capacity(pattern.len() + 16);
    let mut in_class = false;
    let mut at = 0;
    while at < signs.len() {
        let sign = signs[at];
        if sign == '\\' {
            let kind = next(at)?;
            match kind {
                'b' | 'B' if !in_class => out.push_str("(?:)"),
                '1'..='9' | 'k' if !in_class => return None,
                'c' => return None,
                'b' => out.push_str("\\x08"),
                '0' => out.push_str("\\x00"),
                'd' => out.push_str(if in_class { "0-9" } else { "[0-9]" }),
                'D' => out.push_str("[^0-9]"),
                'w' => out.push_str(if in_class { "0-9A-Za-z_\u{17f}\u{212a}" } else { "[0-9A-Za-z_\u{17f}\u{212a}]" }),
                // The two letters above count as `\w` only with some flags, so here both answers have to pass.
                'W' => out.push_str("[^0-9A-Za-z_]"),
                's' => out.push_str(if in_class { "\\s\u{feff}" } else { "[\\s\u{feff}]" }),
                'S' => out.push_str("[^\\t-\\r \u{a0}]"),
                'x' | 'u' | 'p' | 'P' | 'n' | 'r' | 't' | 'f' | 'v' => out.extend(['\\', kind]),
                _ if kind.is_ascii_alphanumeric() => return None,
                _ if kind.is_ascii() => out.extend(['\\', kind]),
                _ => out.push(kind),
            }
            at += 2;
            continue;
        }
        if in_class {
            match sign {
                ']' => {
                    in_class = false;
                    out.push(']');
                }
                '[' | '&' | '~' => out.extend(['\\', sign]),
                _ => out.push(sign),
            }
            at += 1;
            continue;
        }
        if sign == '[' {
            match (next(at), signs.get(at + 2)) {
                (Some(']'), _) => return None,
                (Some('^'), Some(']')) => {
                    out.push_str("(?s:.)");
                    at += 3;
                }
                (Some('^'), _) => {
                    in_class = true;
                    out.push_str("[^");
                    at += 2;
                }
                _ => {
                    in_class = true;
                    out.push('[');
                    at += 1;
                }
            }
            continue;
        }
        let begins = |start: &str| start.chars().enumerate().all(|(more, sign)| signs.get(at + more) == Some(&sign));
        if ["(?=", "(?!", "(?<=", "(?<!"].iter().any(|start| begins(start)) {
            at = end_of_group(&signs, at)?;
            out.push_str("(?:)");
            continue;
        }
        // A brace that is no count stands for itself in JavaScript.
        if sign == '{' && !next(at)?.is_ascii_digit() {
            out.push('\\');
        }
        out.push(sign);
        at += 1;
    }
    Some(out)
}

#[cfg(feature = "gate")]
fn end_of_group(signs: &[char], mut at: usize) -> Option<usize> {
    let (mut depth, mut in_class) = (0, false);
    loop {
        match signs.get(at)? {
            '\\' => at += 1,
            '[' if !in_class => in_class = true,
            ']' if in_class => in_class = false,
            '(' if !in_class => depth += 1,
            ')' if !in_class => {
                depth -= 1;
                if depth == 0 {
                    return Some(at + 1);
                }
            }
            _ => {}
        }
        at += 1;
    }
}

#[cfg(test)]
mod tests {
    use super::Re;

    #[test]
    fn replaces_like_javascript() {
        assert_eq!(re!(r"(\d) (?=mi\b)", "g").replace("50 mi or 80 mi, 3 miles", "$1_"), "50_mi or 80_mi, 3 miles");
        assert_eq!(re!(r"(?<a>x)(y)?").replace("xz xz", "[$<a>|$2|$&|$$|$9]"), "[x||x|$|$9]z xz");
        assert_eq!(re!("", "g").replace("abc", "-"), "-a-b-c-");
    }

    #[test]
    fn splits_like_javascript() {
        assert_eq!(re!(r"\s*,\s*").split("a , b,c"), ["a", "b", "c"]);
        assert_eq!(re!("").split("abc"), ["a", "b", "c"]);
        assert_eq!(re!(",").split(""), [""]);
        assert_eq!(re!(",").split(",a,"), ["", "a", ""]);
        assert_eq!(re!(r"(-)|(\+)").split_with("a-b+c"), [Some("a"), Some("-"), None, Some("b"), None, Some("+"), Some("c")]);
        assert_eq!(re!(r"(?=[A-Z])").split("aBcD"), ["a", "Bc", "D"]);
    }

    #[test]
    fn exclusions_still_let_unusual_letters_and_marks_through() {
        for (pattern, flags, text) in [(r"^[^\s]$", "", "\u{85}"), (r"^[^\w]$", "", "ſ"), (r"^[^a-z]$", "i", "K")] {
            let re = Re::new(pattern, flags);
            for _ in 0..60 {
                assert!(re.test(text), "{pattern}");
            }
        }
    }

    /// The gate comes up after many tries, and must not change any answer.
    #[test]
    fn a_gate_changes_nothing() {
        for (pattern, flags, yes, no) in [
            (r"(?<!\w)oil(?! pan)\b", "i", "Oil change", "coil pan"),
            (r"^[^]{3}\s$", "", "a\nb\u{feff}", "ab "),
            (r"\bx{2}|{a", "", "xx", "x x"),
            (r"[\d-]+[&[]\/", "", "1-2[/", "12/"),
        ] {
            let re = Re::new(pattern, flags);
            for _ in 0..200 {
                assert!(re.test(yes), "{pattern}");
                assert!(!re.test(no), "{pattern}");
            }
        }
    }
}
