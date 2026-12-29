//! What a file is, told from its content. A name can be wrong, and photos from a phone often have none.
use crate::sort::InOrder;
use crate::{js::text, zip::paths_in};
/// Whoever wants to keep a larger one has something else than a paper.
pub const LARGEST: usize = 50 * 1024 * 1024;
pub const XLSX: &str = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
pub fn is_spreadsheet(kind: &str) -> bool {
    matches!(kind, XLSX | "text/csv")
}
/// Every letter stands for one byte, so bytes can be searched like a text.
pub fn letters(bytes: &[u8]) -> String {
    bytes.iter().copied().map(char::from).collect()
}
pub fn bytes_of(letters: &str) -> Vec<u8> {
    letters.chars().map(|c| c.encode_utf16(&mut [0; 2])[0] as u8).collect()
}
fn known(start: &str) -> Option<&'static str> {
    if re!(r"^\xff\xd8\xff").test(start) {
        return Some("image/jpeg");
    }
    if re!(r"^\x89PNG\r\n\x1a\n").test(start) {
        return Some("image/png");
    }
    if re!(r"^RIFF[^]{4}WEBP").test(start) {
        return Some("image/webp");
    }
    if re!(r"^GIF8").test(start) {
        return Some("image/gif");
    }
    if re!(r"^BM[^]{4}\0{4}").test(start) {
        return Some("image/bmp");
    }
    if re!(r"^(\xff\x0a|\0\0\0\x0cJXL )").test(start) {
        return Some("image/jxl");
    }
    // An AVIF often calls itself 'mif1' as well, so it has to come first.
    if re!(r"^[^]{4}ftyp[^]{0,48}avi[fs]").test(start) {
        return Some("image/avif");
    }
    if re!(r"^[^]{4}ftyp(hei|hev|mif1|msf1)").test(start) {
        return Some("image/heic");
    }
    // Some programs put a few lines before the PDF.
    if re!(r"^[^]{0,1024}%PDF-").test(start) {
        return Some("application/pdf");
    }

    None
}
/// 'locked' for an Excel file with a password, 'unknown' for what nobody here can open. The name only helps where texts look alike.
pub fn type_of(bytes: &[u8], name: &str) -> &'static str {
    let start = letters(&bytes[..bytes.len().min(1100)]);
    // This comes first, because a PDF that lies in a ZIP file can stand right at its beginning.
    if start.starts_with("PK\x03\x04") {
        return if is_workbook(bytes) { XLSX } else { "unknown" };
    }
    if let Some(kind) = known(&start) {
        return kind;
    }
    if bytes.starts_with(b"\xd0\xcf\x11\xe0") {
        return if letters(bytes).contains("E\0n\0c\0r\0y\0p\0t\0e\0d\0P\0a\0c\0k\0a\0g\0e") { "locked" } else { "unknown" };
    }
    let Some(text) = text_of(bytes, None) else { return "unknown" };
    if text.starts_with("{\\rtf") {
        return "unknown";
    }
    if is_mail(&text) {
        return "message/rfc822";
    }
    if re!(r"^\s*(<\?xml[^>]*>\s*)?(<!--[^]*?-->\s*)*<(!doctype html|html|head|body|table|div|meta)\b", "i").test(&text) {
        return "text/html";
    }
    if re!(r"^\s*<(\?xml|svg)\b", "i").test(&text) {
        return "unknown";
    }
    if re!(r"\.(csv|tsv)$", "i").test(name) || is_table(&text) { "text/csv" } else { "text/plain" }
}
/// A ZIP file that has a spreadsheet lying in it isn’t one itself.
fn is_workbook(bytes: &[u8]) -> bool {
    match paths_in(bytes) {
        Ok(paths) => paths.iter().any(|p| re!(r"^xl\/workbook", "i").test(p)),
        // What is in it stands at its end, so half a file has no such list.
        Err(_) => letters(bytes).contains("xl/workbook"),
    }
}
/// None if it isn't a text at all.
pub fn text_of(bytes: &[u8], charset: Option<&str>) -> Option<String> {
    let text = decoded(bytes, charset)?;
    let odd = re!(r"[\0-\x08\x0e-\x1a\x1c-\x1f\ufffd]", "g").all(&text).count();
    (odd <= text::len(&text) / 100).then_some(text)
}
fn decoded(bytes: &[u8], charset: Option<&str>) -> Option<String> {
    if bytes.starts_with(b"\xfe\xff") {
        return text::decode(bytes, "utf-16be", false);
    }
    // Excel and Notepad call this 'Unicode'. Some programs leave out its mark.
    if bytes.starts_with(b"\xff\xfe") || matches!(bytes, [_, 0, _, 0, ..]) {
        return text::decode(bytes, "utf-16le", false);
    }
    text::decode(bytes, "utf-8", true)
        .or_else(|| charset.and_then(|name| text::decode(bytes, name, true)))
        .or_else(|| text::decode(bytes, "windows-1252", false))
}
/// A saved e-mail starts with lines such as 'From: …', and an empty line ends them.
fn is_mail(text: &str) -> bool {
    let text = text::trim_start(text);
    let head = &text[..re!(r"\r?\n\r?\n").search(text).unwrap_or(text.len())];
    let names: std::collections::HashSet<_> = re!(r"^[\w-]+(?=:)", "gm").matches(head).into_iter().map(str::to_lowercase).collect();
    let typical = ["from", "to", "subject", "date", "received", "message-id", "return-path"].into_iter().filter(|&s| names.contains(s)).count();
    if names.contains("mime-version") { typical >= 1 } else { names.contains("message-id") && typical >= 3 }
}
/// Cells somebody copied out of a spreadsheet have tabs between them. Sentences have commas too, but not the same number in every line.
fn is_table(text: &str) -> bool {
    let lines: Vec<_> = re!(r"\r?\n")
        .split(text)
        .into_iter()
        .filter(|line| !text::trim(line).is_empty())
        .take(60)
        .map(|line| re!(r#""[^"]*""#, "g").replace(line, ""))
        .collect();
    [('\t', 2), (',', 3), (';', 3)].into_iter().any(|(mark, least)| {
        if lines.len() < least {
            return false;
        }
        let mut counts: Vec<_> = lines.iter().map(|line| line.split(mark).count()).collect();
        counts.order();
        let usual = counts[counts.len() >> 1];
        usual >= least && counts.iter().filter(|&&n| n == usual).count() as f64 >= counts.len() as f64 * 0.8
    })
}
bridge! {
"LARGEST"=>|_g|say(LARGEST),"XLSX"=>|_g|say(XLSX),
"isSpreadsheet"=>|g|say(is_spreadsheet(&g.get::<String>(0)?)),
"letters"=>|g|say(letters(&g.bytes(0)?)),
"bytesOf"=>|g|say_bytes(bytes_of(&g.get::<String>(0)?)),
"typeOf"=>|g|say(type_of(&g.bytes(0)?,&g.get::<Option<String>>(1)?.unwrap_or_default())),
"textOf"=>|g|say(text_of(&g.bytes(0)?,g.get::<Option<String>>(1)?.as_deref())),
}
