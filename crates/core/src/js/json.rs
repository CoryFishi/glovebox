//! `JSON.stringify`, with numbers as JavaScript writes them. Everything that goes into a file goes through here.

use serde::Serialize;
use serde_json::ser::{CompactFormatter, Formatter, PrettyFormatter};
use std::io::{self, Write};

struct AsInJs<F>(F);

macro_rules! passes_on {
    ($($name:ident($($given:ident: $kind:ty),*)),* $(,)?) => {
        $(fn $name<W: ?Sized + Write>(&mut self, to: &mut W $(, $given: $kind)*) -> io::Result<()> { self.0.$name(to $(, $given)*) })*
    };
}

impl<F: Formatter> Formatter for AsInJs<F> {
    fn write_f64<W: ?Sized + Write>(&mut self, to: &mut W, value: f64) -> io::Result<()> {
        to.write_all(ryu_js::Buffer::new().format_finite(value).as_bytes())
    }
    passes_on!(
        begin_array(),
        end_array(),
        begin_array_value(first: bool),
        end_array_value(),
        begin_object(),
        end_object(),
        begin_object_key(first: bool),
        end_object_key(),
        begin_object_value(),
        end_object_value()
    );
}

fn written(value: &(impl Serialize + ?Sized), form: impl Formatter) -> String {
    let mut out = vec![];
    value.serialize(&mut serde_json::Serializer::with_formatter(&mut out, AsInJs(form))).expect("a value that JSON has words for");
    String::from_utf8(out).expect("JSON is text")
}

/// `JSON.stringify(value)`
pub fn stringify(value: &(impl Serialize + ?Sized)) -> String {
    written(value, CompactFormatter)
}
/// `JSON.stringify(value, null, 2)`
pub fn pretty(value: &(impl Serialize + ?Sized)) -> String {
    written(value, PrettyFormatter::with_indent(b"  "))
}
/// The text copy has one space per level.
pub fn indented(value: &(impl Serialize + ?Sized)) -> String {
    written(value, PrettyFormatter::with_indent(b" "))
}
