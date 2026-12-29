//! What the page is told without having asked.

use serde::Serialize;
use serde_json::{Value, json};
use std::sync::{Arc, Mutex, PoisonError};
use tauri::{State, ipc::Channel};

use crate::answers::App;

/// Tells the page that is open. Before there is one, nobody has to know: it asks for everything when it begins.
#[derive(Clone, Default)]
pub struct Teller(Arc<Mutex<Option<Channel<Value>>>>);

impl Teller {
    pub fn tell(&self, news: &str, value: impl Serialize) {
        let page = self.0.lock().unwrap_or_else(PoisonError::into_inner).clone();
        if let Some(page) = page {
            // A window that is closing doesn't listen any more.
            let _ = page.send(json!([news, value]));
        }
    }
}

/// The page wants to hear the news. One that has loaded anew takes the place of the one before.
#[tauri::command]
pub fn listen(webview: tauri::Webview, app: State<'_, App>, page: Channel<Value>) {
    if webview.label() != crate::window::MAIN {
        return;
    }
    let previous = app.page().news.0.lock().unwrap_or_else(PoisonError::into_inner).replace(page.clone());
    drop(previous);
    let previous = app.news.0.lock().unwrap_or_else(PoisonError::into_inner).replace(page);
    drop(previous);
}
