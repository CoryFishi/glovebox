use crate::{
    bridge::{Answer, Given, say_bytes},
    js::json,
    records::{GloveboxRecord, Paper, file_path, is_real, is_record_file, only, paper_path, parse_record},
    zip::{CantUnzip, as_pairs, cant, file_pairs, unzip, zip},
};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
/// Everything in one file, for moving it to another device.
#[derive(Debug, Clone, PartialEq)]
pub struct Copy {
    pub records: Vec<GloveboxRecord>,
    /// The files of the papers, by the id of their record.
    pub files: IndexMap<String, Vec<u8>>,
}
#[derive(Debug, PartialEq)]
pub enum Packed {
    Json(String),
    Zip(Vec<u8>),
}
/// Without papers it is a text that every Glovebox can read. With them it is a ZIP file, laid out like the folder with the cars.
pub fn pack_copy(copy: &Copy) -> Result<Packed, String> {
    pack(&copy.records, &copy.files, &copy.records)
}
fn path((dir, name): (String, String)) -> String {
    format!("{dir}/{name}")
}
fn pack<T: Serialize>(records: &[GloveboxRecord], files: &IndexMap<String, Vec<u8>>, originals: &[T]) -> Result<Packed, String> {
    let papers: Vec<_> =
        only::<Paper>(records).into_iter().filter_map(|p| files.get(&p.id).map(|file| (path(paper_path(&p.id, &p.type_)), file.as_slice()))).collect();
    if papers.is_empty() {
        #[derive(Serialize)]
        struct Text<'a, T> {
            glovebox: u8,
            records: &'a [T],
        }
        return Ok(Packed::Json(json::indented(&Text { glovebox: 1, records: originals }) + "\n"));
    }
    let texts: Vec<_> = records.iter().zip(originals).map(|(r, v)| (path(file_path(r.id())), json::pretty(v) + "\n")).collect();
    let entries = texts.iter().map(|(path, text)| (path.as_str(), text.as_bytes())).chain(papers.iter().map(|(path, file)| (path.as_str(), *file)));
    Ok(Packed::Zip(zip(entries)?))
}
/// Far more than anybody's receipts, and still something a browser can hold.
const MOST: f64 = 2_000_000_000.;
/// None if the file isn't a copy. Broken and pretend records are left out. Throws if it is a ZIP file that can't be unpacked.
pub fn open_copy(content: &[u8]) -> Result<Option<Copy>, CantUnzip> {
    if !is_zip(content) {
        return Ok(from_text(&decoded(content)));
    }
    // Somebody may also have packed the folder itself. Then everything in it is one step further down.
    let mut there: IndexMap<_, _> = unzip(content, Some(MOST))?
        .into_iter()
        .map(|(p, file)| {
            let start = p.rmatch_indices('/').nth(1).map_or(0, |(at, _)| at + 1);
            (p[start..].to_string(), file)
        })
        .collect();
    let records: Vec<_> = there
        .iter()
        .filter_map(|(p, file)| {
            let (folder, name) = p.split_once('/')?;
            if !is_record_file(name) {
                return None;
            }
            let r = parse_record(serde_json::from_str(&decoded(file)).ok()?)?;
            (is_real(&r) && file_path(r.id()).0 == folder).then_some(r)
        })
        .collect();
    if records.is_empty() {
        return Ok(None);
    }
    let files =
        only::<Paper>(&records).into_iter().filter_map(|p| there.swap_remove(&path(paper_path(&p.id, &p.type_))).map(|file| (p.id.clone(), file))).collect();
    Ok(Some(Copy { records, files }))
}
/// By how it begins, whatever its name says.
pub fn is_zip(content: &[u8]) -> bool {
    content.starts_with(b"PK\x03\x04")
}
fn decoded(content: &[u8]) -> String {
    String::from_utf8_lossy(content.strip_prefix(b"\xef\xbb\xbf").unwrap_or(content)).into_owned()
}
fn from_text(text: &str) -> Option<Copy> {
    let mut copy: Value = serde_json::from_str(text).ok()?;
    copy.get("glovebox")?;
    let records = std::mem::take(copy.get_mut("records")?.as_array_mut()?).into_iter().filter_map(parse_record).filter(is_real).collect();
    Some(Copy { records, files: IndexMap::new() })
}
#[derive(Deserialize)]
struct GivenCopy {
    records: Vec<Value>,
    files: Value,
}
fn packed(copy: GivenCopy) -> Answer {
    let files = file_pairs(&mut Given::new(vec![copy.files]))?.into_iter().collect();
    let records = copy.records.iter().map(|v| GloveboxRecord::deserialize(v).map_err(|e| e.to_string())).collect::<Result<Vec<_>, _>>()?;
    // A copy keeps the fields in the order they were written in.
    Ok(match pack(&records, &files, &copy.records)? {
        Packed::Json(text) => json!({"ending":"json","content":text}),
        Packed::Zip(bytes) => json!({"ending":"zip","content":say_bytes(bytes)?}),
    })
}
bridge! {
"packCopy"=>|g|packed(g.get(0)?),
"openCopy"=>|g|match open_copy(&g.bytes(0)?){Err(error)=>cant(error),Ok(None)=>Ok(Value::Null),Ok(Some(c))=>Ok(json!({"records":c.records,"files":say_map(as_pairs(c.files)?)?}))},
"isZip"=>|g|say(is_zip(&g.bytes(0)?)),
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::records::{new_car, new_entry};
    #[test]
    fn copies_with_and_without_papers() {
        let car = new_car("2008 Pontiac Torrent", None);
        let paper = new_entry(&car.id, Paper { type_: "image/webp".into(), hash: "ab12".into(), ..Paper::default() }, None);
        let mut copy = Copy { records: vec![GloveboxRecord::Car(car.into())], files: IndexMap::new() };
        let Packed::Json(text) = pack_copy(&copy).unwrap() else { panic!() };
        assert_eq!(open_copy(text.as_bytes()).unwrap(), Some(copy.clone()));
        copy.files.insert(paper.id.clone(), b"a picture".to_vec());
        copy.records.push(GloveboxRecord::Paper(paper.into()));
        let Packed::Zip(bytes) = pack_copy(&copy).unwrap() else { panic!() };
        assert_eq!(open_copy(&bytes).unwrap(), Some(copy));
        assert!(open_copy(&bytes[..300]).is_err());
        assert_eq!(open_copy(b"Date,Odometer,Service").unwrap(), None);
    }
}
