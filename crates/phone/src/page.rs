/// The page on the phone and what belongs to it, by the name in its address. All of it is packed into the app's code.
pub fn file(name: &str) -> Option<(&'static str, &'static [u8])> {
    Some(match name {
        "" => ("text/html; charset=utf-8", include_bytes!("../page/page.html")),
        "page.css" => ("text/css; charset=utf-8", include_bytes!("../page/page.css")),
        "page.js" => ("text/javascript; charset=utf-8", include_bytes!("../page/page.js")),
        "icon.svg" => ("image/svg+xml; charset=utf-8", include_bytes!("../../../public/icon.svg")),
        "barlow-400.woff2" => ("font/woff2", include_bytes!("../page/fonts/barlow-400.woff2")),
        "barlow-500.woff2" => ("font/woff2", include_bytes!("../page/fonts/barlow-500.woff2")),
        "barlow-600.woff2" => ("font/woff2", include_bytes!("../page/fonts/barlow-600.woff2")),
        "condensed-600.woff2" => ("font/woff2", include_bytes!("../page/fonts/condensed-600.woff2")),
        _ => return None,
    })
}
