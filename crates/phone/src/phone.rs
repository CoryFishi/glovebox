use crate::{
    Arrival, home_addresses,
    http::{Answer, Request},
    lock, page,
    papers::Incoming,
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use glovebox_core::js::text;
use mio::{Events, Interest, Poll, Token, Waker, net::TcpListener};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    io::{self, BufReader},
    net::{IpAddr, Shutdown, SocketAddr, TcpStream},
    sync::{Arc, Condvar, Mutex, PoisonError},
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};
use subtle::ConstantTimeEq;

/// After this time without a new page or photo it closes. A page that is only open doesn't count.
const UNUSED: Duration = Duration::from_secs(15 * 60);
/// Nobody guesses the secret. This only ends the noise.
const WRONG_TRIES: usize = 50;
/// What is on its way when the door closes has so long to arrive.
const LAST_CALL: Duration = Duration::from_secs(3);
/// A phone that went out of reach doesn't say goodbye. One that waits for news is quiet for 25 seconds.
const QUIET: Duration = Duration::from_secs(40);
const MOST_CONNECTIONS: usize = 50;

pub struct Door {
    /// What the phone has to open, the most likely address first. It is only good until the door closes.
    pub addresses: Vec<String>,
    session: Arc<Session>,
    server: Mutex<Option<JoinHandle<()>>>,
}

struct Session {
    secret: [u8; 32],
    papers: Incoming,
    on_visit: Box<dyn Fn() + Send + Sync>,
    state: Mutex<State>,
    wake: Waker,
    finished: Condvar,
}

struct State {
    until: Instant,
    wrong_tries: usize,
    closing: bool,
    stopped_listening: bool,
    connections: HashMap<usize, Connection>,
}

struct Connection {
    socket: Arc<TcpStream>,
    busy: bool,
}

impl Door {
    /// Lets a phone in the same network send photos and PDFs, for as long as the owner has it open.
    /// The phone only hears that something arrived after take has put it away safely.
    pub fn open(
        take: impl Fn(Arrival) -> Result<(), String> + Send + Sync + 'static,
        on_visit: impl Fn() + Send + Sync + 'static,
        on_close: impl Fn() + Send + Sync + 'static,
        host: Option<IpAddr>,
    ) -> Result<Self, String> {
        let mut bytes = [0; 16];
        getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
        let secret = URL_SAFE_NO_PAD.encode(bytes);
        let hosts = match host {
            Some(address) => vec![address],
            None => home_addresses().into_iter().map(IpAddr::V4).collect(),
        };
        // One server for each address, so that no other network gets to see them. Leaves out an address that is gone by now.
        let poll = Poll::new().map_err(|e| e.to_string())?;
        let mut listeners = vec![];
        let mut addresses = vec![];
        for host in hosts {
            if let Some((listener, at)) = listen(host, &poll, Token(listeners.len())) {
                addresses.push(format!("http://{at}/{secret}/"));
                listeners.push(listener);
            }
        }
        if addresses.is_empty() {
            return Err("This computer isn’t in your home network right now. Connect it to the same Wi-Fi as your phone, then try again.".into());
        }
        let session = Arc::new(Session {
            secret: Sha256::digest(secret).into(),
            papers: Incoming::new(take),
            on_visit: Box::new(on_visit),
            state: Mutex::new(State { until: Instant::now() + UNUSED, wrong_tries: 0, closing: false, stopped_listening: false, connections: HashMap::new() }),
            wake: Waker::new(poll.registry(), Token(usize::MAX)).map_err(|e| e.to_string())?,
            finished: Condvar::new(),
        });
        let running = session.clone();
        let server = thread::Builder::new().name("phone".into()).spawn(move || running.serve(poll, listeners, on_close)).map_err(|e| e.to_string())?;
        Ok(Self { addresses, session, server: Mutex::new(Some(server)) })
    }

    /// Tells the phone what became of something it has sent: 'Oil and filter changed, March 14'.
    pub fn say(&self, id: &str, text: &str) {
        self.session.papers.say(id, text);
    }

    pub fn close(&self) {
        let mut server = lock(&self.server);
        if let Some(thread) = server.take() {
            lock(&self.session.state).closing = true;
            let _ = self.session.wake.wake();
            if thread.thread().id() != thread::current().id() {
                let _ = thread.join();
            }
        }
    }

    /// The next code needn't wait for the last photo on the old one. The old address must be gone, though.
    pub(crate) fn replace(self) {
        let mut state = lock(&self.session.state);
        state.closing = true;
        let _ = self.session.wake.wake();
        drop(self.session.finished.wait_while(state, |s| !s.stopped_listening).unwrap_or_else(PoisonError::into_inner));
        lock(&self.server).take();
    }

