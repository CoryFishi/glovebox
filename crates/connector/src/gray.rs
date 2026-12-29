//! Pictures in shades of gray, which is enough to read a paper and takes far less room than a photo.
use flate2::{Compression, read::ZlibDecoder, write::ZlibEncoder};
use glovebox_core::js::num::round;
use std::io::{Read, Write};

pub struct Gray {
    pub width: usize,
    pub height: usize,
    /// How bright each pixel is.
    pub pixels: Vec<u8>,
}

/// None for the few that come in several passes, which only makes sense on the web.
pub fn gray_of_png(mut file: &[u8]) -> Option<Gray> {
    file = file.get(8..)?;
    let (mut head, mut palette, mut data) = (None, None, Vec::new());
    while file.len() >= 12 {
        let size = u32::from_be_bytes(file[..4].try_into().ok()?) as usize;
        let body = &file[8..(8 + size).min(file.len())];
        match &file[4..8] {
            b"IHDR" if head.is_none() => head = Some(body),
            b"PLTE" if palette.is_none() => palette = Some(body),
            b"IDAT" => data.extend_from_slice(body),
            _ => {}
        }
        file = file.get(12 + size..).unwrap_or_default();
    }
    let head = head?;
    let width = u32::from_be_bytes(head.get(..4)?.try_into().ok()?) as usize;
    let height = u32::from_be_bytes(head.get(4..8)?.try_into().ok()?) as usize;
    let (depth, color) = (*head.get(8)? as usize, *head.get(9)?);
    let channels = match color {
        0 | 3 => 1,
        2 => 3,
        4 => 2,
        6 => 4,
        _ => return None,
    };
    if *head.get(12)? != 0 || !matches!(depth, 1 | 2 | 4 | 8 | 16) || width == 0 || height == 0 || width.checked_mul(height)? > crate::picture::MOST_PIXELS {
        return None;
    }
    let row = (width * channels * depth).div_ceil(8);
    let size = (row + 1) * height;
    let mut lines = Vec::new();
    ZlibDecoder::new(&data[..]).take(size as u64 + 1).read_to_end(&mut lines).ok()?;
    if lines.len() != size {
        return None;
    }
    unfilter(&mut lines, row, (channels * depth / 8).max(1));
    // One byte for each value, whatever the depth. A scanner makes black and white pages with a single bit for each pixel.
    let most = ((1u16 << depth.min(8)) - 1) as u8;
    let scale = if color == 3 { 1 } else { 255 / most };
    let mut pixels = Vec::with_capacity(width * height);
    for line in lines.chunks_exact(row + 1) {
        for x in 0..width {
            let value = |c| {
                let bit: usize = (x * channels + c) * depth;
                ((line[1 + bit / 8] >> 8usize.saturating_sub(depth + bit % 8)) & most) * scale
            };
            let gray = match color {
                0 => value(0),
                4 => on_white(value(0) as f64, value(1)),
                3 => {
                    let at = value(0) as usize * 3;
                    palette.and_then(|p| p.get(at..at + 3)).map_or(0, |p| brightness(p[0], p[1], p[2]) as u8)
                }
                _ => {
                    let gray = brightness(value(0), value(1), value(2));
                    if color == 6 { on_white(gray, value(3)) } else { gray as u8 }
                }
            };
            pixels.push(gray);
        }
    }
    Some(Gray { width, height, pixels })
}
fn brightness(r: u8, g: u8, b: u8) -> f64 {
    0.299 * r as f64 + 0.587 * g as f64 + 0.114 * b as f64
}
fn on_white(gray: f64, alpha: u8) -> u8 {
    (255. - (255. - gray) * alpha as f64 / 255.) as u8
}

/// Every line of a PNG only says what is different from its neighbors. channels is how many bytes it is to the pixel before.
fn unfilter(lines: &mut [u8], row: usize, channels: usize) {
    for first in (0..lines.len()).step_by(row + 1) {
        let filter = lines[first];
        if filter == 0 {
            continue;
        }
        for at in first + 1..=first + row {
            let left = if at > first + channels { lines[at - channels] } else { 0 };
            let up = if first > 0 { lines[at - row - 1] } else { 0 };
            let corner = if first > 0 && at > first + channels { lines[at - row - 1 - channels] } else { 0 };
            let guess = match filter {
                1 => left,
                2 => up,
                3 => ((left as u16 + up as u16) >> 1) as u8,
                4 => nearest(left, up, corner),
                _ => 0,
            };
            lines[at] = lines[at].wrapping_add(guess);
        }
    }
}
fn nearest(left: u8, up: u8, corner: u8) -> u8 {
    let a = up.abs_diff(corner) as i16;
    let b = left.abs_diff(corner) as i16;
    let c = (left as i16 + up as i16 - 2 * corner as i16).abs();
    if a <= b && a <= c {
        left
    } else if b <= c {
        up
    } else {
        corner
    }
}

