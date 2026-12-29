//! Finds an adapter, connects to it and carries texts to and from it. What they mean is up to the core in the page.

use crate::{news::Teller, system::Radio};
use glovebox_core::guard::assert_read_only;
use serde::Serialize;
use serde_json::json;
use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex, MutexGuard, PoisonError,
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant},
};

/// How adapters call themselves. Looking for their services instead would also list lamps and printers, which use the same
/// ones.
const NAMES: [&str; 20] = [
    "VEEPEAK",
    "Veepeak",
    "OBD",
    "Obd",
    "obd",
    "ELM327",
    "V-LINK",
    "VLINK",
    "vLinker",
    "IOS-V",
    "Android-V",
    "VGATE",
    "Vgate",
    "iCar",
    "Viecar",
    "KONNWEI",
    "LELink",
    "Carista",
    "WiC_",
    "UniCarScan",
];

/// How long one attempt to connect may take.
const LIMIT: Duration = Duration::from_secs(15);

/// A device that is around.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Device {
    pub id: String,
    /// Empty if it doesn't say.
    pub name: String,
}

pub enum Found {
    Device(Device),
    /// Bluetooth was switched off in the meantime.
    Over,
}

pub enum Heard {
    Text(Vec<u8>),
    Closed,
}

/// Ends an attempt to connect.
pub struct Patience {
    until: Instant,
    is_over: Arc<AtomicBool>,
}
impl Patience {
    pub fn is_out(&self) -> bool {
        self.is_over.load(Ordering::Relaxed) || Instant::now() > self.until
    }
}

/// A connection. It ends when it is dropped.
pub trait Wire: Send + Sync {
    fn write(&self, bytes: &[u8]) -> Result<(), String>;
}

struct Line {
    /// `None` as long as it is being made.
    wire: Option<Arc<dyn Wire>>,
    is_over: Arc<AtomicBool>,
}

pub struct Bluetooth {
    news: Teller,
    radio: Radio,
    search: Mutex<Option<Search>>,
    /// By the number the page has given them.
    lines: Mutex<HashMap<u32, Line>>,
}

struct Search {
    around: Arc<Mutex<Vec<Device>>>,
    answer: mpsc::Sender<Result<Option<String>, &'static str>>,
}

fn lock<T>(it: &Mutex<T>) -> MutexGuard<'_, T> {
    it.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Bluetooth {
    pub fn new(news: Teller) -> Self {
        Self { news, radio: Radio::new(), search: Mutex::default(), lines: Mutex::default() }
    }

    /// Says what is around, again and again, and waits until one of them is picked. `None` if the search was ended without a
    /// choice.
    pub fn search(&self, everything: bool) -> Result<Option<String>, &'static str> {
        if !self.radio.is_on() {
            return Err("no-bluetooth");
        }
        let (answer, picked) = mpsc::channel();
        let around: Arc<Mutex<Vec<Device>>> = Arc::default();
        // The one before ends here.
        self.cancel();
        *lock(&self.search) = Some(Search { around: around.clone(), answer: answer.clone() });
        self.news.tell("bluetooth.devices", &*lock(&around));
        let (news, mine) = (self.news.clone(), around.clone());
        let searching = self.radio.search(Box::new(move |found| {
            let Found::Device(found) = found else {
                let _ = answer.send(Err("no-bluetooth"));
                return;
            };
            let mut all = lock(&around);
            match all.iter_mut().find(|known| known.id == found.id) {
                // The name often comes a moment later.
                Some(known) if found.name.is_empty() || known.name == found.name => return,
                Some(known) => known.name = found.name,
                None if everything || NAMES.iter().any(|name| found.name.starts_with(name)) => all.push(found),
                None => return,
            }
            news.tell("bluetooth.devices", &*all);
        }));
        let answer = searching.map_or(Err("no-bluetooth"), |_searching| picked.recv().unwrap_or(Ok(None)));
        // A search that has begun in the meantime stays.
        let mut search = lock(&self.search);
        if search.as_ref().is_some_and(|now| Arc::ptr_eq(&now.around, &mine)) {
            *search = None;
        }
        answer
    }

    pub fn pick(&self, id: &str) {
        if let Some(search) = &*lock(&self.search)
            && lock(&search.around).iter().any(|device| device.id == id)
        {
            let _ = search.answer.send(Ok(Some(id.into())));
        }
    }

    pub fn cancel(&self) {
        if let Some(search) = lock(&self.search).take() {
            let _ = search.answer.send(Ok(None));
        }
    }

    /// Connects to a device that was found. `number` is how the page calls the connection.
    pub fn connect(&self, number: u32, id: &str) -> Result<(), String> {
        let is_over = Arc::new(AtomicBool::new(false));
        lock(&self.lines).insert(number, Line { wire: None, is_over: is_over.clone() });
        let made = self.reach(number, id, &is_over);
        let mut lines = lock(&self.lines);
        match made {
            Ok(wire) if !is_over.load(Ordering::Relaxed) => {
                lines.insert(number, Line { wire: Some(wire), is_over });
                Ok(())
            }
            made => {
                lines.remove(&number);
                drop(lines);
                made.map_or_else(Err, |_| Err("cancelled".into()))
            }
        }
    }

    /// A first attempt can fail for no good reason, so there is a second one before anybody has to act.
    fn reach(&self, number: u32, id: &str, is_over: &Arc<AtomicBool>) -> Result<Arc<dyn Wire>, String> {
        let mut attempts = 0;
        loop {
            attempts += 1;
            let news = self.news.clone();
            let patience = Patience { until: Instant::now() + LIMIT, is_over: is_over.clone() };
            // What an attempt says that has failed doesn't count any more.
            let is_heard = Arc::new(AtomicBool::new(true));
            let heard = is_heard.clone();
            let made = self.radio.connect(
                id,
                &patience,
                Arc::new(move |what| {
                    if !heard.load(Ordering::Relaxed) {
                        return;
                    }
                    match what {
                        Heard::Text(bytes) => news.tell("bluetooth.text", json!({ "number": number, "text": String::from_utf8_lossy(&bytes) })),
                        Heard::Closed => news.tell("bluetooth.closed", json!({ "number": number })),
                    }
                }),
            );
            match made {
                Err(trouble) if attempts == 1 && trouble != "not-an-adapter" && !is_over.load(Ordering::Relaxed) => {
                    is_heard.store(false, Ordering::Relaxed);
                    thread::sleep(Duration::from_millis(500));
                }
                made => return made,
            }
        }
    }

    /// The page has checked it too. Whatever happens there, nothing that could change the car gets past this.
    pub fn write(&self, number: u32, text: &str) -> Result<(), String> {
        // A space stops what the adapter is busy with.
        if text != " " {
            assert_read_only(text.strip_suffix('\r').ok_or("A command was expected.")?)?;
        }
        let wire = lock(&self.lines).get(&number).and_then(|line| line.wire.clone()).ok_or("This adapter isn’t connected.")?;
        wire.write(text.as_bytes())
    }

    pub fn close(&self, number: u32) {
        let line = lock(&self.lines).remove(&number);
        if let Some(line) = line {
            line.is_over.store(true, Ordering::Relaxed);
        }
        self.news.tell("bluetooth.closed", json!({ "number": number }));
    }

    /// Ends everything.
    pub fn end(&self) {
        self.cancel();
        let lines: Vec<_> = lock(&self.lines).drain().collect();
        for (_, line) in &lines {
            line.is_over.store(true, Ordering::Relaxed);
        }
    }
}
