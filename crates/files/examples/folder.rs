//! One test's folder. The test provides the clock and the Recycle Bin.
use glovebox_core::{records::Paper, versions::Change};
use glovebox_files::{
    Done, files,
    folder::{RecordFolder, Where},
    inbox::{Inbox, STILL},
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    env, io,
    path::{Path, PathBuf},
    thread,
    time::Duration,
};

#[derive(Deserialize)]
#[serde(tag = "do", rename_all = "camelCase")]
enum Request {
    Path,
    Load,
    Save { changes: Vec<Change> },
    Remove { ids: Vec<String> },
    Keep { paper: Paper, bytes: Vec<u8> },
    File { paper: Paper },
    EmptyRemoved { now: f64 },
    MoveTo { path: PathBuf },
    List,
    Read { name: String },
    Put { name: String, bytes: Vec<u8> },
    Done { name: String },
}

fn tell(place: Where) {
    println!("{}", json!({"event":"change", "where":place.name()}));
}

fn to_bin(path: &Path) -> Result<(), String> {
    println!("{}", json!({"event":"bin", "path":path}));
    let mut answer = String::new();
    io::stdin().read_line(&mut answer).map_err(|error| error.to_string())?;
    if answer.trim() == "true" { Ok(()) } else { Err("No bin".into()) }
}

fn answer(folder: &RecordFolder, inbox: &Inbox, request: Request) -> Done<Value> {
    Ok(match request {
        Request::Path => json!(folder.path()),
        Request::Load => {
            let found = folder.load()?;
            json!({"records":found.records, "unreadable":found.unreadable})
        }
        Request::Save { changes } => json!(folder.save(&changes)?),
        Request::Remove { ids } => json!(folder.remove(&ids)?),
        Request::Keep { paper, bytes } => json!(folder.keep(&paper, &bytes)?),
        Request::File { paper } => json!(folder.file(&paper)?),
        Request::EmptyRemoved { now } => {
            folder.empty_removed_at(now, &to_bin);
            Value::Null
        }
        Request::MoveTo { path } => {
            folder.move_to(&path)?;
            json!(folder.path())
        }
        Request::List => {
            let ready = inbox.list(&folder.inbox());
            if ready.look_again {
                thread::spawn(|| {
                    thread::sleep(Duration::from_millis(STILL as u64));
                    tell(Where::Inbox);
                });
            }
            json!(ready.files)
        }
        Request::Read { name } => json!(files::read(&folder.inbox().join(name)).ok()),
        Request::Put { name, bytes } => json!(inbox.put(&folder.inbox(), &name, &bytes)?),
        Request::Done { name } => json!(inbox.done(&folder.inbox(), &name, &to_bin)?),
    })
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let data = env::args_os().nth(1).ok_or("Missing data folder")?;
    let folder = RecordFolder::open(Path::new(&data), tell);
    let inbox = Inbox::default();
    // Leave stdin unlocked while answering so to_bin can read the test's reply.
    let mut line = String::new();
    while io::stdin().read_line(&mut line)? != 0 {
        match answer(&folder, &inbox, serde_json::from_str(&line)?) {
            Ok(reply) => println!("{}", json!({"reply":reply})),
            Err(error) => println!("{}", json!({"error":error.to_string()})),
        }
        line.clear();
    }
    folder.close();
    Ok(())
}
