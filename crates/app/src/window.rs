use crate::{answers::App, frame, system};
use serde_json::{Value, json};
use std::{
    fs,
    io::ErrorKind,
    os::windows::fs::OpenOptionsExt,
    path::{Path, PathBuf},
    thread,
    time::{Duration, Instant},
};
use tauri::{
    AppHandle, Manager, Theme, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Window, WindowEvent,
    webview::{NewWindowResponse, PageLoadEvent, PermissionResponse},
    window::Color,
};

/// The window with the page. There is only this one, and a small one to read a text in.
pub const MAIN: &str = "main";
const READER: &str = "reader";

/// `--bay` of base.css, for the moment before the page is there.
const fn bay(theme: Theme) -> Color {
    match theme {
        Theme::Dark => Color(0x16, 0x18, 0x1b, 255),
        _ => Color(0xdf, 0xe0, 0xde, 255),
    }
}

/// The page draws the bar with its three buttons.
pub fn open(app: &AppHandle, data: &Path) -> tauri::Result<()> {
    app.manage(Data(data.to_owned()));
    let place = data.join("window.json");
    let web = data.join("WebView");
    wait_for_the_last_browser(&web);
    let (here, elsewhere) = (app.clone(), app.clone());
    let window = WebviewWindowBuilder::new(app, MAIN, WebviewUrl::default())
        .title("Glovebox")
        .inner_size(1280.0, 820.0)
        .min_inner_size(880.0, 600.0)
        .center()
        .decorations(false)
        .visible(false)
        .data_directory(web)
        // The page takes papers that are dropped on it.
        .disable_drag_drop_handler()
        .zoom_hotkeys_enabled(true)
        .general_autofill_enabled(false)
        // The copy buttons and a screen that stays on during a check-up need none.
        .on_permission_request(|_, _| PermissionResponse::Deny)
        // The page never leaves the window, and nothing else gets in.
        .on_navigation(move |url| {
            let is_page = is_ours(url) && !is_text(url);
            if !is_page {
                open_elsewhere(url, &here);
            }
            is_page
        })
        .on_new_window(move |url, _| {
            open_elsewhere(&url, &elsewhere);
            NewWindowResponse::Deny
        })
        // The page hands over what is to be saved.
        .on_download(|_, _| false)
        .on_page_load(|window, load| {
            // This is the thread of the window, which has to go on.
            let app = window.app_handle().clone();
            match load.event() {
                PageLoadEvent::Started => app.state::<App>().page_is_gone(),
                PageLoadEvent::Finished => {
                    thread::spawn(move || app.state::<App>().tidy_up());
                }
            }
        });
    let window = switched(window).build()?;
    window.set_background_color(Some(bay(window.theme()?)))?;
    frame::set_up(&window)?;
    show_at(&window, &place)?;
    let app = app.clone();
    window.clone().on_window_event(move |event| match event {
        WindowEvent::ThemeChanged(theme) => {
            let _ = window.set_background_color(Some(bay(*theme)));
        }
        WindowEvent::Resized(_) => {
            frame::rest(&window, window.is_minimized().unwrap_or(false));
            app.state::<App>().news.tell("window.resized", window.is_maximized().unwrap_or(false));
        }
        WindowEvent::CloseRequested { .. } => keep_place(&window, &place),
        _ => {}
    });
    Ok(())
}

/// The browser inside the last window goes on for a moment after the app has ended, on a busy computer for seconds. As long
/// as it does, a new window gets an error or stays empty. It has this file open until its end.
fn wait_for_the_last_browser(web: &Path) {
    let file = web.join("EBWebView").join("lockfile");
    let until = Instant::now() + Duration::from_secs(20);
    // Without sharing, it only opens if nobody else has it. One that a power cut has left behind holds up nothing.
    while fs::OpenOptions::new().read(true).share_mode(0).open(&file).is_err_and(|error| error.kind() != ErrorKind::NotFound) && Instant::now() < until {
        thread::sleep(Duration::from_millis(20));
    }
}

/// With the switches of a test. WebView2 has a variable of its own for them, but ignores it in a program that runs as
/// administrator. All windows need the same ones, because they share a folder.
#[cfg(feature = "stand-in")]
fn switched<'a, M: Manager<tauri::Wry>>(window: WebviewWindowBuilder<'a, tauri::Wry, M>) -> WebviewWindowBuilder<'a, tauri::Wry, M> {
    window.additional_browser_args(&std::env::var("GLOVEBOX_SWITCHES").unwrap_or_default())
}
#[cfg(not(feature = "stand-in"))]
const fn switched<T>(window: T) -> T {
    window
}

/// Somebody has started the app once more.
pub fn bring_back(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// One of the three buttons.
pub fn press(window: &Window, button: &str) -> tauri::Result<()> {
    match button {
        "window.minimize" => window.minimize(),
        "window.maximize" if window.is_maximized()? => window.unmaximize(),
        "window.maximize" => window.maximize(),
        _ => window.close(),
    }
}

/// Where the window was the last time.
fn show_at(window: &WebviewWindow, place: &Path) -> tauri::Result<()> {
    let known = fs::read(place).ok().and_then(|text| serde_json::from_slice::<Value>(&text).ok());
    if known.is_none_or(|known| frame::set_place(window, &known["at"], known["maximized"] == true).is_none()) {
        window.show()?;
    }
    Ok(())
}
fn keep_place(window: &WebviewWindow, place: &PathBuf) {
    if let Some((at, is_maximized)) = frame::place_of(window) {
        // It opens in the middle the next time, that is all.
        let _ = fs::write(place, json!({ "at": at, "maximized": is_maximized }).to_string());
    }
}

/// Only files of the app come from there.
fn is_ours(url: &Url) -> bool {
    matches!((url.scheme(), url.host_str()), ("http", Some("tauri.localhost")) | ("tauri", Some("localhost")))
}
/// A text that comes with the app, such as the licenses.
fn is_text(url: &Url) -> bool {
    url.path().ends_with(".txt")
}

fn open_elsewhere(url: &Url, app: &AppHandle) {
    if url.scheme() == "https" {
        let address = url.to_string();
        thread::spawn(move || {
            let _ = system::open_address(&address);
        });
    } else if is_ours(url) && is_text(url) {
        let (app, path) = (app.clone(), url.path().trim_start_matches('/').to_owned());
        // A window can't be made while another one waits for an answer.
        thread::spawn(move || {
            if let Some(reader) = app.get_webview_window(READER) {
                let _ = reader.destroy();
            }
            let owner = app.get_webview_window(MAIN)?;
            let reader = WebviewWindowBuilder::new(&app, READER, WebviewUrl::App(path.into()))
                .title("Glovebox")
                .inner_size(760.0, 720.0)
                .data_directory(app.state::<Data>().0.join("WebView"))
                .on_navigation(|url| is_ours(url) && is_text(url))
                .on_new_window(|_, _| NewWindowResponse::Deny)
                .on_download(|_, _| false)
                .owner(&owner)
                .ok()?;
            let reader = switched(reader).build().ok()?;
            frame::set_up(&reader).ok()
        });
    }
}

/// The folder of the app.
pub struct Data(pub PathBuf);
