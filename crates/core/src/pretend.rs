use crate::{
    car::Standard,
    elm::Link,
    frames::{is_can, to_bytes, to_hex},
    js::{
        Date,
        num::{self, round, to_fixed},
        text,
    },
};
use serde::{Deserialize, Serialize};
use std::{
    cell::{Cell, RefCell},
    collections::{HashMap, VecDeque},
    future::{Future, poll_fn},
    pin::Pin,
    task::{Poll, Waker},
};
/// A car that exists only in memory, for the demo and the tests.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PretendCar {
    /// The adapter's number for the car's network: 6 is CAN with short addresses, 7 with long ones.
    pub protocol: String,
    pub standard: Standard,
    pub vin: String,
    pub software: Vec<String>,
    pub light: bool,
    pub codes: Lists,
    /// The self-tests as the car sends them: which it has, and which aren't finished.
    pub tests: [u8; 3],
    #[serde(skip_serializing_if = "Option::is_none")]
    pub freeze_frame: Option<Frozen>,
    /// At the plug, as the adapter measures it.
    pub volts: f64,
    pub values: Values,
}
#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct Lists {
    pub stored: Vec<String>,
    pub pending: Vec<String>,
    pub permanent: Vec<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Frozen {
    pub code: String,
    pub values: Values,
}
/// Live values by their number, in metric units: steady, or an average and how far it swings.
pub type Values = HashMap<u8, Value>;
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Value {
    Steady(f64),
    Swing(f64, f64),
}
fn byte(v: f64) -> Vec<u8> {
    vec![round(v) as u8]
}
fn word(v: f64) -> Vec<u8> {
    (round(v) as u16).to_be_bytes().to_vec()
}
fn encode(item: u8, v: f64) -> Option<Vec<u8>> {
    Some(match item {
        0x04 | 0x11 | 0x2e | 0x2f | 0x5b => byte(v * 255. / 100.),
        0x05 | 0x0f | 0x46 | 0x5c => byte(v + 40.),
        0x06 | 0x07 => byte(v * 1.28 + 128.),
        0x0b | 0x0d | 0x13 | 0x30 | 0x33 => byte(v),
        0x0c => word(v * 4.),
        0x0e => byte((v + 64.) * 2.),
        0x10 => word(v * 100.),
        0x14 => [byte(v * 200.), vec![0x80]].concat(),
        0x15 => [byte(v * 200.), vec![0xff]].concat(),
        0x1f | 0x21 | 0x31 => word(v),
        0x23 => word(v / 10.),
        0x34 => [word(v * 32768.), vec![0x80, 0]].concat(),
        0x3c => word((v + 40.) * 10.),
        0x42 => word(v * 1000.),
        0x44 => word(v * 32768.),
        0xa6 => [word((v * 10. / 65536.).floor()), word(v * 10. % 65536.)].concat(),
        _ => return None,
    })
}
struct Message {
    transmission: bool,
    data: Vec<u8>,
}
impl Message {
    fn engine(data: Vec<u8>) -> Self {
        Self { transmission: false, data }
    }
    fn transmission(data: Vec<u8>) -> Self {
        Self { transmission: true, data }
    }
}
type Wait = Box<dyn Fn(u64) -> Pin<Box<dyn Future<Output = ()>>>>;
pub struct PretendLink {
    car: PretendCar,
    delay: u64,
    wait: Option<Wait>,
    elapsed: Cell<i64>,
    open: Cell<bool>,
    state: RefCell<State>,
    pieces: RefCell<VecDeque<String>>,
    listener: Cell<Option<Waker>>,
}
struct State {
    echo: bool,
    newline: &'static str,
    chosen: String,
    searched: bool,
    turn: usize,
}
/// An adapter with a car on the other end. It behaves like the real thing where
/// that matters: it repeats what it is told until asked not to, sends its text
/// in small pieces, and splits long messages the way cars do.
pub fn pretend_link(car: PretendCar, delay: u64) -> PretendLink {
    PretendLink {
        car,
        delay,
        wait: None,
        elapsed: Cell::new(0),
        open: Cell::new(true),
        state: RefCell::new(State { echo: true, newline: "\r\n", chosen: "0".into(), searched: false, turn: 0 }),
        pieces: RefCell::default(),
        listener: Cell::default(),
    }
}
impl PretendLink {
    /// The page and the app lend the demo their timer. Without it time passes in memory.
    pub fn with_wait<F: Future<Output = ()> + 'static>(mut self, wait: impl Fn(u64) -> F + 'static) -> Self {
        self.wait = Some(Box::new(move |ms| Box::pin(wait(ms))));
        self
    }
    pub fn is_open(&self) -> bool {
        self.open.get()
    }
    fn reply(&self, state: &mut State, command: &str) -> Vec<String> {
        let car = &self.car;
        match command {
            "ATZ" => {
                state.echo = true;
                state.newline = "\r\n";
                state.chosen = "0".into();
                state.searched = false;
                return vec![String::new(), "ELM327 v1.5".into()];
            }
            "ATE0" => state.echo = false,
            "ATL0" => state.newline = "\r",
            "ATRV" => return vec![format!("{}V", to_fixed(car.volts, 1))],
            "ATDPN" => return vec![if state.chosen == "0" { format!("A{}", car.protocol) } else { state.chosen.clone() }],
            _ => {
                if let Some(chosen) = command.strip_prefix("ATSP") {
                    state.chosen = chosen.into();
                    state.searched = false
                }
            }
        }
        if command.starts_with("AT") {
            return vec!["OK".into()];
        }
        let messages = if state.chosen == "0" || state.chosen == car.protocol {
            let turn = state.turn;
            state.turn += 1;
            respond(car, command, turn)
        } else {
            vec![]
        };
        let mut lines: Vec<_> = messages.into_iter().flat_map(|m| to_lines(m, &car.protocol)).collect();
        if state.chosen != "0" || state.searched {
            return if lines.is_empty() { vec!["NO DATA".into()] } else { lines };
        }
        state.searched = !lines.is_empty();
        if !state.searched {
            lines.push("UNABLE TO CONNECT".into())
        }
        lines.insert(0, "SEARCHING...".into());
        lines
    }
}
impl Link for PretendLink {
    async fn write(&self, text: &str) -> Result<(), String> {
        if !self.open.get() {
            return Err("The pretend adapter is not connected.".into());
        }
        let command = text::trim(text);
        self.pieces.borrow_mut().clear();
        let answer = if command.is_empty() {
            ">".into()
        } else {
            let mut state = self.state.borrow_mut();
            let echo = if state.echo { text } else { "" };
            let lines = self.reply(&mut state, command);
            let newline = state.newline;
            format!("{echo}{}{newline}{newline}>", lines.join(newline))
        };
        if self.delay > 0 {
            self.wait(self.delay).await
        }
        *self.pieces.borrow_mut() = re!(r"[\s\S]{1,20}", "g").matches(&answer).into_iter().map(str::to_string).collect();
        if let Some(listener) = self.listener.take() {
            listener.wake();
        }
        Ok(())
    }
    async fn receive(&self) -> Option<String> {
        poll_fn(|cx| {
            if !self.open.get() {
                return Poll::Ready(None);
            }
            if let Some(piece) = self.pieces.borrow_mut().pop_front() {
                return Poll::Ready(Some(piece));
            }
            self.listener.set(Some(cx.waker().clone()));
            Poll::Pending
        })
        .await
    }
    async fn wait(&self, millis: u64) {
        if let Some(wait) = &self.wait { wait(millis).await } else { self.elapsed.set(self.elapsed.get().saturating_add(millis as i64)) }
    }
    fn now(&self) -> i64 {
        if self.wait.is_some() { Date::now().0 } else { self.elapsed.get() }
    }
    async fn close(&self) -> Result<(), String> {
        self.open.set(false);
        if let Some(listener) = self.listener.take() {
            listener.wake();
        }
        Ok(())
    }
}
fn respond(car: &PretendCar, question: &str, turn: usize) -> Vec<Message> {
    let bytes = to_bytes(question);
    let [service, second, third] = [0, 1, 2].map(|i| bytes.get(i).copied().unwrap_or_default());
    let engine = |data| vec![Message::engine(data)];
    let pairs = |codes: &[String]| codes.iter().flat_map(|code| to_bytes(&from_code(code))).collect::<Vec<_>>();
    if car.standard == Standard::Classic {
        let list = match service {
            3 => Some(&car.codes.stored),
            7 => Some(&car.codes.pending),
            10 => Some(&car.codes.permanent),
            _ => None,
        };
        if let Some(list) = list {
            if !is_can(&car.protocol) {
                return if list.is_empty() { vec![] } else { engine([vec![service + 0x40], pad(pairs(list), 6)].concat()) };
            }
            return vec![Message::engine([vec![service + 0x40, list.len() as u8], pairs(list)].concat()), Message::transmission(vec![service + 0x40, 0])];
        }
        if service == 1 {
            let Some(data) = (if second == 1 { Some(status(car)) } else { value(&car.values, second, turn) }) else { return vec![] };
            let mut messages = engine([vec![0x41, second], data].concat());
            if second == 0 {
                messages.push(Message::transmission(vec![0x41, 0, 0x80, 8, 0, 0]))
            }
            if second == 1 {
                messages.push(Message::transmission(vec![0x41, 1, 0, 4, 0, 0]))
            }
            return messages;
        }
        if service == 2
            && let Some(frame) = &car.freeze_frame
        {
            let data = if second == 2 { Some(pairs(std::slice::from_ref(&frame.code))) } else { value(&frame.values, second, 0) };
            return data.map_or_else(Vec::new, |d| engine([vec![0x42, second, 0], d].concat()));
        }
        if service == 9 {
            let (n, data) = match second {
                2 => (1, ascii(&car.vin)),
                4 => (car.software.len() as u8, software(car)),
                _ => return vec![],
            };
            if !is_can(&car.protocol) {
                return in_pieces(second, data);
            }
            return engine([vec![0x49, second, n], data].concat());
        }
        return vec![];
    }
    if service == 0x22 {
        let data = match (second, third) {
            (0xf4, _) => value(&car.values, third, turn),
            (0xf5, 1) => Some(status(car)),
            (0xf8, 2) => Some(ascii(&car.vin)),
            (0xf8, 4) => Some(software(car)),
            (0xf8, 0x10) => Some(vec![1]),
            _ => None,
        };
        return engine(data.map_or_else(|| vec![0x7f, 0x22, 0x31], |d| [vec![0x62, second, third], d].concat()));
    }
    if service == 0x19 && second == 0x55 {
        let mut data = vec![0x59, 0x55, 0x33, 0xff, 4];
        for code in &car.codes.permanent {
            data.extend(to_bytes(&from_code(code)));
            data.extend([0, 8]);
        }
        return engine(data);
    }
    if service == 0x19 {
        let asked = bytes.get(3).copied().unwrap_or_default();
        let codes = if asked == 8 { &car.codes.stored } else { &car.codes.pending };
        let mut data = vec![0x59, 0x42, 0x33, 0xff, 0xff, 4];
        for code in codes {
            data.push(0x20);
            data.extend(to_bytes(&from_code(code)));
            data.extend([0, asked]);
        }
        return engine(data);
    }
    // A car with only the newer standard doesn't react to the classic questions.
    vec![]
}
fn software(car: &PretendCar) -> Vec<u8> {
    car.software.iter().flat_map(|s| pad(ascii(s), 16)).collect()
}
fn status(car: &PretendCar) -> Vec<u8> {
    let mut data = vec![(u8::from(car.light) << 7).wrapping_add(car.codes.stored.len() as u8)];
    data.extend(car.tests);
    data
}
fn value(values: &Values, item: u8, turn: usize) -> Option<Vec<u8>> {
    if item.is_multiple_of(0x20) {
        let has = |offered: u16| offered == 1 || values.keys().any(|&k| u16::from(k) == offered || offered.is_multiple_of(0x20) && u16::from(k) > offered);
        if item > 0 && !has(item.into()) {
            return None;
        }
        return Some([0, 8, 16, 24].into_iter().map(|start| (0..8).filter(|bit| has(u16::from(item) + start + bit + 1)).map(|b| 0x80u8 >> b).sum()).collect());
    }
    let (average, swing) = match *values.get(&item)? {
        Value::Steady(n) => (n, 0.),
        Value::Swing(a, s) => (a, s),
    };
    encode(item, average + swing * num::sin(turn as f64 * 2.4))
}
fn to_lines(message: Message, protocol: &str) -> Vec<String> {
    let address = match (protocol, message.transmission) {
        ("1", false) => "48 6B 10",
        ("1", true) => "48 6B 18",
        ("6", false) => "7E8",
        ("6", true) => "7E9",
        ("7", false) => "18 DA F1 10",
        ("7", true) => "18 DA F1 1D",
        _ => "",
    };
    let line = |bytes: Vec<u8>| format!("{address} {}", bytes.into_iter().map(to_hex).collect::<Vec<_>>().join(" "));
    let mut data = message.data;
    if !is_can(protocol) {
        data.push(0);
        return vec![line(data)];
    }
    if data.len() <= 7 {
        data.insert(0, data.len() as u8);
        return vec![line(pad(data, 8))];
    }
    let mut lines = vec![line([vec![0x10 | (data.len() >> 8) as u8, data.len() as u8], data[..6].to_vec()].concat())];
    for (i, chunk) in data[6..].chunks(7).enumerate() {
        lines.push(line(pad([vec![0x20 | ((i + 1) & 15) as u8], chunk.to_vec()].concat(), 8)))
    }
    lines
}
/// Older cars send text in numbered pieces of four, filled up with zeros in front.
fn in_pieces(item: u8, text: Vec<u8>) -> Vec<Message> {
    let mut bytes = vec![0; (4 - text.len() % 4) % 4];
    bytes.extend(text);
    bytes.chunks(4).enumerate().map(|(i, d)| Message::engine([vec![0x49, item, (i + 1) as u8], d.to_vec()].concat())).collect()
}
fn ascii(text: &str) -> Vec<u8> {
    text.chars().map(|c| c.encode_utf16(&mut [0; 2])[0] as u8).collect()
}
fn pad(mut bytes: Vec<u8>, length: usize) -> Vec<u8> {
    bytes.resize(bytes.len().max(length), 0);
    bytes
}
/// P0171 as the two bytes 0171, C0123 as 4123.
fn from_code(code: &str) -> String {
    let area = "PCBU".find(code.chars().next().unwrap_or('P')).map_or(u32::MAX, |n| n as u32);
    let body = code.get(1..).unwrap_or_default();
    let digits = body.bytes().take_while(u8::is_ascii_hexdigit).count();
    let value = u32::from_str_radix(&body[..digits], 16).unwrap_or_default();
    format!("{:04X}", (area << 14) | value)
}
bridge! {}
