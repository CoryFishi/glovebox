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
    sync::{Arc, Once},
    thread,
    time::Duration,
};
use tauri::{
    Manager, Webview,
    ipc::{InvokeBody, InvokeResponseBody, Request, Response},
};

/// Everything the app works with.
pub struct App {
    pub folder: Arc<RecordFolder>,
    pub news: Teller,
    inbox: Inbox,
    phone: Phone,
    bluetooth: Bluetooth,
    tidied: Once,
}

impl App {
    pub fn new(folder: Arc<RecordFolder>, news: Teller) -> Self {
        let (here, over) = (news.clone(), news.clone());
        let phone = Phone::new(folder.clone(), move || here.tell("phone.here", ()), move || over.tell("phone.closed", ()), system::phone_host());
        Self { folder, inbox: Inbox::default(), phone, bluetooth: Bluetooth::new(news.clone()), news, tidied: Once::new() }
    }

    /// A page that loads anew or has crashed shows no code any more and listens to no adapter, and can't say so.
    pub fn page_is_gone(&self) {
        self.bluetooth.end();
        self.phone.close();
    }

    /// Once after the start, when nobody waits for it: what was deleted long ago goes into the Recycle Bin.
    pub fn tidy_up(&self) {
        self.tidied.call_once(|| self.folder.empty_removed(&system::to_bin));
    }

    /// Comes back once everything is where it belongs.
    pub fn close(&self) {
        self.page_is_gone();
        self.folder.close();
    }

    fn answer(&self, question: &str, given: &Value, content: Option<&[u8]>, asker: &Webview) -> Done<InvokeResponseBody> {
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
                    let news = self.news.clone();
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
                    self.phone.forget(name);
                    Ok::<_, Trouble>(())
                })?;
                nothing()
            }
            "inbox.show" => {
                make_folder(&folder.inbox())?;
                system::open_path(&folder.inbox())?;
                nothing()
            }
            "phone.open" => say(self.phone.open()?),
            "phone.close" => {
                self.phone.close();
                nothing()
            }
            "phone.say" => {
                self.phone.say(name_in(given)?, text_in(given)?);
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
            "bluetooth.search" => say(self.bluetooth.search(given == true)?),
            "bluetooth.pick" => {
                self.bluetooth.pick(given.as_str().unwrap_or_default());
                nothing()
            }
            "bluetooth.cancel" => {
                self.bluetooth.cancel();
                nothing()
            }
            "bluetooth.connect" => {
                self.bluetooth.connect(number_in(given)?, given["id"].as_str().unwrap_or_default())?;
                nothing()
            }
            "bluetooth.write" => {
                self.bluetooth.write(number_in(given)?, text_in(given)?)?;
                nothing()
            }
            "bluetooth.close" => {
                self.bluetooth.close(number_in(given)?);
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
#[tauri::command]
pub async fn ask(webview: Webview, request: Request<'_>) -> Result<Response, String> {
    if webview.label() != window::MAIN {
        return Err("Only the page of the app may ask.".into());
    }
    let head = |name: &str| request.headers().get(name).map(|text| percent_decode_str(text.to_str().unwrap_or_default()).decode_utf8_lossy().into_owned());
    let question = head("glovebox-question").unwrap_or_default();
    let given = head("glovebox-given").and_then(|given| serde_json::from_str(&given).ok());
    let (given, content) = match request.body() {
        InvokeBody::Raw(content) => (given.unwrap_or_default(), Some(content.clone())),
        InvokeBody::Json(body) => (given.unwrap_or_else(|| body["given"].clone()), None),
    };
    let answering =
        tauri::async_runtime::spawn_blocking(move || webview.state::<App>().answer(&question, &given, content.as_deref(), &webview).map_err(in_words));
    Ok(Response::new(answering.await.map_err(|error| error.to_string())??))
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
