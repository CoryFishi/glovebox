//! What the page can ask the app.

use crate::{
    bluetooth::Bluetooth,
    claude::{self, LONGEST_QUESTION},
    news::Teller,
    system, window,
};
use glovebox_core::{
    records::{GloveboxRecord, Paper, parse_record},
    versions::Change,
};
use glovebox_files::{
    Done, Trouble,
    files::make_folder,
    folder::RecordFolder,
    inbox::{Inbox, STILL},
};
use glovebox_phone::{Phone, firewall_for};
use percent_encoding::percent_decode_str;
use serde_json::{Value, json};
use std::{
    env,
    path::Path,
    sync::{
        Arc, Mutex, Once, PoisonError,
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    thread,
    time::Duration,
};
use tauri::{
    Manager, Webview,
    ipc::{Invoke, InvokeBody, InvokeResponseBody},
};

/// Everything the app works with.
pub struct App {
    pub folder: Arc<RecordFolder>,
    pub news: Teller,
    inbox: Inbox,
    page: Mutex<Option<Arc<Page>>>,
    writes: Writes,
    tidied: Once,
}

/// A reload gets its own connections and its own channel, even if a worker is still finishing an old request.
pub struct Page {
    pub news: Teller,
    retired: AtomicBool,
    phone: Phone,
    bluetooth: Bluetooth,
}

impl Page {
    fn new(folder: Arc<RecordFolder>) -> Self {
        let news = Teller::default();
        let (here, over) = (news.clone(), news.clone());
        let phone = Phone::new(folder, move || here.tell("phone.here", ()), move || over.tell("phone.closed", ()), system::phone_host());
        Self { phone, bluetooth: Bluetooth::new(news.clone()), news, retired: AtomicBool::new(false) }
    }
    fn close(&self) {
        self.retired.store(true, Ordering::Release);
        self.bluetooth.end();
        self.phone.close();
    }
}

impl App {
    pub fn new(folder: Arc<RecordFolder>, news: Teller) -> Self {
        Self { folder, inbox: Inbox::default(), page: Mutex::default(), news, tidied: Once::new(), writes: Writes::new() }
    }

    pub fn page(&self) -> Arc<Page> {
        self.page.lock().unwrap_or_else(PoisonError::into_inner).get_or_insert_with(|| Arc::new(Page::new(self.folder.clone()))).clone()
    }

    /// A page that loads anew or has crashed shows no code any more and listens to no adapter, and can't say so.
    pub fn page_is_gone(&self) {
        let old = self.page.lock().unwrap_or_else(PoisonError::into_inner).take();
        if let Some(old) = old {
            let pending = self.writes.begin();
            thread::spawn(move || {
                let _write = pending;
                old.close();
            });
        }
    }

    /// Once after the start, when nobody waits for it: what was deleted long ago goes into the Recycle Bin.
    pub fn tidy_up(&self) {
        self.tidied.call_once(|| self.folder.empty_removed(&system::to_bin));
    }

    /// Comes back once everything is where it belongs.
    pub fn close(&self) {
        self.writes.finish();
        let page = self.page.lock().unwrap_or_else(PoisonError::into_inner).take();
        if let Some(page) = page {
            page.close();
        }
        self.folder.close();
    }

    fn answer(&self, page: &Page, question: &str, given: &Value, content: Option<&[u8]>, asker: &Webview) -> Done<InvokeResponseBody> {
        let folder = &self.folder;
        match question {
            "records.load" => {
                let found = folder.load()?;
                say(json!({ "records": found.records, "unreadable": found.unreadable }))
            }
            "records.save" => say(self.save(given)?),
            "records.remove" => {
                let ids = list_of(given, |id| id.as_str().map(str::to_owned))?;
                folder.remove(&ids)?;
                nothing()
            }
            "papers.file" => say_bytes(folder.file(&paper_in(given)?)?),
            "papers.keep" => say(folder.keep(&paper_in(given)?, content_in(content)?)?),
            "papers.open" => {
                system::open_path(&folder.path_of(&paper_in(given)?))?;
                nothing()
            }
            "inbox.list" => {
                let ready = self.inbox.list(&folder.inbox());
                if ready.look_again {
                    let news = page.news.clone();
                    thread::spawn(move || {
                        thread::sleep(Duration::from_millis(STILL as u64));
                        news.tell("inbox.changed", ());
                    });
                }
                say(ready.files)
            }
            "inbox.file" => say_bytes(glovebox_files::files::read(&folder.inbox().join(name_in(given)?)).ok()),
            "inbox.put" => {
                let (name, content) = (name_in(given)?, content_in(content)?);
                say(folder.in_turn(|_| self.inbox.put(&folder.inbox(), name, content))?)
            }
            "inbox.done" => {
                let name = name_in(given)?;
                folder.in_turn(|_| {
                    self.inbox.done(&folder.inbox(), name, &system::to_bin)?;
                    // A phone can reuse the name as soon as the next upload gets its turn.
                    page.phone.forget(name);
                    Ok::<_, Trouble>(())
                })?;
                nothing()
            }
            "inbox.show" => {
                make_folder(&folder.inbox())?;
                system::open_path(&folder.inbox())?;
                nothing()
            }
            "phone.open" => {
                let addresses = page.phone.open()?;
                if page.retired.load(Ordering::Acquire) {
                    page.phone.close();
                    return nothing();
                }
                say(addresses)
            }
            "phone.close" => {
                page.phone.close();
                nothing()
            }
            "phone.say" => {
                page.phone.say(name_in(given)?, text_in(given)?);
                nothing()
            }
            "phone.firewall" => say(env::current_exe().ok().and_then(|program| firewall_for(&program))),
            "folder.path" => say(folder.path()),
            "folder.show" => {
                system::open_path(&folder.path())?;
                nothing()
            }
            "folder.choose" => {
                let Some(chosen) = system::choose_folder(&asker.window(), &folder.path())? else { return nothing() };
                folder.move_to(&chosen)?;
                say(folder.path())
            }
            "copy.save" => {
                let (name, content) = (name_in(given)?, content_in(content)?);
                if let Some(path) = system::choose_copy(&asker.window(), name)? {
                    glovebox_files::files::replace(&path, content)?;
                }
                nothing()
            }
            "claude.here" => say(claude::can_ask(&folder.path())),
            "claude.ready" => say(claude::is_ready(&folder.path())?),
            "claude.ask" => {
                let question =
                    given.as_str().filter(|question| glovebox_core::js::text::len(question) <= LONGEST_QUESTION).ok_or("A short question was expected.")?;
                claude::ask(question, &folder.path())?;
                nothing()
            }
            "connector" => say(claude::connector(&folder.path())),
            "bluetooth.search" => say(page.bluetooth.search(given == true)?),
            "bluetooth.pick" => {
                page.bluetooth.pick(given.as_str().unwrap_or_default());
                nothing()
            }
            "bluetooth.cancel" => {
                page.bluetooth.cancel();
                nothing()
            }
            "bluetooth.connect" => {
                page.bluetooth.connect(number_in(given)?, given["id"].as_str().unwrap_or_default())?;
                nothing()
            }
            "bluetooth.write" => {
                page.bluetooth.write(number_in(given)?, text_in(given)?)?;
                nothing()
            }
            "bluetooth.close" => {
                page.bluetooth.close(number_in(given)?);
                nothing()
            }
            "window.minimize" | "window.maximize" | "window.close" => {
                window::press(&asker.window(), question).map_err(|error| error.to_string())?;
                nothing()
            }
            "window.is maximized" => say(asker.window().is_maximized().unwrap_or(false)),
            _ => Err("Glovebox doesn’t know this question.".into()),
        }
    }

    /// Gives back the ids of what isn't saved. A record that doesn't fit must not hold up the others.
    fn save(&self, given: &Value) -> Done<Vec<String>> {
        let asked = list_of(given, |item| Some((item.get("before")?.clone(), item.get("after")?.clone())))?;
        let (mut changes, mut unfit) = (vec![], vec![]);
        for (before, after) in asked {
            let id = after.get("id").map_or_else(|| "undefined".into(), |id| id.as_str().map_or_else(|| id.to_string(), str::to_owned));
            match parse_record(after) {
                Some(after) => changes.push(Change { before: parse_record(before), after }),
                None => unfit.push(id),
            }
        }
        unfit.extend(self.folder.save(&changes)?);
        Ok(unfit)
    }
}

/// The question stands in the head of the request and so does what belongs to it, because the content of a file comes as it is.
pub fn ask(Invoke { message, resolver, .. }: Invoke<tauri::Wry>) {
    let webview = message.webview();
    if webview.label() != window::MAIN {
        return resolver.reject("Only the page of the app may ask.");
    }
    let question = message.headers().get("glovebox-question").and_then(|text| text.to_str().ok()).unwrap_or_default().to_owned();
    // Count writes here, before a worker is scheduled. The last window can close in between.
    let app = webview.state::<App>();
    let page = app.page();
    let pending = match question.as_str() {
        "records.save" | "records.remove" | "papers.keep" | "inbox.put" | "inbox.done" | "copy.save" | "folder.choose" | "claude.ask" | "phone.open"
        | "phone.close" => {
            let Some(write) = app.writes.begin() else { return resolver.reject("Glovebox is closing.") };
            Some(write)
        }
        _ => None,
    };
    let answering = tauri::async_runtime::spawn_blocking(move || {
        let _write = pending;
        let given =
            message.headers().get("glovebox-given").and_then(|value| serde_json::from_str(&percent_decode_str(value.to_str().ok()?).decode_utf8().ok()?).ok());
        let (given, content) = match message.payload() {
            InvokeBody::Raw(content) => (given.unwrap_or_default(), Some(content.as_slice())),
            InvokeBody::Json(body) => (given.unwrap_or_else(|| body["given"].clone()), None),
        };
        webview.state::<App>().answer(&page, &question, &given, content, &webview).map_err(in_words)
    });
    resolver.respond_async_serialized(async move { answering.await.map_err(|error| error.to_string())?.map_err(Into::into) });
}

/// Each accepted write holds a sender. Dropping the last one releases the shutdown thread.
struct Writes {
    open: Mutex<Option<mpsc::Sender<()>>>,
    done: Mutex<mpsc::Receiver<()>>,
}
impl Writes {
    fn new() -> Self {
        let (open, done) = mpsc::channel();
        Self { open: Mutex::new(Some(open)), done: Mutex::new(done) }
    }
    fn begin(&self) -> Option<mpsc::Sender<()>> {
        self.open.lock().unwrap_or_else(PoisonError::into_inner).clone()
    }
    fn finish(&self) {
        self.open.lock().unwrap_or_else(PoisonError::into_inner).take();
        let _ = self.done.lock().unwrap_or_else(PoisonError::into_inner).recv();
    }
}

#[test]
fn closing_waits_for_every_accepted_write_including_ones_still_queued() {
    let writes = Writes::new();
    let first = writes.begin().unwrap();
    let queued = writes.begin().unwrap();
    thread::scope(|scope| {
        let closing = scope.spawn(|| writes.finish());
        while writes.begin().is_some() {
            thread::yield_now();
        }
        drop(first);
        assert!(!closing.is_finished());
        drop(queued);
        closing.join().unwrap();
    });
}

fn say(answer: impl serde::Serialize) -> Done<InvokeResponseBody> {
    Ok(InvokeResponseBody::Json(serde_json::to_string(&answer).map_err(|error| error.to_string())?))
}
fn say_bytes(content: Option<Vec<u8>>) -> Done<InvokeResponseBody> {
    content.map_or_else(nothing, |content| Ok(InvokeResponseBody::Raw(content)))
}
fn nothing() -> Done<InvokeResponseBody> {
    say(())
}

/// Nothing from the page is taken on trust, not even its shape.
fn list_of<T>(given: &Value, check: impl Fn(&Value) -> Option<T>) -> Done<Vec<T>> {
    let list = given.as_array().ok_or("A list was expected.")?;
    list.iter().map(|item| check(item).ok_or_else(|| "Something in the list isn’t what it should be.".into())).collect()
}

fn part_of<'a>(given: &'a Value, name: &str) -> &'a Value {
    given.get(name).unwrap_or(given)
}

