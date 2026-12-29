//! What the computer around this crate knows: what time it is, how far that is from UTC, how English sorts, how to round, and which marks
//! letters are made of. In the page JavaScript is asked for all of it, because it is there already, and also for patterns.
//! Everywhere else it is the system, or a crate that comes with the program.

use std::cmp::Ordering;

#[cfg(not(target_arch = "wasm32"))]
mod asked {
    use super::Ordering;
    use chrono::{Local, NaiveDateTime, Offset, TimeZone, Utc};

    pub fn now() -> i64 {
        Utc::now().timestamp_millis()
    }
    pub fn offset(moment: i64) -> i64 {
        Local.timestamp_millis_opt(moment).single().map_or(0, |moment| i64::from(moment.offset().fix().local_minus_utc()) * 1000)
    }
    pub fn from_local(moment: NaiveDateTime) -> Option<i64> {
        Local.from_local_datetime(&moment).earliest().map(|moment| moment.timestamp_millis())
    }
    pub fn pow(base: f64, exponent: f64) -> f64 {
        base.powf(exponent)
    }
    pub fn ln(value: f64) -> f64 {
        value.ln()
    }
    pub fn sin(value: f64) -> f64 {
        value.sin()
    }
    pub fn hypot(x: f64, y: f64) -> f64 {
        x.hypot(y)
    }
    pub fn compare(a: &str, b: &str) -> Ordering {
        use icu_collator::{Collator, CollatorBorrowed, options::CollatorOptions};
        thread_local!(static ENGLISH: CollatorBorrowed<'static> = Collator::try_new(icu_locale_core::locale!("en-US").into(), CollatorOptions::default()).expect("English is always there"));
        ENGLISH.with(|english| english.compare(a, b))
    }
    pub fn normalize(text: &str, form: &str) -> String {
        use unicode_normalization::UnicodeNormalization;
        match form {
            "NFC" => text.nfc().collect(),
            "NFD" => text.nfd().collect(),
            "NFKC" => text.nfkc().collect(),
            _ => text.nfkd().collect(),
        }
    }
    pub fn without_marks(text: &str, form: &str) -> String {
        normalize(text, form).chars().filter(|sign| !unicode_normalization::char::is_combining_mark(*sign)).collect()
    }
}

/// `src/core/rust.ts` answers these.
#[cfg(target_arch = "wasm32")]
mod page {
    #[link(wasm_import_module = "page")]
    unsafe extern "C" {
        pub safe fn now() -> f64;
        pub safe fn offset(moment: f64) -> f64;
        pub safe fn from_local(moment: f64) -> f64;
        pub safe fn pow(base: f64, exponent: f64) -> f64;
        pub safe fn ln(value: f64) -> f64;
        pub safe fn sin(value: f64) -> f64;
        pub safe fn hypot(x: f64, y: f64) -> f64;
        pub fn compare(a: *const u8, a_length: usize, b: *const u8, b_length: usize) -> i32;
        /// How many bytes the answer has. `take` writes them down.
        pub fn normalize(text: *const u8, length: usize, form: usize, without_marks: bool) -> usize;
        /// The same, or -1 if it can't be read.
        pub fn decode(bytes: *const u8, length: usize, charset: *const u8, charset_length: usize, fatal: bool) -> i32;
        pub fn take(into: *mut u8);
        pub fn pattern(number: usize, pattern: *const u8, length: usize, flags: *const u8, flags_length: usize) -> usize;
        /// Puts a text on a place, for `test` and `find`.
        pub fn text(place: usize, text: *const u8, length: usize);
        pub safe fn test(pattern: usize, place: usize) -> bool;
        /// Says how many bytes the places take: two numbers for each group, or -1.
        pub safe fn find(pattern: usize, place: usize, from: usize, all: bool) -> usize;
    }
}

#[cfg(target_arch = "wasm32")]
mod asked {
    use super::{Ordering, page};
    use chrono::NaiveDateTime;

    pub fn now() -> i64 {
        page::now() as i64
    }
    pub fn offset(moment: i64) -> i64 {
        page::offset(moment as f64) as i64
    }
    pub fn from_local(moment: NaiveDateTime) -> Option<i64> {
        Some(page::from_local(moment.and_utc().timestamp_millis() as f64) as i64)
    }
    // The ones that come with WebAssembly round the last digit differently now and then.
    pub fn pow(base: f64, exponent: f64) -> f64 {
        page::pow(base, exponent)
    }
    pub fn ln(value: f64) -> f64 {
        page::ln(value)
    }
    pub fn sin(value: f64) -> f64 {
        page::sin(value)
    }
    pub fn hypot(x: f64, y: f64) -> f64 {
        page::hypot(x, y)
    }
    pub fn compare(a: &str, b: &str) -> Ordering {
        // SAFETY: the page only reads the two texts, and only during the call.
        unsafe { page::compare(a.as_ptr(), a.len(), b.as_ptr(), b.len()) }.cmp(&0)
    }
    fn normalized(text: &str, form: &str, without_marks: bool) -> String {
        let form = ["NFC", "NFD", "NFKC", "NFKD"].iter().position(|known| *known == form).unwrap_or(0);
        // SAFETY: the page reads the text and then writes as many bytes as it said.
        let bytes = unsafe {
            let mut bytes = vec![0; page::normalize(text.as_ptr(), text.len(), form, without_marks)];
            page::take(bytes.as_mut_ptr());
            bytes
        };
        String::from_utf8(bytes).unwrap_or_default()
    }
    pub fn decode(bytes: &[u8], charset: &str, fatal: bool) -> Option<String> {
        // SAFETY: the page reads the two and then writes as many bytes as it said.
        let text = unsafe {
            let mut text = vec![0; usize::try_from(page::decode(bytes.as_ptr(), bytes.len(), charset.as_ptr(), charset.len(), fatal)).ok()?];
            page::take(text.as_mut_ptr());
            text
        };
        String::from_utf8(text).ok()
    }
    pub fn normalize(text: &str, form: &str) -> String {
        normalized(text, form, false)
    }
    pub fn without_marks(text: &str, form: &str) -> String {
        normalized(text, form, true)
    }
}

/// Patterns, as the browser finds them.
#[cfg(target_arch = "wasm32")]
pub mod patterns {
    use super::page;
    use std::{cell::RefCell, ops::Range};