    /// Lets a test pass time without waiting for a quarter of an hour.
    #[doc(hidden)]
    pub fn advance(&self, by: Duration) -> bool {
        let mut state = lock(&self.session.state);
        state.until = state.until.checked_sub(by).unwrap_or_else(Instant::now);
        let _ = self.session.wake.wake();
        state.until <= Instant::now()
    }
}

impl Drop for Door {
    fn drop(&mut self) {
        self.close();
    }
}

fn listen(host: IpAddr, poll: &Poll, token: Token) -> Option<(TcpListener, SocketAddr)> {
    if host.is_unspecified() {
        return None;
    }
    for _ in 0..10 {
        // Browsers refuse some ports below this, and Windows keeps a few of the others for itself.
        let port = 20_000 + (getrandom::u32().ok()? % 40_000) as u16;
        let at = SocketAddr::new(host, port);
        if let Ok(mut listener) = TcpListener::bind(at)
            && poll.registry().register(&mut listener, token, Interest::READABLE).is_ok()
        {
            return Some((listener, at));
        }
    }
    None
}

impl Session {
    // One thread waits for a call on any of the addresses, for the owner to close it or for time to run out.
    fn serve(self: Arc<Self>, mut poll: Poll, listeners: Vec<TcpListener>, on_close: impl Fn()) {
        let mut events = Events::with_capacity(listeners.len() + 1);
        let mut next = 0usize;
        let by_itself = 'listen: loop {
            let wait = {
                let mut state = lock(&self.state);
                if state.closing {
                    break false;
                }
                if state.wrong_tries > WRONG_TRIES || Instant::now() >= state.until {
                    state.closing = true;
                    break true;
                }
                state.until.saturating_duration_since(Instant::now())
            };
            if let Err(error) = poll.poll(&mut events, Some(wait)) {
                if error.kind() == io::ErrorKind::Interrupted {
                    continue;
                }
                // A problem of the network mustn't end the whole app.
                lock(&self.state).closing = true;
                break true;
            }
            for event in &events {
                let Some(listener) = listeners.get(event.token().0) else { continue };
                while let Ok((socket, _)) = listener.accept() {
                    let state = lock(&self.state);
                    if state.closing || state.wrong_tries > WRONG_TRIES || Instant::now() >= state.until {
                        continue 'listen;
                    }
                    if state.connections.len() >= MOST_CONNECTIONS {
                        continue;
                    }
                    drop(state);
                    self.answer(next, socket.into());
                    next = next.wrapping_add(1);
                }
            }
        };
        drop(listeners);
        drop(poll);
        lock(&self.state).stopped_listening = true;
        self.finished.notify_all();
        self.papers.end();
        if by_itself {
            on_close();
        }
        let state = lock(&self.state);
        for connection in state.connections.values().filter(|c| !c.busy) {
            let _ = connection.socket.shutdown(Shutdown::Both);
        }
        let (state, _) = self.finished.wait_timeout_while(state, LAST_CALL, |s| !s.connections.is_empty()).unwrap_or_else(PoisonError::into_inner);
        for connection in state.connections.values() {
            let _ = connection.socket.shutdown(Shutdown::Both);
        }
    }

    fn answer(self: &Arc<Self>, id: usize, socket: TcpStream) {
        let socket = Arc::new(socket);
        lock(&self.state).connections.insert(id, Connection { socket: socket.clone(), busy: false });
        let session = self.clone();
        let worker = thread::Builder::new().name("phone call".into()).spawn(move || {
            // Not HTTP, such as a browser that tries https: first. The sooner it is over, the sooner that comes the right way.
            let _ = session.conversation(id, &socket);
            lock(&session.state).connections.remove(&id);
            session.finished.notify_all();
        });
        if worker.is_err() {
            lock(&self.state).connections.remove(&id);
        }
    }

    fn conversation(&self, id: usize, socket: &TcpStream) -> io::Result<()> {
        socket.set_nonblocking(false)?;
        socket.set_nodelay(true)?;
        socket.set_read_timeout(Some(QUIET))?;
        socket.set_write_timeout(Some(QUIET))?;
        let here = socket.local_addr()?.to_string();
        let mut input = BufReader::new(socket);
        loop {
            let request = Request::read(&mut input)?;
            socket.set_read_timeout(Some(QUIET))?;
            if let Some(call) = lock(&self.state).connections.get_mut(&id) {
                call.busy = true;
            }
            if request.missing_host {
                return Answer::empty(400).reply(socket, true);
            }
            if request.expectation_failed() {
                return Answer::empty(417).reply(socket, true);
            }
            let mut received = false;
            let answer = self.answer_to(&here, &request, |wanted| {
                // By the time the phone hears it can send the paper, there must be room for it.
                received = true;
                request.proceed(socket)?;
                request.body(&mut input, wanted)
            })?;
            if !received {
                request.proceed(socket)?;
            }
            // Every photo gets a connection of its own, because an iPhone can stumble over one that has been idle.
            let last = request.method != "GET" || request.last || lock(&self.state).closing;
            answer.reply(socket, last)?;
            if !last && !received {
                request.body(&mut input, false)?;
            }
            let mut state = lock(&self.state);
            if last || state.closing {
                return Ok(());
            }
            if let Some(call) = state.connections.get_mut(&id) {
                call.busy = false;
            }
            socket.set_read_timeout(Some(Duration::from_secs(6)))?;
        }
    }

    fn answer_to(&self, here: &str, request: &Request, read: impl FnOnce(bool) -> io::Result<Vec<u8>>) -> io::Result<Answer> {
        let mut url = request.url.split('?');
        let mut path = url.next().unwrap_or_default().split('/');
        let given = path.nth(1).unwrap_or_default();
        // Any other name would be a website that claims to live at this address.
        if request.host != here || !is_same(given, &self.secret) {
            // Browsers ask for these by themselves.
            if !given.starts_with("favicon") && !given.starts_with("apple-touch-icon") {
                let mut state = lock(&self.state);
                state.wrong_tries = state.wrong_tries.saturating_add(1);
                if state.wrong_tries > WRONG_TRIES {
                    let _ = self.wake.wake();
                }
            }
            return Ok(Answer::empty(404));
        }
        let what = path.next();
        let visit = path.next();
        let last = path.next().unwrap_or_default();
        let get = request.method == "GET";
        if get
            && what == Some("news")
            && let Some(visit) = visit.filter(|v| is_id(v))
        {
            return Ok(match self.papers.news(visit, last) {
                Ok(news) => Answer::ok("application/json", news),
                Err(_) => Answer::empty(500),
            });
        }
        if lock(&self.state).closing {
            return Ok(Answer::empty(410));
        }
        if get
            && visit.is_none()
            && let Some((kind, bytes)) = what.and_then(page::file)
        {
            if what == Some("") {
                (self.on_visit)();
                self.used();
            }
            return Ok(Answer::ok(kind, bytes));
        }
        let visit = visit.unwrap_or_default();
        if request.method != "POST" || what != Some("papers") || !is_id(visit) || !is_id(last) || request.origin != format!("http://{here}") {
            return Ok(Answer::empty(404));
        }
        self.used();
        let query = url.next().unwrap_or_default();
        let name = form_urlencoded::parse(query.as_bytes())
            .find(|(key, _)| key == "name")
            .map(|(_, name)| text::slice(&name, 0, Some(200)).to_owned())
            .filter(|name| !name.is_empty())
            .unwrap_or_else(|| "Photo".into());
        let result = self.papers.receive(visit, last, name, request.size, read);
        self.used();
        Ok(Answer::empty(result?))
    }

    fn used(&self) {
        lock(&self.state).until = Instant::now() + UNUSED;
    }
}

