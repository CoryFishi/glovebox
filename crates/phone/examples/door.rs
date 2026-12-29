//! One test's door, on loopback only. The test decides when a paper is safe and how much time has passed.
use base64::{Engine, engine::general_purpose::STANDARD};
use glovebox_files::folder::RecordFolder;
use glovebox_phone::{Arrival, Door, Phone, firewall_for, home_addresses, pick_addresses, read_rules, ways_out_in};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    env,
    io::{self, BufRead, Write},
    net::{IpAddr, Ipv4Addr},
    path::Path,
    sync::{Arc, Mutex, mpsc},
    thread,
    time::Duration,
};

const HOST: Option<IpAddr> = Some(IpAddr::V4(Ipv4Addr::LOCALHOST));

fn send(message: Value) {
    let _ = writeln!(io::stdout().lock(), "{message}");
}

#[derive(Default)]
struct Answers {
    pending: Mutex<HashMap<String, mpsc::Sender<bool>>>,
}

impl Answers {
    fn visit(&self) {
        // The page mustn't arrive before the test knows it was opened.
        let id = format!("visit-{:?}", thread::current().id());
        let (answer, wait) = mpsc::channel();
        self.pending.lock().unwrap().insert(id.clone(), answer);
        send(json!({"event":"visit", "id":id}));
        let _ = wait.recv();
    }

    fn take(&self, arrival: Arrival) -> Result<(), String> {
        let (answer, wait) = mpsc::channel();
        self.pending.lock().unwrap().insert(arrival.id.clone(), answer);
        // Short lines keep the largest test photo out of the line reader's buffer.
        for part in arrival.bytes.chunks(96 * 1024) {
            send(json!({"event":"part", "id":arrival.id, "data":STANDARD.encode(part)}));
        }
        send(json!({"event":"take", "id":arrival.id, "name":arrival.name, "type":arrival.kind}));
        match wait.recv() {
            Ok(true) => Ok(()),
            _ => Err("Not saved".into()),
        }
    }

    fn answer(&self, id: &str, safe: bool) {
        if let Some(answer) = self.pending.lock().unwrap().remove(id) {
            let _ = answer.send(safe);
        }
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let answers = Arc::new(Answers::default());
    let mut door = None;
    let folder = env::args_os().nth(1);
    let visit = || send(json!({"event":"visit"}));
    let closed = || send(json!({"event":"closed"}));
    let phone = folder.map(|path| Phone::new(Arc::new(RecordFolder::open(Path::new(&path), |_| {})), visit, closed, HOST));
    for line in io::stdin().lock().lines() {
        let request: Value = serde_json::from_str(&line?)?;
        let name = request["name"].as_str().unwrap_or_default();
        let text = request["text"].as_str().unwrap_or_default();
        let reply = match request["do"].as_str().unwrap_or_default() {
            "home" => json!(home_addresses()),
            "firewall" => json!(firewall_for(Path::new(name))),
            "pick" => {
                let cards = serde_json::from_value::<Vec<_>>(request["cards"].clone())?;
                let ways = serde_json::from_value::<Vec<_>>(request["ways"].clone())?;
                json!(pick_addresses(&cards, &ways))
            }
            "ways" => json!(ways_out_in(text)),
            "rules" => json!(read_rules(text, name)),
            "open" => {
                if let Some(ref phone) = phone {
                    json!(phone.open()?)
                } else {
                    let replies = answers.clone();
                    let visits = answers.clone();
                    let open = Door::open(move |arrival| replies.take(arrival), move || visits.visit(), closed, HOST)?;
                    let addresses = json!(open.addresses);
                    door = Some(open);
                    addresses
                }
            }
            "answer" => {
                answers.answer(name, request["safe"] == true);
                continue;
            }
            "advance" => json!(door.as_ref().is_some_and(|d| d.advance(Duration::from_millis(request["ms"].as_u64().unwrap_or_default())))),
            "say" => {
                if let Some(ref phone) = phone {
                    phone.say(name, text);
                }
                if let Some(ref door) = door {
                    door.say(name, text);
                }
                Value::Null
            }
            "forget" => {
                if let Some(ref phone) = phone {
                    phone.forget(name);
                }
                Value::Null
            }
            "close" => {
                if let Some(ref phone) = phone {
                    phone.close();
                }
                if let Some(open) = door.take() {
                    // A paper can still arrive while close is waiting for it. Keep reading the answers to take.
                    thread::spawn(move || {
                        open.close();
                        send(json!({"reply":null}));
                    });
                    continue;
                }
                Value::Null
            }
            _ => return Err("Unknown request".into()),
        };
        send(json!({"reply":reply}));
    }
    Ok(())
}