    pub struct Exact {
        number: usize,
        groups: usize,
        names: Vec<(Box<str>, usize)>,
    }
    #[derive(Clone, Debug)]
    pub struct Found {
        groups: Vec<Option<Range<usize>>>,
        names: Vec<(Box<str>, usize)>,
    }

    /// Many patterns look at the same few lines, so the page keeps the last ones instead of getting them again each time.
    const PLACES: usize = 256;
    thread_local! {
        static HANDED_OVER: RefCell<Vec<String>> = RefCell::new(vec![String::new(); PLACES + 1]);
        static COUNT: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
    }
    fn place_of(text: &str) -> usize {
        // Long ones share a place, so that not much is kept.
        let place = if text.len() > 2048 { PLACES } else { text.bytes().fold(5381_usize, |sum, byte| sum.wrapping_mul(33) ^ usize::from(byte)) % PLACES };
        HANDED_OVER.with_borrow_mut(|all| {
            if all[place] != text {
                text.clone_into(&mut all[place]);
                // SAFETY: the page only reads the text, and only during the call.
                unsafe { page::text(place, text.as_ptr(), text.len()) }
            }
        });
        place
    }

    impl Exact {
        pub fn new(pattern: &str, flags: &str) -> Self {
            let number = COUNT.get();
            COUNT.set(number + 1);
            // SAFETY: the page only reads the two texts, and only during the call.
            let groups = unsafe { page::pattern(number, pattern.as_ptr(), pattern.len(), flags.as_ptr(), flags.len()) };
            Self { number, groups, names: names_in(pattern) }
        }
        pub fn test(&self, text: &str) -> bool {
            page::test(self.number, place_of(text))
        }
        pub fn first(&self, text: &str, from: usize) -> Option<Found> {
            let from = if text.is_ascii() { from } else { text[..from].encode_utf16().count() };
            self.find(text, from, false).next()
        }
        pub fn all(&self, text: &str) -> impl Iterator<Item = Found> + use<> {
            self.find(text, 0, true)
        }
        fn find(&self, text: &str, from: usize, all: bool) -> impl Iterator<Item = Found> + use<> {
            let mut places = vec![0_i32; page::find(self.number, place_of(text), from, all) / 4];
            if !places.is_empty() {
                // SAFETY: the page writes as many bytes as it said.
                unsafe { page::take(places.as_mut_ptr().cast()) }
            }
            if !text.is_ascii() {
                in_bytes(text, &mut places);
            }
            let found: Vec<Found> = places
                .chunks_exact(self.groups * 2)
                .map(|groups| Found {
                    groups: groups.chunks_exact(2).map(|ends| (ends[0] >= 0).then(|| ends[0] as usize..ends[1] as usize)).collect(),
                    names: self.names.clone(),
                })
                .collect();
            found.into_iter()
        }
    }
    /// The browser counts in UTF-16 units.
    fn in_bytes(text: &str, places: &mut [i32]) {
        let mut bytes = Vec::with_capacity(text.len() + 1);
        for (at, sign) in text.char_indices() {
            bytes.extend(std::iter::repeat_n(at as i32, sign.len_utf16()));
        }
        bytes.push(text.len() as i32);
        for place in places.iter_mut().filter(|place| **place >= 0) {
            *place = bytes[*place as usize];
        }
    }
    fn names_in(pattern: &str) -> Vec<(Box<str>, usize)> {
        let (mut names, mut group, mut in_class, mut skip) = (vec![], 0, false, false);
        for (at, sign) in pattern.char_indices() {
            let rest = &pattern[at + sign.len_utf8()..];
            if std::mem::take(&mut skip) {
                continue;
            }
            match sign {
                '\\' => skip = true,
                '[' => in_class = true,
                ']' => in_class = false,
                '(' if !in_class => {
                    let name = rest.strip_prefix("?<").filter(|rest| !rest.starts_with(['=', '!'])).and_then(|rest| rest.split_once('>'));
                    if name.is_some() || !rest.starts_with('?') {
                        group += 1;
                    }
                    names.extend(name.map(|(name, _)| (name.into(), group)));
                }
                _ => {}
            }
        }
        names
    }

    impl Found {
        pub fn group(&self, at: usize) -> Option<Range<usize>> {
            self.groups.get(at).cloned().flatten()
        }
        pub fn groups(&self) -> impl Iterator<Item = &Option<Range<usize>>> {
            self.groups.iter()
        }
        pub fn range(&self) -> Range<usize> {
            self.group(0).unwrap_or_default()
        }
        pub fn start(&self) -> usize {
            self.range().start
        }
        pub fn end(&self) -> usize {
            self.range().end
        }
        pub fn named_group(&self, name: &str) -> Option<Range<usize>> {
            self.names.iter().filter(|(known, _)| **known == *name).find_map(|(_, at)| self.group(*at))
        }
        pub fn named_groups(&self) -> impl Iterator<Item = &(Box<str>, usize)> {
            self.names.iter()
        }
    }
}

#[cfg(target_arch = "wasm32")]
pub use asked::decode;
pub use asked::{compare, from_local, hypot, ln, normalize, now, offset, pow, sin, without_marks};