/// What the page has made up to tell its photos apart.
fn is_id(text: &str) -> bool {
    (8..=40).contains(&text.len()) && text.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

/// Takes the same time wherever the two differ.
fn is_same(given: &str, secret: &[u8; 32]) -> bool {
    let digest: [u8; 32] = Sha256::digest(given).into();
    digest.ct_eq(secret).into()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::Ipv4Addr,
    };

    #[test]
    fn a_new_code_does_not_have_to_wait_for_the_last_photo_on_the_old_one() {
        let door = Door::open(
            |arrival| {
                assert_eq!(arrival.bytes, b"%PDF-");
                Ok(())
            },
            || {},
            || {},
            Some(Ipv4Addr::LOCALHOST.into()),
        )
        .unwrap();
        let (host, path) = door.addresses[0].trim_start_matches("http://").split_once('/').unwrap();
        let address: SocketAddr = host.parse().unwrap();
        let mut socket = TcpStream::connect(address).unwrap();
        socket.set_read_timeout(Some(LAST_CALL)).unwrap();
        write!(
            socket,
            "POST /{path}papers/visitone/document1 HTTP/1.1\r\nHost: {host}\r\nOrigin: http://{host}\r\nContent-Length: 5\r\nExpect: 100-continue\r\n\r\n"
        )
        .unwrap();
        let go = b"HTTP/1.1 100 Continue\r\n\r\n";
        let mut reply = vec![0; go.len()];
        socket.read_exact(&mut reply).unwrap();
        assert_eq!(&reply, go);
        door.replace();
        socket.write_all(b"%PDF-").unwrap();
        let mut answer = String::new();
        socket.read_to_string(&mut answer).unwrap();
        assert!(answer.starts_with("HTTP/1.1 200 OK"));
        assert!(answer.contains("Connection: close"));
        assert!(TcpStream::connect(address).is_err());
    }
}
