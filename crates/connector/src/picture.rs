//! What Claude gets to see of a paper.
use crate::gray::{gray_of_jpeg, gray_of_png, png_of, smaller, turned_by};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};

pub struct Picture {
    pub image: Value,
    /// Whether it was drawn again for this, in shades of gray.
    pub is_gray: bool,
}

/// Bytes. Claude Desktop once took no answer over a megabyte, and Base64 makes this a third larger.
const LARGEST: usize = 750_000;
/// The longest side that Claude takes in pixels, and what is left of that once a conversation has more than 20 pictures.
pub const LONGEST: usize = 8000;
pub const LONGEST_OF_MANY: usize = 2000;
/// More than a phone has would take too much memory.
pub const MOST_PIXELS: usize = 60_000_000;
/// Small print suffers more from fewer pixels than from fewer shades.
const TRIES: [(usize, usize); 4] = [(2000, 16), (2000, 8), (1568, 8), (1200, 8)];

/// The picture upright and not longer than most, or None if that can't be done here.
pub fn picture_of(file: &[u8], kind: &str, most: usize, turned: usize) -> Option<Picture> {
    let head = head_of(file, kind)?;
    let longest = head.width.max(head.height);
    let by = (turned % 360 + head.turned) % 360;
    // Nothing here can redraw a WebP, and one that is a bit long or lies on its side is better than none.
    let fine = if kind == "image/webp" { longest <= LONGEST } else { longest <= most && by == 0 };
    let picture = |bytes: &[u8], mime: &str, is_gray| Picture { image: json!({"type": "image", "data": STANDARD.encode(bytes), "mimeType": mime}), is_gray };
    if head.whole && fine && file.len() <= LARGEST {
        return Some(picture(file, kind, false));
    }
    if kind == "image/webp" || head.width.checked_mul(head.height)? > MOST_PIXELS || head.width == 0 || head.height == 0 {
        return None;
    }
    let whole = if kind == "image/jpeg" { gray_of_jpeg(file, head.width, head.height) } else { gray_of_png(file) }?;
    for (length, shades) in TRIES {
        let png = png_of(turned_by(smaller(&whole, length), by), shades)?;
        if png.len() <= LARGEST {
            return Some(picture(&png, "image/png", true));
        }
    }
    None
}

/// Anything narrower is a logo or a part of a page.
const PAGE: usize = 800;
fn find(file: &[u8], needle: &[u8]) -> Option<usize> {
    file.windows(needle.len()).position(|part| part == needle)
}
/// The pages of a scanned PDF, in order. Most scanners and phones put one JPEG on each page.
pub fn scans_in(mut file: &[u8]) -> Vec<&[u8]> {
    let mut scans = vec![];
    while let Some(at) = find(file, b"stream") {
        file = &file[at + 6..];
        let Some(start) = file.get(if file.first() == Some(&13) { 2.. } else { 1.. }) else {
            break;
        };
        if !start.starts_with(&[255, 216]) {
            continue;
        }
        let scan = &start[..find(start, b"endstream").unwrap_or(start.len())];
        if head_of_jpeg(scan).is_some_and(|h| h.width.min(h.height) >= PAGE) {
            scans.push(scan);
        }
    }
    scans
}
/// What a picture says about itself before it begins.
struct Head {
    width: usize,
    height: usize,
    turned: usize,
    /// A conversation with half a picture in it can come to a stop.
    /// Whether the file goes on to its end. A conversation with half a picture in it can come to a stop.
    whole: bool,
}
fn bytes<const N: usize>(file: &[u8], at: usize) -> Option<[u8; N]> {
    file.get(at..)?.get(..N)?.try_into().ok()
}
/// `None` if it is damaged, or of a kind that Claude can't see. One of those in a conversation can stop all of it.
fn head_of(file: &[u8], kind: &str) -> Option<Head> {
    match kind {
        "image/png" => Some(Head {
            width: u32::from_be_bytes(bytes(file, 16)?) as usize,
            height: u32::from_be_bytes(bytes(file, 20)?) as usize,
            turned: 0,
            whole: find(file, b"IEND").is_some(),
        }),
        "image/jpeg" => head_of_jpeg(file),
        "image/webp" => head_of_webp(file),
        _ => None,
    }
}
/// There are three kinds, and each has its size in another place.
fn head_of_webp(file: &[u8]) -> Option<Head> {
    let whole = file.len() >= u32::from_le_bytes(bytes(file, 4)?) as usize + 8;
    let three = |at| {
        let [a, b, c] = bytes(file, at)?;
        Some(u32::from_le_bytes([a, b, c, 0]) as usize + 1)
    };
    let (width, height) = match file.get(8..16)? {
        b"WEBPVP8 " => ((u16::from_le_bytes(bytes(file, 26)?) & 0x3fff) as usize, (u16::from_le_bytes(bytes(file, 28)?) & 0x3fff) as usize),
        b"WEBPVP8X" => (three(24)?, three(27)?),
        b"WEBPVP8L" => {
            let both = u32::from_le_bytes(bytes(file, 21)?) as usize;
            ((both & 0x3fff) + 1, ((both >> 14) & 0x3fff) + 1)
        }
        _ => return None,
    };
    Some(Head { width, height, turned: 0, whole })
}
fn head_of_jpeg(file: &[u8]) -> Option<Head> {
    let mut turned = 0;
    let mut file = file.get(2..)?;
    while file.len() > 9 && file[0] == 255 {
        let marker = file[1];
        let end = 2 + u16::from_be_bytes(bytes(file, 2)?) as usize;
        if marker == 0xe1 && turned == 0 {
            turned = turned_in(file.get(4..end.min(file.len()))?).unwrap_or_default();
        }
        // All that begin a picture. The three others in between are tables.
        if (0xc0..=0xcf).contains(&marker) && ![0xc4, 0xc8, 0xcc].contains(&marker) {
            // Nobody says whether Claude can see the four colors of a printing press.
            return (file[9] <= 3).then_some(Head {
                height: u16::from_be_bytes(bytes(file, 5)?) as usize,
                width: u16::from_be_bytes(bytes(file, 7)?) as usize,
                turned,
                whole: find(file, &[255, 217]).is_some(),
            });
        }
        file = file.get(end..)?;
    }
    None
}
/// How far a photo has to be turned, because of how the phone was held.
fn turned_in(exif: &[u8]) -> Option<usize> {
    let table = exif.get(6..)?;
    if !exif.starts_with(b"Exif") || table.len() < 14 {
        return None;
    }
    let little = table.starts_with(b"II");
    let two = |at| bytes(table, at).map(if little { u16::from_le_bytes } else { u16::from_be_bytes });
    let first = if little { u32::from_le_bytes(bytes(table, 4)?) } else { u32::from_be_bytes(bytes(table, 4)?) } as usize;
    for index in 0..two(first)? as usize {
        let at = first + 2 + index * 12;
        if two(at)? == 0x112 {
            return Some(match two(at + 8)? {
                3 => 180,
                6 => 90,
                8 => 270,
                _ => 0,
            });
        }
    }
    None
}
