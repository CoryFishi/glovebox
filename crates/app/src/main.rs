//! The desktop app: a window for the page, and what a page can't do by itself.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod answers;
mod bluetooth;
mod claude;
mod frame;
mod news;
#[cfg(not(feature = "stand-in"))]
mod radio;
#[cfg_attr(feature = "stand-in", path = "stand_in.rs")]
mod system;
mod window;

use answers::App;
use glovebox_files::folder::RecordFolder;
use std::{env, fs, path::PathBuf, sync::Arc, thread};
use tauri::{Manager, RunEvent};

fn main() {
    let mut context = tauri::generate_context!();
    // Whoever tries something out can have a folder and a window of its own for that.
    let own = env::var_os("GLOVEBOX_DATA").map(PathBuf::from);
    if let Some(own) = &own {
        let name: String = own.to_string_lossy().chars().filter(char::is_ascii_alphanumeric).collect();
        context.config_mut().identifier += &format!(".{name}");
    }
    #[cfg(feature = "stand-in")]
    if let Some(page) = env::var_os("GLOVEBOX_PAGE") {
        context.set_assets(Box::new(system::Page(page.into())));
    }

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| window::bring_back(app)))
        .invoke_handler(|invoke| {
            if invoke.message.command() == "ask" {
                answers::ask(invoke);
                true
            } else {
                let other: &tauri::ipc::InvokeHandler<tauri::Wry> = &tauri::generate_handler![news::listen];
                other(invoke)
            }
        })
        .setup(move |app| {
            let data = own.map_or_else(|| app.path().data_dir().map(|all| all.join("Glovebox")), Ok)?;
            fs::create_dir_all(&data)?;
            let news = news::Teller::default();
            let folder = {
                let news = news.clone();
                Arc::new(RecordFolder::open(&data, move |place| news.tell(&format!("{}.changed", place.name()), ())))
            };
            app.manage(App::new(folder, news));
            window::open(app.handle(), &data)?;
            Ok(())
        })
        .build(context)
        .expect("Glovebox could not start");
    app.run(|app, event| {
        // Something may still be on its way to its file.
        if let RunEvent::ExitRequested { api, code: None, .. } = event {
            api.prevent_exit();
            let app = app.clone();
            thread::spawn(move || {
                app.state::<App>().close();
                app.exit(0);
            });
        }
    });
}
