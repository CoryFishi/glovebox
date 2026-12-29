use crate::lock;
use glovebox_core::papers::file_type::{LARGEST, type_of};
use indexmap::IndexMap;
use serde::Serialize;
use std::{
    io,
    sync::{Arc, Condvar, Mutex, OnceLock, PoisonError},
    time::Duration,
};

/// Something the owner's phone has sent.
pub struct Arrival {
    /// Which one it was, for `say`.
    pub id: String,
    /// As the phone calls it, so it can be anything.
    pub name: String,
    /// Told from its content.
    pub kind: &'static str,
    pub bytes: Vec<u8>,
}

/// More than anybody photographs at once. After that the owner needs a new code.
const MOST: usize = 100;
const MOST_BYTES: u64 = 500 * 1024 * 1024;
/// How long a phone waits for news before it asks again.
const PATIENCE: Duration = Duration::from_secs(25);

/// What the app can open afterwards. HEIC isn't among it, and a phone sends JPEG instead where it can.
fn taken(kind: &str) -> bool {
    matches!(kind, "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/bmp" | "image/avif" | "application/pdf")
}

struct Sent {
    /// The page it came from. No other phone hears about it.
    visit: String,
    name: String,
    /// What became of it, as soon as somebody has said so.
    text: Option<String>,
    /// Whether it was put away.
    safe: Arc<OnceLock<bool>>,
}

/// What the page on the phone is told: everything that has arrived from it, the first one first.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PhoneNews<'a> {
    /// The page sends this back the next time, and only hears from the door once there is more.
    seen: u64,
    is_over: bool,
    papers: Vec<Paper<'a>>,
}

#[derive(Serialize)]
struct Paper<'a> {
    id: &'a str,
    name: &'a str,
    text: Option<&'a str>,
}

struct State {
    papers: IndexMap<String, Sent>,
    room: u64,
    changes: u64,
    is_over: bool,
}

/// Everything that comes in through one door. It is only in memory until `take` has it.
pub(crate) struct Incoming {
    state: Mutex<State>,
    change: Condvar,
    take: Box<dyn Fn(Arrival) -> Result<(), String> + Send + Sync>,
}

impl Incoming {
    pub fn new(take: impl Fn(Arrival) -> Result<(), String> + Send + Sync + 'static) -> Self {
        Self {
            state: Mutex::new(State { papers: IndexMap::new(), room: MOST_BYTES, changes: 0, is_over: false }),
            change: Condvar::new(),
            take: Box::new(take),
        }
    }

    fn tell(&self, state: &mut State) {
        state.changes = state.changes.wrapping_add(1);
        self.change.notify_all();
    }

    /// Gives back the status for the phone, which only listens once it has sent everything.
    pub fn receive(&self, visit: &str, id: &str, name: String, size: Option<u64>, read: impl FnOnce(bool) -> io::Result<Vec<u8>>) -> io::Result<u16> {
        let mut state = lock(&self.state);
        // A phone that didn't hear that a photo has arrived sends it again.
        let known = state.papers.get(id).map(|paper| paper.safe.clone());
        // Without a size it might never end. page.js has the same limit and says so before it sends anything.
        let size = size.unwrap_or(u64::MAX);
        let refusal = if size > LARGEST as u64 {
            Some(413)
        } else if state.papers.len() >= MOST || size > state.room {
            Some(507)
        } else {
            None
        };
        let wanted = known.is_none() && refusal.is_none();
        if wanted {
            state.room -= size;
        }
        drop(state);
        let bytes = read(wanted);
        // The connection broke, so nobody hears this answer.
        if bytes.is_err() && wanted {
            lock(&self.state).room += size;
        }
        let bytes = bytes?;
        if let Some(safe) = known {
            return Ok(status(*safe.wait()));
        }
        if let Some(refusal) = refusal {
            return Ok(refusal);
        }

        // A picture or a PDF tells what it is right at the beginning.
        let kind = type_of(&bytes[..bytes.len().min(1100)], "");
        let mut state = lock(&self.state);
        if !taken(kind) {
            state.room += size;
            return Ok(415);
        }
        if let Some(other) = state.papers.get(id) {
            let safe = other.safe.clone();
            state.room += size;
            drop(state);
            return Ok(status(*safe.wait()));
        }
        // Other uploads can have filled the last place while the body was arriving.
        if state.papers.len() >= MOST {
            state.room += size;
            return Ok(507);
        }
        let safe = Arc::new(OnceLock::new());
        state.papers.insert(id.to_owned(), Sent { visit: visit.to_owned(), name: name.clone(), text: None, safe: safe.clone() });
        drop(state);

        let saved = (self.take)(Arrival { id: id.to_owned(), name, kind, bytes }).is_ok();
        let mut state = lock(&self.state);
        let _ = safe.set(saved);
        if saved {
            self.tell(&mut state);
        } else {
            // The owner can send it again.
            state.papers.shift_remove(id);
            state.room += size;
        }
        Ok(status(saved))
    }

    /// Waits a while if the phone knows everything already.
    pub fn news(&self, visit: &str, seen: &str) -> serde_json::Result<Vec<u8>> {
        let (state, _) = self
            .change
            .wait_timeout_while(lock(&self.state), PATIENCE, |s| !s.is_over && seen == s.changes.to_string())
            .unwrap_or_else(PoisonError::into_inner);
        let papers = state
            .papers
            .iter()
            .filter(|(_, p)| p.visit == visit && p.safe.get() == Some(&true))
            .map(|(id, p)| Paper { id, name: &p.name, text: p.text.as_deref() })
            .collect();
        serde_json::to_vec(&PhoneNews { seen: state.changes, is_over: state.is_over, papers })
    }

    pub fn say(&self, id: &str, text: &str) {
        let mut state = lock(&self.state);
        if let Some(paper) = state.papers.get_mut(id) {
            paper.text = Some(text.to_owned());
            self.tell(&mut state);
        }
    }

    /// Phones that wait for news hear that there won't be any more.
    pub fn end(&self) {
        let mut state = lock(&self.state);
        state.is_over = true;
        self.tell(&mut state);
    }
}

fn status(safe: bool) -> u16 {
    if safe { 200 } else { 500 }
}

#[test]
fn two_photos_cannot_both_take_the_last_place() {
    let incoming = Incoming::new(|_| Ok(()));
    let send = |id: &str| incoming.receive("visit", id, "scan.pdf".into(), Some(5), |_| Ok(b"%PDF-".to_vec())).unwrap();
    for n in 1..MOST {
        assert_eq!(send(&n.to_string()), 200);
    }
    let late = incoming
        .receive("visit", "late", "scan.pdf".into(), Some(5), |_| {
            assert_eq!(send("last"), 200);
            Ok(b"%PDF-".to_vec())
        })
        .unwrap();
    assert_eq!(late, 507);
    assert_eq!(send("last"), 200);
    assert_eq!(lock(&incoming.state).room, MOST_BYTES - 5 * MOST as u64);
}
