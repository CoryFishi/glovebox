//! What stands in for Windows in the tests: files in a folder that the test writes and reads. Nothing here opens a program,
//! asks somebody or listens to real Bluetooth.

use crate::bluetooth::{Device, Found, Heard, Patience, Wire};
use glovebox_core::{demo::demo_link, elm::Link};
use serde_json::Value;
use std::{
    borrow::Cow,
    fs,
    io::Write,
    net::{IpAddr, Ipv4Addr},
    path::{Component, Path, PathBuf},
    pin::pin,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    task::{Context, Poll, Waker},
    thread,
    time::Duration,
};
use tauri::{
    Assets, Runtime, Window,
    utils::assets::{AssetKey, AssetsIter, CspHash},
};

fn folder() -> PathBuf {
    std::env::var_os("GLOVEBOX_STAND_IN").expect("GLOVEBOX_STAND_IN names the folder of the test").into()
}
/// What the test has written into a file.
fn said(file: &str) -> Value {
    fs::read(folder().join(file)).ok().and_then(|text| serde_json::from_slice(&text).ok()).unwrap_or_default()
}

/// On any other address Windows would ask whether that is all right.
pub const fn phone_host() -> Option<IpAddr> {
    Some(IpAddr::V4(Ipv4Addr::LOCALHOST))
}

fn note(opened: &str) {
    let file = fs::OpenOptions::new().create(true).append(true).open(folder().join("opened.txt"));
    let _ = file.and_then(|mut file| writeln!(file, "{opened}"));
}
pub fn open_path(path: &Path) -> Result<(), String> {
    note(&path.to_string_lossy());
    if path.extension().is_some_and(|ending| ending == "bin") { Err("Nothing opens such a file.".into()) } else { Ok(()) }
}
pub fn open_address(address: &str) -> Result<(), isize> {
    note(address);
    Ok(())
}

pub fn has_claude() -> bool {
    said("claude.json") == true
}
pub fn choose_folder(_: &Window, _: &Path) -> Result<Option<PathBuf>, String> {
    Ok(said("folder.json").as_str().map(PathBuf::from))
}
pub fn choose_copy(_: &Window, _: &str) -> Result<Option<PathBuf>, String> {
    Ok(said("copy.json").as_str().map(PathBuf::from))
}

/// Nothing of a test belongs in somebody's Recycle Bin.
pub fn to_bin(path: &Path) -> Result<(), String> {
    let bin = folder().join("Bin");
    fs::create_dir_all(&bin).and_then(|()| fs::rename(path, bin.join(path.file_name().unwrap_or_default()))).map_err(|error| error.to_string())
}

/// Bluetooth as the test describes it: `{ "on": true, "around": [{ "id": "1", "name": "VEEPEAK" }] }`. Whatever is around is
/// an adapter in the pretend Torrent. With `"far": true` it is seen, but can't be reached.
pub struct Radio;

/// Looks around until it is dropped.
pub struct Looking(Arc<AtomicBool>);
impl Drop for Looking {
    fn drop(&mut self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

#[allow(clippy::unused_self, clippy::unnecessary_wraps)]
impl Radio {
    pub const fn new() -> Self {
        Self
    }
    pub fn is_on(&self, _: impl Fn() -> bool) -> bool {
        said("bluetooth.json")["on"] == true
    }
    pub fn search(&self, tell: Box<dyn Fn(Found) + Send + Sync>) -> Result<Looking, String> {
        let is_over = Arc::new(AtomicBool::new(false));
        let over = is_over.clone();
        thread::spawn(move || {
            while !over.load(Ordering::Relaxed) {
                let now = said("bluetooth.json");
                if now["on"] == false {
                    return tell(Found::Over);
                }
                for one in now["around"].as_array().into_iter().flatten() {
                    let text = |name: &str| one[name].as_str().unwrap_or_default().to_owned();
                    tell(Found::Device(Device { id: text("id"), name: text("name") }));
                }
                thread::sleep(Duration::from_millis(50));
            }
        });
        Ok(Looking(is_over))
    }
    pub fn connect(&self, _: &str, patience: &Patience, heed: Arc<dyn Fn(Heard) + Send + Sync>) -> Result<Arc<dyn Wire>, String> {
        while said("bluetooth.json")["far"] == true {
            if patience.is_out() {
                return Err("No connection after 15 seconds.".into());
            }
            thread::sleep(Duration::from_millis(50));
        }
        let (commands, next) = mpsc::channel::<Vec<u8>>();
        // The pretend car stays in one thread.
        thread::spawn(move || {
            let Ok(car) = demo_link("demo-torrent").map(|car| car.with_wait(|_| async {})) else { return };
            let cx = &mut Context::from_waker(Waker::noop());
            loop {
                let command = match next.recv_timeout(Duration::from_millis(100)) {
                    Ok(command) => command,
                    Err(mpsc::RecvTimeoutError::Disconnected) => return,
                    Err(mpsc::RecvTimeoutError::Timeout) if said("bluetooth.json")["on"] == false => return heed(Heard::Closed),
                    Err(mpsc::RecvTimeoutError::Timeout) => continue,
                };
                note(&format!("> {}", String::from_utf8_lossy(&command).trim_end()));
                let _ = pin!(car.write(&String::from_utf8_lossy(&command))).poll(cx);
                while let Poll::Ready(Some(piece)) = pin!(car.receive()).poll(cx) {
                    heed(Heard::Text(piece.into_bytes()));
                }
            }
        });
        Ok(Arc::new(Adapter(commands)))
    }
}

struct Adapter(mpsc::Sender<Vec<u8>>);
impl Wire for Adapter {
    fn write(&self, bytes: &[u8]) -> Result<(), String> {
        self.0.send(bytes.into()).map_err(|error| error.to_string())
    }
}

/// The page from a folder, so that the app doesn't have to be built anew for each change of the page.
pub struct Page(pub PathBuf);
impl<R: Runtime> Assets<R> for Page {
    fn get(&self, key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        let name = key.as_ref().trim_start_matches('/');
        // What is packed into the app has no way up either.
        if Path::new(name).components().any(|part| !matches!(part, Component::Normal(_))) {
            return None;
        }
        fs::read(self.0.join(name)).ok().map(Cow::Owned)
    }
    fn iter(&self) -> Box<AssetsIter<'_>> {
        Box::new(std::iter::empty())
    }
    fn csp_hashes(&self, _: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        Box::new(std::iter::empty())
    }
}