/// At most this long. Each pixel is the average of those it stands for, so thin strokes stay.
pub fn smaller(g: &Gray, longest: usize) -> Gray {
    let scale = (longest as f64 / g.width.max(g.height) as f64).min(1.);
    let length = |side: usize| (round(side as f64 * scale) as usize).max(1);
    let (width, height) = (length(g.width), length(g.height));
    let mut pixels = Vec::with_capacity(width * height);
    for y in 0..height {
        let top = y * g.height / height;
        let bottom = ((y + 1) * g.height / height).max(top + 1);
        for x in 0..width {
            let left = x * g.width / width;
            let right = ((x + 1) * g.width / width).max(left + 1);
            let mut sum = 0usize;
            for row in top..bottom {
                for column in left..right {
                    sum += g.pixels[row * g.width + column] as usize;
                }
            }
            pixels.push((sum / ((bottom - top) * (right - left))) as u8);
        }
    }
    Gray { width, height, pixels }
}

/// Turned clockwise by 0, 90, 180 or 270 degrees.
pub fn turned_by(g: Gray, degrees: usize) -> Gray {
    if degrees == 0 {
        return g;
    }
    let (width, height) = if degrees == 180 { (g.width, g.height) } else { (g.height, g.width) };
    let mut pixels = Vec::with_capacity(width * height);
    for y in 0..height {
        for x in 0..width {
            let (col, row) = match degrees {
                90 => (y, g.height - 1 - x),
                180 => (g.width - 1 - x, g.height - 1 - y),
                _ => (g.width - 1 - y, x),
            };
            pixels.push(g.pixels[row * g.width + col]);
        }
    }
    Gray { width, height, pixels }
}

/// A PNG with this many shades, at most 16. The darkest becomes black and the brightest white, so that a dark photo can be read as well.
pub fn png_of(Gray { width, height, pixels }: Gray, shades: usize) -> Option<Vec<u8>> {
    let (black, white) = range_of(&pixels);
    let row = width.div_ceil(2) + 1;
    let mut lines = vec![0; row * height];
    let steps = (shades - 1) as f64;
    for y in 0..height {
        for x in 0..width {
            let bright = ((pixels[y * width + x] as f64 - black) / (white - black)).clamp(0., 1.);
            let shade = round(round(bright * steps) * 15. / steps) as u8;
            lines[y * row + 1 + x / 2] |= if x % 2 == 1 { shade } else { shade << 4 };
        }
    }
    let mut head = [0; 13];
    head[..4].copy_from_slice(&(width as u32).to_be_bytes());
    head[4..8].copy_from_slice(&(height as u32).to_be_bytes());
    // Four bits for each pixel.
    head[8] = 4;
    let mut packed = ZlibEncoder::new(Vec::new(), Compression::best());
    packed.write_all(&lines).ok()?;
    let mut png = b"\x89PNG\r\n\x1a\n".to_vec();
    chunk(&mut png, b"IHDR", &head);
    chunk(&mut png, b"IDAT", &packed.finish().ok()?);
    chunk(&mut png, b"IEND", &[]);
    Some(png)
}

/// Between which shades all but a hundredth of the pixels are.
fn range_of(pixels: &[u8]) -> (f64, f64) {
    let mut counts = [0usize; 256];
    for &pixel in pixels {
        counts[pixel as usize] += 1;
    }
    let reach = |reverse: bool| {
        let mut sum = 0;
        for i in 0..256 {
            let shade = if reverse { 255 - i } else { i };
            sum += counts[shade];
            if sum > pixels.len() / 100 {
                return shade as f64;
            }
        }
        0.
    };
    let (black, white) = (reach(false), reach(true));
    if white - black > 20. { (black, white) } else { (0., 255.) }
}
fn chunk(png: &mut Vec<u8>, name: &[u8; 4], body: &[u8]) {
    png.extend((body.len() as u32).to_be_bytes());
    let at = png.len();
    png.extend(name);
    png.extend(body);
    let mut crc = flate2::Crc::new();
    crc.update(&png[at..]);
    png.extend(crc.sum().to_be_bytes());
}

#[test]
fn turn_and_pack_an_odd_number_of_pixels() {
    let gray = Gray { width: 3, height: 2, pixels: vec![0, 17, 34, 51, 68, 255] };
    let turned = turned_by(gray, 90);
    assert_eq!(turned.pixels, [51, 0, 68, 17, 255, 34]);
    let back = turned_by(turned, 270);
    let png = png_of(back, 16).expect("a PNG");
    assert_eq!(gray_of_png(&png).expect("readable").pixels, [0, 17, 34, 51, 68, 255]);
}

/// Without a color transform, the first of the three numbers of a pixel is its brightness.
pub fn gray_of_jpeg(bytes: &[u8], width: usize, height: usize) -> Option<Gray> {
    use zune_core::{bytestream::ZCursor, colorspace::ColorSpace, options::DecoderOptions};
    let options = DecoderOptions::default().set_max_width(width).set_max_height(height).set_strict_mode(false).jpeg_set_out_colorspace(ColorSpace::Luma);
    let pixels = zune_jpeg::JpegDecoder::new_with_options(ZCursor::new(bytes), options).decode().ok()?;
    (pixels.len() == width * height).then_some(Gray { width, height, pixels })
}

#[test]
fn damaged_headers_cannot_choose_the_allocation() {
    let image = Gray { width: 2, height: 1, pixels: vec![0, 255] };
    let mut bytes = png_of(image, 16).expect("a PNG");
    for n in 0..33 {
        assert!(gray_of_png(&bytes[..n]).is_none());
    }
    bytes[28] = 1;
    assert!(gray_of_png(&bytes).is_none());
    bytes[28] = 0;
    bytes[16..24].fill(255);
    assert!(gray_of_png(&bytes).is_none());
}
