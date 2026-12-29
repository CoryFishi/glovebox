//! ZIP files of up to 4 GB and 65,534 files. Beyond that they are built differently, which is called ZIP64.
use crate::{
    bridge::{Answer, Given, say_bytes},
    js::{Date, Num},
};
use indexmap::IndexMap;
use serde_json::{Value, json};
use std::fmt;
const LOCAL: u32 = 0x04034b50;
const CENTRAL: u32 = 0x02014b50;
const END: u32 = 0x06054b50;
const LOCAL_LENGTH: usize = 30;
const CENTRAL_LENGTH: usize = 46;
const END_LENGTH: usize = 22;
/// What a field says if its value only fits into ZIP64.
const SHORT: u16 = u16::MAX;
const LONG: u32 = u32::MAX;
const LOCKED: u16 = 1;
const NAMES_IN_UTF_8: u16 = 0x800;
/// Packed means that it may be fine, but is too large or built in a way that isn’t read here.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Why {
    Damaged,
    Locked,
    Packed,
}
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CantUnzip {
    pub why: Why,
    pub about: String,
}
impl fmt::Display for CantUnzip {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.about)
    }
}
impl std::error::Error for CantUnzip {}
impl From<CantUnzip> for String {
    fn from(e: CantUnzip) -> Self {
        e.about
    }
}
fn damaged(about: impl Into<String>) -> CantUnzip {
    CantUnzip { why: Why::Damaged, about: about.into() }
}
fn packed(about: impl Into<String>) -> CantUnzip {
    CantUnzip { why: Why::Packed, about: about.into() }
}
fn outside() -> CantUnzip {
    damaged("Offset is outside the bounds of the DataView")
}
fn field<const N: usize>(bytes: &[u8], at: usize) -> Result<[u8; N], CantUnzip> {
    bytes.get(at..).and_then(|tail| tail.first_chunk()).copied().ok_or_else(outside)
}
/// What is in a ZIP file, by path. Throws if it is damaged, locked or unpacks to more than most bytes. Folders and
/// paths that lead out of the archive are left out.
pub fn unzip(bytes: &[u8], most: Option<f64>) -> Result<IndexMap<String, Vec<u8>>, CantUnzip> {
    let mut files = IndexMap::new();
    let most = most.unwrap_or(500_000_000.);
    let mut left = most;
    parts_of(bytes, |Part { path, is_packed, inside, size, sum }| {
        left -= size as f64;
        if left < 0. {
            return Err(packed(format!("This ZIP file unpacks to more than {} bytes", Num(most))));
        }
        let content = if is_packed { inflated(inside, size)? } else { inside.to_vec() };
        if content.len() != size || checksum(&content) != sum {
            return Err(damaged(format!("Damaged ZIP file: {path}")));
        }
        files.insert(path, content);
        Ok(())
    })?;
    Ok(files)
}
/// What a ZIP file says it has in it. Throws like unzip.
pub fn paths_in(bytes: &[u8]) -> Result<Vec<String>, CantUnzip> {
    let mut paths = vec![];
    parts_of(bytes, |p| {
        paths.push(p.path);
        Ok(())
    })?;
    Ok(paths)
}
struct Part<'a> {
    path: String,
    is_packed: bool,
    /// As it is in the archive.
    inside: &'a [u8],
    /// What it says it unpacks to.
    size: usize,
    sum: u32,
}
fn parts_of(bytes: &[u8], mut take: impl FnMut(Part<'_>) -> Result<(), CantUnzip>) -> Result<(), CantUnzip> {
    let short = |at| field(bytes, at).map(u16::from_le_bytes);
    let long = |at| field(bytes, at).map(u32::from_le_bytes);
    let end = end_of(bytes)?;
    let count = short(end + 10)?;
    let start = long(end + 16)?;
    if count == SHORT || start == LONG {
        return Err(packed("This is a ZIP64 file"));
    }
    // Whatever stands in front of a ZIP file moves everything in it. Some programs correct the positions, some don't.
    let shift = if count == 0 || long(start as usize)? == CENTRAL { 0 } else { end as i64 - i64::from(long(end + 12)?) - i64::from(start) };
    let shifted = |pos| usize::try_from(i64::from(pos) + shift).map_err(|_| outside());
    let mut at = shifted(start)?;
    for _ in 0..count {
        if long(at)? != CENTRAL {
            return Err(damaged("Damaged ZIP file"));
        }
        let header = bytes.get(at..).and_then(|b| b.get(..CENTRAL_LENGTH)).ok_or_else(outside)?;
        let flags = short(at + 8)?;
        let method = short(at + 10)?;
        let sum = long(at + 16)?;
        let length = long(at + 20)?;
        let size = long(at + 24)?;
        let local = long(at + 42)?;
        let names = at + header.len();
        let end_name = names.saturating_add(short(at + 28)? as usize);
        let path = path_of(&bytes[names..end_name.min(bytes.len())]);
        at = end_name.saturating_add(short(at + 30)? as usize + short(at + 32)? as usize);
        let Some(path) = path else { continue };
        if flags & LOCKED != 0 {
            return Err(CantUnzip { why: Why::Locked, about: "This ZIP file is locked".into() });
        }
        if method != 0 && method != 8 {
            return Err(packed(format!("This ZIP file is packed in an unusual way: {method}")));
        }
        if length == LONG || size == LONG {
            return Err(packed("This is a ZIP64 file"));
        }
        let local = shifted(local)?;
        if long(local)? != LOCAL {
            return Err(damaged(format!("Damaged ZIP file: {path}")));
        }
        let header = bytes.get(local..).and_then(|b| b.get(..LOCAL_LENGTH)).ok_or_else(outside)?;
        let from = (local + header.len()).saturating_add(short(local + 26)? as usize + short(local + 28)? as usize).min(bytes.len());
        take(Part { path, is_packed: method == 8, inside: &bytes[from..from.saturating_add(length as usize).min(bytes.len())], size: size as usize, sum })?;
    }
    Ok(())
}
/// Its last part tells where everything is. Only a comment can come after it.
fn end_of(bytes: &[u8]) -> Result<usize, CantUnzip> {
    if let Some(last) = bytes.len().checked_sub(END_LENGTH) {
        for at in (last.saturating_sub(0xffff)..=last).rev() {
            if bytes[at..at + 4] == END.to_le_bytes() && u16::from_le_bytes(field(bytes, at + 20)?) as usize <= last - at {
                return Ok(at);
            }
        }
    }
    Err(damaged("Not a ZIP file, or a damaged one"))
}
fn path_of(name: &[u8]) -> Option<String> {
    let text = String::from_utf8_lossy(name.strip_prefix(b"\xef\xbb\xbf").unwrap_or(name)).replace('\\', "/");
    let steps: Vec<_> = text.split('/').filter(|s| !s.is_empty() && *s != ".").collect();
    if text.ends_with('/') || steps.is_empty() || steps.contains(&"..") || re!(r"^[a-z]:", "i").test(&text) { None } else { Some(steps.join("/")) }
}
fn inflated(input: &[u8], size: usize) -> Result<Vec<u8>, CantUnzip> {
    use flate2::{Decompress, FlushDecompress, Status};
    let mut reader = Decompress::new(false);
    let mut content = Vec::new();
    let mut chunk = [0u8; 8192];
    loop {
        let at = reader.total_in() as usize;
        let state = reader.decompress(&input[at..], &mut chunk, FlushDecompress::None).map_err(|_| damaged("Invalid compressed data"))?;
        let filled = reader.total_out() as usize;
        if filled > size {
            return Err(damaged("Damaged ZIP file: there is more in it than it says"));
        }
        let n = filled - content.len();
        content.extend_from_slice(&chunk[..n]);
        if state == Status::StreamEnd {
            if reader.total_in() as usize != input.len() {
                return Err(damaged("Trailing junk found after the end of the compressed stream"));
            }
            return Ok(content);
        }
        if n == 0 && at == reader.total_in() as usize {
            return Err(damaged("unexpected end of file"));
        }
    }
}
/// A ZIP file with these files in it. They aren't made smaller, because photos and PDFs already are.
pub fn zip<P: AsRef<str>, B: AsRef<[u8]>>(files: impl IntoIterator<Item = (P, B)>) -> Result<Vec<u8>, String> {
    let (time, day) = clock_of(Date::now());
    let parts: Vec<_> = files.into_iter().collect();
    let local_length: u64 = parts.iter().map(|(p, b)| LOCAL_LENGTH as u64 + p.as_ref().len() as u64 + b.as_ref().len() as u64).sum();
    let central_length: u64 = parts.iter().map(|(p, _)| CENTRAL_LENGTH as u64 + p.as_ref().len() as u64).sum();
    let length = local_length + central_length + END_LENGTH as u64;
    if parts.len() >= SHORT as usize || length >= u64::from(LONG) {
        return Err("That’s too much for one ZIP file".into());
    }
    let mut file = vec![0; length as usize];
    let mut local = 0;
    let mut central = local_length as usize;
    for (p, b) in &parts {
        let name = p.as_ref().as_bytes();
        let bytes = b.as_ref();
        let sum = checksum(bytes);
        put(&mut file, local, LOCAL.to_le_bytes());
        put(&mut file, central, CENTRAL.to_le_bytes());
        put(&mut file, central + 4, 20u16.to_le_bytes());
        // Both say the same about a file, only two bytes apart.
        for at in [local + 4, central + 6] {
            for (offset, value) in [(0, 20), (2, NAMES_IN_UTF_8), (6, time), (8, day), (22, name.len() as u16)] {
                put(&mut file, at + offset, value.to_le_bytes())
            }
            for (offset, value) in [(10, sum), (14, bytes.len() as u32), (18, bytes.len() as u32)] {
                put(&mut file, at + offset, value.to_le_bytes())
            }
        }
        put(&mut file, central + 42, (local as u32).to_le_bytes());
        local += LOCAL_LENGTH;
        central += CENTRAL_LENGTH;
        file[local..local + name.len()].copy_from_slice(name);
        local += name.len();
        file[local..local + bytes.len()].copy_from_slice(bytes);
        local += bytes.len();
        file[central..central + name.len()].copy_from_slice(name);
        central += name.len();
    }
    put(&mut file, central, END.to_le_bytes());
    for offset in [8, 10] {
        put(&mut file, central + offset, (parts.len() as u16).to_le_bytes())
    }
    put(&mut file, central + 12, (central_length as u32).to_le_bytes());
    put(&mut file, central + 16, (local_length as u32).to_le_bytes());
    Ok(file)
}
fn put<const N: usize>(file: &mut [u8], at: usize, data: [u8; N]) {
    file[at..at + N].copy_from_slice(&data)
}
/// A moment as ZIP files have it: where the owner is, in steps of two seconds.
fn clock_of(at: Date) -> (u16, u16) {
    let (year, month, date) = at.local_day();
    let (hours, minutes) = at.local_time();
    let seconds = at.0.div_euclid(1000).rem_euclid(60) as u32;
    (((hours << 11) | (minutes << 5) | (seconds >> 1)) as u16, ((((year - 1980) as u32) << 9) | (month << 5) | date) as u16)
}
const SUMS: [u32; 256] = {
    let mut sums = [0; 256];
    let mut byte = 0;
    while byte < 256 {
        let mut sum = byte as u32;
        let mut bit = 0;
        while bit < 8 {
            sum = if sum & 1 != 0 { 0xedb88320 ^ (sum >> 1) } else { sum >> 1 };
            bit += 1;
        }
        sums[byte] = sum;
        byte += 1;
    }
    sums
};
/// CRC-32
pub(crate) fn checksum(bytes: &[u8]) -> u32 {
    !bytes.iter().fold(!0u32, |sum, &b| SUMS[((sum ^ u32::from(b)) & 0xff) as usize] ^ (sum >> 8))
}
pub(crate) fn file_pairs(g: &mut Given) -> Result<Vec<(String, Vec<u8>)>, String> {
    g.all::<(String, Value)>(0)?.into_iter().map(|(name, v)| Ok((name, Given::new(vec![v]).bytes(0)?))).collect()
}
pub(crate) fn as_pairs(files: IndexMap<String, Vec<u8>>) -> Result<Vec<(String, Value)>, String> {
    files.into_iter().map(|(path, file)| Ok((path, say_bytes(file)?))).collect()
}
/// The page makes its own `CantUnzip` of it, because whoever opened the file wants to know why.
pub(crate) fn cant(error: CantUnzip) -> Answer {
    if cfg!(target_arch = "wasm32") { Ok(json!({ "$cant": error.why, "about": error.about })) } else { Err(error.about) }
}
bridge! {
"unzip"=>|g|match unzip(&g.bytes(0)?,g.get(1)?) { Ok(files) => say_map(as_pairs(files)?), Err(error) => cant(error) },
"pathsIn"=>|g|say(paths_in(&g.bytes(0)?)?),
"zip"=>|g|say_bytes(zip(file_pairs(g)?)?),
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn round_trip() {
        let bytes = zip([("a/../b", "skip"), ("papers\\日本", "receipt"), ("empty", "")]).unwrap();
        let files = unzip(&bytes, Some(7.)).unwrap();
        assert_eq!(files.len(), 2);
        assert_eq!(files["papers/日本"], b"receipt");
        assert_eq!(unzip(&bytes, Some(6.)).unwrap_err().why, Why::Packed);
        for at in 0..bytes.len() {
            assert!(unzip(&bytes[..at], None).is_err());
        }
    }
    #[test]
    fn deflate() {
        let raw = [0xab, 0, 0];
        assert_eq!(inflated(&raw, 1).unwrap(), b"x");
        assert!(inflated(&raw, 0).is_err());
        assert!(inflated(&raw[..1], 1).is_err());
    }
    #[test]
    fn packed_archive_with_a_prefix_and_comment() {
        use std::io::Write;
        let text = "Oil changed. ".repeat(3000);
        let mut writer = flate2::write::DeflateEncoder::new(Vec::new(), flate2::Compression::default());
        writer.write_all(text.as_bytes()).unwrap();
        let inside = writer.finish().unwrap();
        let mut file = zip([("a.txt", inside.as_slice()), ("b.txt", b"stored".as_slice())]).unwrap();
        let central = file.len() - END_LENGTH - 2 * (CENTRAL_LENGTH + 5);
        for start in [4, central + 6] {
            put(&mut file, start + 4, 8u16.to_le_bytes());
            put(&mut file, start + 10, checksum(text.as_bytes()).to_le_bytes());
            put(&mut file, start + 18, (text.len() as u32).to_le_bytes());
        }
        let comment = b"Made with PK\x05\x06 something";
        let end = file.len();
        put(&mut file, end - 2, (comment.len() as u16).to_le_bytes());
        file.extend(comment);
        let prefixed = [b"#!/bin/sh and more".as_slice(), &file].concat();
        let opened = unzip(&prefixed, None).unwrap();
        assert_eq!(opened["a.txt"], text.as_bytes());
        assert_eq!(opened["b.txt"], b"stored");
        put(&mut file, central + 24, 10u32.to_le_bytes());
        assert_eq!(unzip(&file, None).unwrap_err().about, "Damaged ZIP file: there is more in it than it says");
        put(&mut file, central + 24, LONG.to_le_bytes());
        assert_eq!(unzip(&file, None).unwrap_err().about, "This is a ZIP64 file");
        put(&mut file, central + 10, 12u16.to_le_bytes());
        assert_eq!(unzip(&file, None).unwrap_err().about, "This ZIP file is packed in an unusual way: 12");
        put(&mut file, central + 8, LOCKED.to_le_bytes());
        assert_eq!(unzip(&file, None).unwrap_err().why, Why::Locked);
    }
}
