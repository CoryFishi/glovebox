#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{fs, path::PathBuf};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

struct Cars(PathBuf);

#[derive(serde::Serialize)]
struct Contents {
    records: Vec<serde_json::Value>,
    unreadable: Vec<String>,
}

#[tauri::command]
async fn records_load(cars: tauri::State<'_, Cars>) -> Result<Contents, String> {
    let (mut records, mut unreadable) = (vec![], vec![]);
    for car in fs::read_dir(&cars.0).map_err(|e| e.to_string())?.flatten().filter(|e| e.path().is_dir()) {
        for file in fs::read_dir(car.path()).map_err(|e| e.to_string())?.flatten().filter(|e| e.path().extension().is_some_and(|x| x == "json")) {
            match fs::read(file.path()).ok().and_then(|text| serde_json::from_slice(&text).ok()) {
                Some(record) => records.push(record),
                None => unreadable.push(file.path().display().to_string()),
            }
        }
    }
    Ok(Contents { records, unreadable })
}

#[tauri::command]
fn folder_path(cars: tauri::State<'_, Cars>) -> String {
    cars.0.display().to_string()
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![records_load, folder_path])
        .setup(|app| {
            let data = std::env::var_os("GLOVEBOX_DATA").map(PathBuf::from).unwrap_or(app.path().app_data_dir()?);
            fs::create_dir_all(data.join("Cars"))?;
            app.manage(Cars(data.join("Cars")));
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Glovebox")
                .inner_size(1280.0, 820.0)
                .min_inner_size(880.0, 600.0)
                .data_directory(data.join("WebView"))
                .initialization_script(include_str!("bridge.js"))
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Glovebox could not start");
}
