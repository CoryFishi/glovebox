use qrcodegen::{QrCode as Matrix, QrCodeEcc, QrSegment, Version};
use serde::Serialize;
use std::fmt::Write;
#[derive(Debug, Serialize)]
pub struct QrCode {
    /// Width and height in squares, with the light edge. The SVG gets the viewBox 0 0 size size.
    pub size: i32,
    /// The dark squares, as the d of one path.
    pub path: String,
}
/// The code a phone's camera reads an address from. Draw it dark on a light ground in dark mode too, with the edge that
/// comes along, because phones read nothing else reliably. shape-rendering="crispEdges" keeps the squares together.
pub fn qr_code(address: &str) -> Result<QrCode, String> {
    let segments = QrSegment::make_segments(address);
    let code = Matrix::encode_segments_advanced(&segments, QrCodeEcc::Medium, Version::MIN, Version::MAX, None, false).map_err(|_| "Data too long")?;
    let mut path = String::new();
    for y in 0..code.size() {
        for x in 0..code.size() {
            if code.get_module(x, y) {
                let _ = write!(path, "M{} {}h1v1h-1z", x + 4, y + 4);
            }
        }
    }
    Ok(QrCode { size: code.size() + 8, path })
}
bridge! {"qrCode"=>|g|say(qr_code(&g.get::<String>(0)?)?),}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_square_and_the_light_edge() {
        for (address, size, crc) in [
            ("http://192.168.1.23:45678/abcdefghijklmnopqrstuv/", 41, 1246427040),
            ("", 29, 3351802548),
            ("123456", 29, 576229685),
            ("HELLO WORLD", 29, 724384469),
            ("日本語", 29, 3026616473),
            (&"x".repeat(200), 65, 4051307742),
            (&"a".repeat(2000), 177, 464377961),
        ] {
            let code = qr_code(address).unwrap();
            assert_eq!(code.size, size);
            assert_eq!(crate::zip::checksum(code.path.as_bytes()), crc, "{address}");
        }
        assert_eq!(qr_code(&"a".repeat(4000)).unwrap_err(), "Data too long");
    }
}
