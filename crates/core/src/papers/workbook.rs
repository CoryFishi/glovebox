use super::table_format::{FORMATS, shown_as};
use crate::{
    js::{num::number, text},
    zip::unzip,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Sheet {
    pub name: String,
    /// As Excel shows them, except that a day is always '2026-12-27', or '2026-12-27 14:30' if its time is shown too.
    /// What is only shown as a month or a year stays that: '2026-12', '2026'. Merged cells have their value in the first
    /// of them, so that a cost doesn't count twice.
    pub cells: Vec<Vec<String>>,
}
/// What all sheets of a file share.
struct Book {
    strings: Vec<String>,
    /// The format of every style.
    formats: Vec<String>,
    /// Whether days are counted from 1904, as Excel once did on a Mac.
    from_1904: bool,
}
struct Link {
    id: Option<String>,
    kind: String,
    path: String,
}
struct Element<'a> {
    about: HashMap<&'a str, String>,
    inside: &'a str,
}
impl Element<'_> {
    fn attr(&self, name: &str) -> Option<&str> {
        self.about.get(name).map(String::as_str)
    }
}
/// The elements with this name, whatever their prefix. One that is inside of another isn't found.
macro_rules! elements_of {
    ($xml:expr,$name:literal) => {
        re!(concat!(r"<(?:[\w.-]+:)?", $name, r#"((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(?:/>|>([^]*?)</(?:[\w.-]+:)?"#, $name, r"\s*>)"), "g")
            .all($xml)
            .map(|m| {
                let about = re!(r#"([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')"#, "g")
                    .all(m.or(1))
                    .map(|p| Ok((p.or(1), plain(p.get(2).unwrap_or(p.or(3)))?)))
                    .collect::<Result<_, String>>()?;
                Ok::<_, String>(Element { about, inside: m.or(2) })
            })
    };
}
/// The sheets of an XLSX file, without the hidden and the empty ones. Throws if it isn't one, or if it's damaged.
pub fn sheets_of(bytes: &[u8]) -> Result<Vec<Sheet>, String> {
    let files: HashMap<_, _> = unzip(bytes, None)?.into_iter().map(|(p, f)| (p.to_lowercase(), f)).collect();
    let read = |path: &str| files.get(&path.to_lowercase()).and_then(|b| text::decode(b, "utf-8", false)).unwrap_or_default();
    let links_of = |path: &str| -> Result<Vec<Link>, String> {
        let xml = read(&re!(r"[^/]*$").replace(path, "_rels/$&.rels"));
        elements_of!(&xml, "Relationship")
            .map(|r| {
                let r = r?;
                Ok(Link {
                    id: r.attr("Id").map(str::to_string),
                    kind: re!(r"^.*\/").replace(r.attr("Type").unwrap_or_default(), "").into_owned(),
                    path: target_of(path, r.attr("Target").unwrap_or_default())?,
                })
            })
            .collect()
    };
    let main = links_of("")?.into_iter().find(|l| l.kind == "officeDocument").map(|l| l.path).unwrap_or_else(|| "xl/workbook.xml".into());
    let workbook = read(&main);
    if !workbook.contains("sheet") {
        return Err("Not an XLSX file".into());
    }
    let links = links_of(&main)?;
    let part_of = |kind: &str| read(links.iter().find(|l| l.kind == kind).map_or("", |l| &l.path));
    let book = Book {
        strings: elements_of!(&part_of("sharedStrings"), "si").map(|s| text_in(s?.inside)).collect::<Result<_, _>>()?,
        formats: formats_in(&part_of("styles"))?,
        from_1904: elements_of!(&workbook, "workbookPr").next().transpose()?.is_some_and(|p| re!(r"^(1|true)$").test(p.attr("date1904").unwrap_or_default())),
    };
    let mut sheets = vec![];
    for sheet in elements_of!(&workbook, "sheet") {
        let sheet = sheet?;
        if sheet.attr("state").unwrap_or("visible") != "visible" {
            continue;
        }
        let path = links.iter().find(|l| l.id.as_deref() == sheet.attr("id")).map_or("", |l| &l.path);
        let cells = cells_in(&read(path), &book)?;
        if !cells.is_empty() {
            sheets.push(Sheet { name: sheet.attr("name").unwrap_or_default().into(), cells })
        }
    }
    Ok(sheets)
}
fn target_of(path: &str, target: &str) -> Result<String, String> {
    let t = target.trim_matches(|c| c <= ' ').replace(['\n', '\t', '\r'], "").replace('\\', "/");
    let t = t.split(['#', '?']).next().unwrap_or_default();
    let t = if let Some((_, host)) = t.split_once("://").or_else(|| t.strip_prefix("//").map(|s| ("", s))) {
        host.find('/').map_or("/", |i| &host[i..])
    } else {
        t
    };
    let base = if t.is_empty() {
        path.into()
    } else if let Some(root) = t.strip_prefix('/') {
        root.into()
    } else if let Some((folder, _)) = path.rsplit_once('/') {
        format!("{folder}/{t}")
    } else {
        t.to_string()
    };
    let mut pieces = vec![];
    for step in base.split('/') {
        match step.to_ascii_lowercase().as_str() {
            "." | "%2e" => continue,
            ".." | "%2e." | ".%2e" | "%2e%2e" => {
                pieces.pop();
            }
            _ => pieces.push(step),
        }
    }
    let joined = pieces.join("/");
    let mut decoded = vec![];
    let mut bytes = joined.bytes();
    while let Some(b) = bytes.next() {
        if b != b'%' {
            decoded.push(b);
            continue;
        }
        let mut hex = || bytes.next().and_then(|x| char::from(x).to_digit(16)).ok_or("URI malformed");
        decoded.push((hex()? * 16 + hex()?) as u8);
    }
    String::from_utf8(decoded).map_err(|_| "URI malformed".into())
}
fn cells_in(sheet: &str, book: &Book) -> Result<Vec<Vec<String>>, String> {
    let mut rows = vec![];
    let mut row = -1.;
    for r in elements_of!(sheet, "row") {
        let r = r?;
        row = r.attr("r").filter(|s| !s.is_empty()).map_or(row + 1., |s| number(s) - 1.);
        let mut cells = vec![];
        let mut column = -1.;
        for cell in elements_of!(r.inside, "c") {
            let cell = cell?;
            column = cell.attr("r").filter(|s| !s.is_empty()).map_or(column + 1., column_of);
            let value = text_of(&cell, book)?;
            if text::trim(&value).is_empty() || column < 0. || column.fract() != 0. {
                continue;
            }
            put(&mut cells, column, value)?;
        }
        if cells.is_empty() || row < 0. || row.fract() != 0. {
            continue;
        }
        put(&mut rows, row, cells)?;
    }
    Ok(rows)
}
fn put<T: Default>(items: &mut Vec<T>, place: f64, item: T) -> Result<(), String> {
    if place >= f64::from(u32::MAX) {
        return Err("Invalid array length".into());
    }
    let i = place as usize;
    if i >= items.len() {
        items.try_reserve(i + 1 - items.len()).map_err(|_| "Invalid array length")?;
        items.resize_with(i + 1, T::default);
    }
    items[i] = item;
    Ok(())
}
fn text_of(cell: &Element<'_>, book: &Book) -> Result<String, String> {
    let kind = cell.attr("t").unwrap_or("n");
    if kind == "inlineStr" {
        return text_in(cell.inside);
    }
    let value = plain(elements_of!(cell.inside, "v").next().transpose()?.map_or("", |v| v.inside))?;
    if value.is_empty() {
        return Ok(value);
    }
    let lookup = |items: &[String], s: &str| {
        let i = number(s);
        if i >= 0. && i.fract() == 0. { items.get(i as usize).cloned() } else { None }
    };
    Ok(match kind {
        "s" => lookup(&book.strings, &value).unwrap_or_default(),
        "b" => if value == "1" { "TRUE" } else { "FALSE" }.into(),
        "d" => text::slice(&value, 0, Some(16)).replacen('T', " ", 1).replacen(" 00:00", "", 1),
        "n" => shown_as(lookup(&book.formats, cell.attr("s").unwrap_or("0")).as_deref().unwrap_or("General"), number(&value), book.from_1904),
        _ => value,
    })
}
/// 'C12' is in the third column, which is number 2.
fn column_of(place: &str) -> f64 {
    re!(r"\d+$").replace(place, "").chars().fold(0., |n, c| n * 26. + f64::from(c.encode_utf16(&mut [0; 2])[0]) - 64.) - 1.
}
fn formats_in(styles: &str) -> Result<Vec<String>, String> {
    let own: HashMap<_, _> = elements_of!(styles, "numFmt")
        .map(|s| {
            let s = s?;
            Ok((number(s.attr("numFmtId").unwrap_or("undefined")).to_bits(), s.attr("formatCode").unwrap_or_default().to_string()))
        })
        .collect::<Result<_, String>>()?;
    let xml = elements_of!(styles, "cellXfs").next().transpose()?.map_or("", |e| e.inside);
    elements_of!(xml, "xf")
        .map(|s| {
            let id = number(s?.attr("numFmtId").unwrap_or("0"));
            Ok(own.get(&id.to_bits()).cloned().unwrap_or_else(|| FORMATS.get(&(id as u32)).filter(|_| id.fract() == 0.).copied().unwrap_or("General").into()))
        })
        .collect()
}
/// All of a text, whose parts can look different. Japanese files also tell how to pronounce it.
fn text_in(xml: &str) -> Result<String, String> {
    let xml = re!(r"<((?:\w+:)?rPh)\b[^]*?<\/\1>", "g").replace(xml, "");
    elements_of!(&xml, "t").map(|e| plain(e?.inside)).collect()
}
fn plain(xml: &str) -> Result<String, String> {
    if !xml.contains(['&', '\r']) && !xml.contains("_x") && !xml.contains("_X") {
        return Ok(xml.into());
    }
    let mut invalid = None;
    let xml = re!(r"&(?:#x([\da-f]+)|#(\d+)|(\w+));", "gi").replace_by(xml, |m| {
        if let Some(name) = m.get(3) {
            return match name {
                "amp" => "&",
                "lt" => "<",
                "gt" => ">",
                "quot" => "\"",
                "apos" => "'",
                _ => m.all(),
            }
            .into();
        }
        let code = m.get(1).map_or_else(|| m.or(2).parse(), |s| u32::from_str_radix(s, 16));
        match code {
            Ok(n) if n <= 0x10ffff => char::from_u32(n).unwrap_or(char::REPLACEMENT_CHARACTER).to_string(),
            _ => {
                if invalid.is_none() {
                    let n = m.get(1).map_or_else(|| number(m.or(2)), |h| number(&format!("0x{h}")));
                    invalid = Some(format!("Invalid code point {}", crate::js::Num(n)));
                }
                String::new()
            }
        }
    });
    if let Some(error) = invalid {
        return Err(error);
    }
    let mut units = Vec::new();
    let mut at = 0;
    for m in re!(r"_x([\da-f]{4})_", "gi").all(&xml) {
        units.extend(xml[at..m.start()].encode_utf16());
        units.push(u16::from_str_radix(m.or(1), 16).unwrap_or(0xfffd));
        at = m.end();
    }
    units.extend(xml[at..].encode_utf16());
    Ok(re!(r"\r\n?", "g").replace(&String::from_utf16_lossy(&units), "\n").into_owned())
}
bridge! {"sheetsOf"=>|g|say(sheets_of(&g.bytes(0)?)?),}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::zip::zip;
    #[test]
    fn character_references() {
        assert_eq!(plain("&#x110000;").unwrap_err(), "Invalid code point 1114112");
        assert_eq!(plain("_xD83D__xDE97_ &amp; &#x1f697;").unwrap(), "🚗 & 🚗");
    }
    #[test]
    fn prefixed_and_hidden() {
        let files = [
            (
                "xl/workbook.xml",
                r#"<x:workbook xmlns:r="r"><x:sheets><x:sheet name="A" r:id="one"/><x:sheet name="B" state="hidden" r:id="one"/></x:sheets></x:workbook>"#,
            ),
            ("xl/_rels/workbook.xml.rels", r#"<Relationships><Relationship Id="one" Type="t/worksheet" Target="/xl/A.xml"/></Relationships>"#),
            ("xl/a.xml", "<x:worksheet><x:sheetData><x:row r='2'><x:c r='AB2'><x:v>7</x:v></x:c></x:row></x:sheetData></x:worksheet>"),
        ];
        let sheets = sheets_of(&zip(files).unwrap()).unwrap();
        assert_eq!(sheets.len(), 1);
        assert_eq!(sheets[0].cells.len(), 2);
        assert_eq!(sheets[0].cells[1].len(), 28);
        assert_eq!(sheets[0].cells[1][27], "7");
        assert_eq!(sheets_of(&zip([("word/document.xml", "")]).unwrap()).unwrap_err(), "Not an XLSX file");
    }
    #[test]
    fn rich_text_and_styles() {
        let files = [
            ("_rels/.rels", "<Relationship Type='t/officeDocument' Target='xl/custom.xml'/>"),
            ("xl/custom.xml", "<workbookPr date1904='1'/><sheet name='Car &amp; log' r:id='one'/>"),
            (
                "xl/_rels/custom.xml.rels",
                "<Relationship Id='one' Type='t/worksheet' Target='../xl/A%20B.xml'/><Relationship Type='t/sharedStrings' Target='strings.xml'/><Relationship Type='t/styles' Target='styles.xml'/>",
            ),
            ("xl/A B.xml", "<row><c t='s'><v>0</v></c><c s='1'><v>43903</v></c><c s='2'><v>45.1</v></c><c t='inlineStr'><t>typed_x000D_\nhere</t></c></row>"),
            ("xl/strings.xml", "<si><r><t>Two </t></r><r><t>styles</t></r><rPh><t>aside</t></rPh></si>"),
            ("xl/styles.xml", "<numFmt numFmtId='164' formatCode='&quot;$&quot;#,##0.00'/><cellXfs><xf/><xf numFmtId='14'/><xf numFmtId='164'/></cellXfs>"),
        ];
        let sheets = sheets_of(&zip(files).unwrap()).unwrap();
        assert_eq!(sheets[0].name, "Car & log");
        assert_eq!(sheets[0].cells[0], ["Two styles", "2024-03-14", "$45.10", "typed\nhere"]);
    }
}