fn paper_in(given: &Value) -> Done<Paper> {
    match parse_record(part_of(given, "paper").clone()) {
        Some(GloveboxRecord::Paper(paper)) => Ok((*paper).clone()),
        _ => Err("A paper was expected.".into()),
    }
}

/// Only a name, so it can't lead out of the Inbox.
fn name_in(given: &Value) -> Done<&str> {
    let is_name = |name: &&str| Path::new(name).file_name().is_some_and(|last| last == *name) && !name.contains([':', '\0']);
    part_of(given, "name").as_str().filter(is_name).ok_or_else(|| "The name of a file was expected.".into())
}

fn content_in(content: Option<&[u8]>) -> Done<&[u8]> {
    content.ok_or_else(|| "The content of a file was expected.".into())
}

fn text_in(given: &Value) -> Done<&str> {
    part_of(given, "text").as_str().ok_or_else(|| "A text was expected.".into())
}

fn number_in(given: &Value) -> Done<u32> {
    given["number"].as_u64().and_then(|number| number.try_into().ok()).ok_or_else(|| "A number was expected.".into())
}

/// What usually goes wrong with files, in words for the owner.
fn in_words(trouble: Trouble) -> String {
    let words = if trouble.is_gone() {
        "The folder isn’t there any more."
    } else if trouble.is_full() {
        "The disk is full."
    } else if trouble.is_read_only() {
        "Nothing can be saved on this drive."
    } else if trouble.is_held() {
        "Another program is using the files."
    } else if trouble.is_refused() {
        "Windows doesn’t let Glovebox in."
    } else {
        return trouble.to_string();
    };
    words.into()
}
