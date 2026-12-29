use crate::{Arrival, Door, lock};
use glovebox_core::re;
use glovebox_files::{folder::RecordFolder, inbox::add_to};
use std::{
    collections::HashMap,
    net::IpAddr,
    sync::{Arc, Mutex},
};

/// Lets the owner's phone put photos into the Inbox, for as long as the page shows the code.
pub struct Phone {
    folder: Arc<RecordFolder>,
    on_visit: Arc<dyn Fn() + Send + Sync>,
    on_close: Arc<dyn Fn() + Send + Sync>,
    host: Option<IpAddr>,
    door: Mutex<Option<Door>>,
    /// What came from a phone and is still in the Inbox, with the ids for say. The same photo can have been sent twice.
    sent: Arc<Mutex<HashMap<String, Vec<String>>>>,
}

impl Phone {
    pub fn new(
        folder: Arc<RecordFolder>,
        on_visit: impl Fn() + Send + Sync + 'static,
        on_close: impl Fn() + Send + Sync + 'static,
        host: Option<IpAddr>,
    ) -> Self {
        Self { folder, on_visit: Arc::new(on_visit), on_close: Arc::new(on_close), host, door: Mutex::new(None), sent: Arc::default() }
    }

    /// Gives back the addresses for the code, the most likely one first. A code from before is no longer good.
    pub fn open(&self) -> Result<Vec<String>, String> {
        let mut door = lock(&self.door);
        if let Some(last) = door.take() {
            last.replace();
        }
        let (folder, sent) = (self.folder.clone(), self.sent.clone());
        // The owner could be moving the folder somewhere else, so this waits for its turn.
        let take = move |Arrival { id, name, kind, bytes }: Arrival| {
            folder.in_turn(|_| {
                // With another ending the Inbox could take it for something that is only passing through, such as a .tmp file.
                let whole = if re!(r"\.(jpe?g|png|webp|gif|bmp|avif|pdf)$", "i").test(&name) {
                    name
                } else {
                    format!("{name}.{}", kind.rsplit('/').next().unwrap_or_default())
                };
                // Not with put of the Inbox, which takes it for a copy. Phones don't keep a photo that was taken on a page.
                let given = add_to(&folder.inbox(), &whole, &bytes).map_err(|e| e.to_string())?;
                lock(&sent).entry(given).or_default().push(id);
                Ok(())
            })
        };
        let (visit, close) = (self.on_visit.clone(), self.on_close.clone());
        let open = Door::open(take, move || visit(), move || close(), self.host)?;
        let addresses = open.addresses.clone();
        *door = Some(open);
        Ok(addresses)
    }

    pub fn close(&self) {
        drop(lock(&self.door).take());
    }

    /// Tells the phone what became of a paper in the Inbox. If it didn't come from a phone, nothing happens.
    pub fn say(&self, name: &str, text: &str) {
        if let Some(door) = lock(&self.door).as_ref()
            && let Some(ids) = lock(&self.sent).get(name)
        {
            for id in ids {
                door.say(id, text);
            }
        }
    }

    /// It isn't in the Inbox any more, and the next one can have the same name.
    pub fn forget(&self, name: &str) {
        lock(&self.sent).remove(name);
    }
}
