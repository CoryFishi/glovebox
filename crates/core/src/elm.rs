use crate::{
    guard::assert_read_only,
    js::{Date, text},
};
use serde::{Deserialize, Serialize};
use std::{
    fmt,
    future::{Future, poll_fn},
    pin::pin,
    task::Poll,
};

/// A connection to an adapter: a real one over Bluetooth, or a pretend one.
/// Receives may be cancelled when time runs out. A new write starts a fresh
/// reply, discarding any late text that arrived between commands.
pub trait Link {
    fn write(&self, text: &str) -> impl Future<Output = Result<(), String>>;
    /// One piece of text, cut anywhere. None means the connection closed.
    fn receive(&self) -> impl Future<Output = Option<String>>;
    /// The same timer serves both as a deadline and as a pause between tries.
    fn wait(&self, millis: u64) -> impl Future<Output = ()>;
    fn now(&self) -> i64 {
        Date::now().0
    }
    fn close(&self) -> impl Future<Output = Result<(), String>>;
}
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Trouble {
    /// This device has no Bluetooth, or it is switched off.
    NoBluetooth,
    /// No connection to the adapter, or it dropped.
    Disconnected,
    /// The adapter is connected but doesn't reply.
    Silent,
    /// The adapter works, the car doesn't answer.
    NoCar,
    /// The chosen Bluetooth device isn't an adapter Glovebox can talk to.
    NotAnAdapter,
    Cancelled,
}
impl Trouble {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::NoBluetooth => "no-bluetooth",
            Self::Disconnected => "disconnected",
            Self::Silent => "silent",
            Self::NoCar => "no-car",
            Self::NotAnAdapter => "not-an-adapter",
            Self::Cancelled => "cancelled",
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarError {
    pub trouble: Trouble,
    pub message: String,
    /// The conversation up to the error, for a bug report.
    pub log: Vec<String>,
}
impl CarError {
    pub fn new(trouble: Trouble) -> Self {
        Self { trouble, message: trouble.as_str().into(), log: vec![] }
    }
    pub fn with_message(trouble: Trouble, message: String) -> Self {
        Self { message, ..Self::new(trouble) }
    }
}
impl fmt::Display for CarError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}
impl std::error::Error for CarError {}
const MAX_SILENCES: u8 = 3;
/// Speaks to an ELM327-style adapter, one command at a time.
pub struct Elm<'a, L: Link> {
    /// The conversation so far, for bug reports. Never contains a full VIN.
    pub log: Vec<String>,
    /// Set to stop logging, once the rest would only be repetition.
    pub quiet: bool,
    pub(crate) link: &'a L,
    pub(crate) cancelled: Option<&'a std::cell::Cell<bool>>,
    open: bool,
    silences: u8,
}
impl<'a, L: Link> Elm<'a, L> {
    pub fn new(link: &'a L) -> Self {
        Self { link, log: vec![], quiet: false, open: true, silences: 0, cancelled: None }
    }
    /// Sends one command and returns the lines of the reply. No reply gives an
    /// empty list, until it has happened three times in a row.
    pub async fn send(&mut self, command: &str) -> Result<Vec<String>, CarError> {
        self.send_with(command, 4000, false).await
    }
    pub async fn send_with(&mut self, command: &str, timeout: u64, hide: bool) -> Result<Vec<String>, CarError> {
        let reply = self.exchange(command, timeout, false).await?;
        if !self.quiet || reply.is_none() {
            self.log.push(format!("> {command}"))
        }
        let Some(reply) = reply else {
            self.log.push("< (no reply)".into());
            self.silences = self.silences.saturating_add(1);
            if self.silences >= MAX_SILENCES {
                return Err(CarError::new(Trouble::Silent));
            }
            // A space stops whatever the adapter is still busy with. A bare return
            // would make it repeat the last command.
            self.exchange(command, 1000, true).await?;
            return Ok(vec![]);
        };
        self.silences = 0;
        let lines: Vec<_> = re!(r"[\r\n]+")
            .split(&reply.replace('\0', ""))
            .into_iter()
            .map(|s| text::trim(s).to_uppercase())
            .filter(|s| !s.is_empty() && s != command)
            .collect();
        if hide {
            self.log.push("< (hidden: contains the VIN)".into())
        } else if !self.quiet {
            self.log.extend(lines.iter().map(|line| format!("< {line}")))
        }
        Ok(lines)
    }
    pub async fn close(&mut self) -> Result<(), CarError> {
        self.open = false;
        self.link.close().await.map_err(|e| CarError::with_message(Trouble::Disconnected, e))
    }
    async fn exchange(&mut self, command: &str, timeout: u64, interrupt: bool) -> Result<Option<String>, CarError> {
        assert_read_only(command).map_err(|e| CarError::with_message(Trouble::NotAnAdapter, e))?;
        if self.cancelled.is_some_and(std::cell::Cell::get) {
            return Err(CarError::new(Trouble::Cancelled));
        }
        if !self.open {
            return Err(CarError::new(Trouble::Disconnected));
        }
        let wire = if interrupt { " ".into() } else { format!("{command}\r") };
        let link = self.link;
        let mut deadline = pin!(link.wait(timeout));
        let mut write = pin!(link.write(&wire));
        let mut sent = false;
        let mut reply = pin!(async {
            let mut text = String::new();
            while let Some(piece) = link.receive().await {
                if let Some((last, _)) = piece.split_once('>') {
                    text.push_str(last);
                    return Ok(Some(text));
                }
                text.push_str(&piece);
            }
            self.open = false;
            Err(CarError::new(Trouble::Disconnected))
        });
        poll_fn(|cx| {
            // The first notification can arrive before the write is acknowledged.
            if !sent && let Poll::Ready(result) = write.as_mut().poll(cx) {
                sent = true;
                if let Err(message) = result {
                    self.log.push(format!("! {message}"));
                    return Poll::Ready(Err(CarError::new(Trouble::Disconnected)));
                }
            }
            if let Poll::Ready(answer) = reply.as_mut().poll(cx) {
                return Poll::Ready(answer);
            }
            deadline.as_mut().poll(cx).map(|()| Ok(None))
        })
        .await
    }
}
bridge! {}
