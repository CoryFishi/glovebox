/// Classic is the OBD-II of US cars since 1996. Newer is SAE J1979-2, also
/// called OBD on UDS, which takes its place from model year 2027 and is already
/// in some 2025 and 2026 cars.
pub use crate::records::Standard;
use crate::{
    elm::{CarError, Elm, Link, Trouble},
    frames::{Answer, is_can, parse_reply, to_hex},
};
use Standard::{Classic, Newer};
use indexmap::IndexMap;
use std::collections::HashSet;
const BUSY: u8 = 0x21;
const STILL_WORKING: u8 = 0x78;
const TRIES: usize = 3;
/// How many bytes at the start of an answer only repeat the question.
fn echo_length(service: &str) -> usize {
    match service {
        "01" | "09" | "19" => 2,
        "02" | "22" => 3,
        _ => 1,
    }
}
pub struct Car<'a, 'b, L: Link> {
    pub elm: &'a mut Elm<'b, L>,
    pub adapter: String,
    pub protocol: String,
    pub standard: Standard,
    /// The readings each computer says it can give.
    offers: IndexMap<String, HashSet<usize>>,
}
impl<'a, 'b, L: Link> Car<'a, 'b, L> {
    /// Wakes the adapter up. Doesn't touch the car yet.
    pub async fn open(elm: &'a mut Elm<'b, L>) -> Result<Self, CarError> {
        let mut hello = vec![];
        for _ in 0..2 {
            hello = elm.send_with("ATZ", 5000, false).await?;
            if !hello.is_empty() {
                break;
            }
        }
        if hello.is_empty() {
            return Err(CarError::new(Trouble::Silent));
        }
        for command in ["ATE0", "ATL0", "ATS1", "ATH1", "ATAT1"] {
            elm.send(command).await?;
        }
        let adapter = hello.iter().find(|s| re!(r"ELM|OBD|STN|V\d").test(s)).or_else(|| hello.last()).cloned().unwrap_or_else(|| "unknown".into());
        Ok(Self { elm, adapter, protocol: "0".into(), standard: Classic, offers: IndexMap::new() })
    }
    /// Finds out how to talk to the car. US cars since 2008 use CAN with short (6)
    /// or long (7) addresses, so those come first, in both standards. The adapter's
    /// own search only knows the classic question, so a car that speaks just the
    /// newer standard would never be found by it. It is still the way to find
    /// anything older.
    pub async fn find(&mut self) -> Result<(), CarError> {
        for protocol in ["6", "7"] {
            self.elm.send(&format!("ATSP{protocol}")).await?;
            self.protocol = protocol.into();
            for (standard, question) in [(Classic, "0100"), (Newer, "22F810"), (Newer, "22F400")] {
                self.standard = standard;
                if !self.ask_with(question, 8000, false).await?.is_empty() {
                    return self.list_offers().await;
                }
            }
        }
        self.standard = Classic;
        self.elm.send("ATSP0").await?;
        // The search can take a while. Until it is done the protocol is unknown, so
        // the answer itself can't be read yet.
        let found = self.elm.send_with("0100", 25_000, false).await?;
        if found.iter().any(|s| s.replace(' ', "").contains("4100")) {
            let number = self.elm.send("ATDPN").await?.into_iter().next().unwrap_or_default();
            self.protocol = re!(r"^A(?=.)").replace(&number, "").into_owned();
            return self.list_offers().await;
        }
        Err(CarError::new(Trouble::NoCar))
    }
    /// Asks one question and returns what each computer answered, without the
    /// bytes that repeat the question. Refusals and silence give no answer.
    pub async fn ask(&mut self, question: &str) -> Result<Vec<Answer>, CarError> {
        self.ask_with(question, 4000, false).await
    }
    pub async fn ask_with(&mut self, question: &str, timeout: u64, hide: bool) -> Result<Vec<Answer>, CarError> {
        let service = question.get(..2).unwrap_or_default();
        let length = echo_length(service);
        let echo = format!("{:02X}{}", u16::from_str_radix(service, 16).unwrap_or_default() + 0x40, question.get(2..length * 2).unwrap_or_default());
        let mut best = vec![];
        for _ in 0..TRIES {
            let reply = parse_reply(&self.elm.send_with(question, timeout, hide).await?, &self.protocol);
            let wait = reply.answers.iter().any(|a| matches!(a.data.as_slice(), [0x7f, _, BUSY | STILL_WORKING, ..]));
            let answers: Vec<_> = reply
                .answers
                .into_iter()
                .filter(|a| a.data.iter().take(length).copied().map(to_hex).collect::<String>() == echo)
                .map(|mut a| {
                    a.data.drain(..length.min(a.data.len()));
                    a
                })
                .collect();
            // While looking for the car, an error only means that this isn't the way in.
            if !reply.damaged && !wait || self.offers.is_empty() {
                return Ok(answers);
            }
            if answers.len() > best.len() {
                best = answers
            }
            self.elm.link.wait(250).await;
        }
        Ok(best)
    }
    /// The computer that gives the most readings, which is the engine's.
    pub fn engine(&self) -> &str {
        let (mut engine, mut most) = ("", 0);
        for (computer, pids) in &self.offers {
            if pids.len() > most {
                engine = computer;
                most = pids.len()
            }
        }
        engine
    }
    pub fn offers(&self, pid: u8) -> bool {
        self.offers.get(self.engine()).is_some_and(|p| p.contains(&usize::from(pid)))
    }
    /// One live value from the engine's computer, as raw bytes.
    pub async fn read(&mut self, pid: u8) -> Result<Option<Vec<u8>>, CarError> {
        let answers = self.ask(&self.question("01", "22F4", pid)).await?;
        Ok(answers.into_iter().find(|a| a.computer == self.engine()).map(|a| a.data))
    }
    /// The same value from every computer that has it.
    pub async fn read_all(&mut self, pid: u8) -> Result<Vec<Answer>, CarError> {
        // In the newer standard the status bytes (0101) moved to another block.
        self.ask(&self.question("01", if pid == 1 { "22F5" } else { "22F4" }, pid)).await
    }
    /// Car information such as the VIN (02) or software numbers (04).
    pub async fn info(&mut self, item: u8, hide: bool) -> Result<Vec<Answer>, CarError> {
        self.ask_with(&self.question("09", "22F8", item), 6000, hide).await
    }
    pub fn is_can(&self) -> bool {
        is_can(&self.protocol)
    }
    /// Leaves the adapter the way other apps expect to find it.
    pub async fn close(&mut self) -> Result<(), CarError> {
        // The connection may already be gone, and then there is nothing to tidy.
        let _ = self.elm.send_with("ATSP0", 1000, false).await;
        self.elm.close().await
    }
    fn question(&self, classic: &str, newer: &str, item: u8) -> String {
        format!("{}{}", if self.standard == Classic { classic } else { newer }, to_hex(item))
    }
    async fn list_offers(&mut self) -> Result<(), CarError> {
        for base in (0..=0xe0u8).step_by(0x20) {
            let mut more = false;
            for Answer { computer, data } in self.ask_with(&self.question("01", "22F4", base), 8000, false).await? {
                let pids = self.offers.entry(computer).or_default();
                for bit in 0..32 {
                    if data.get(bit >> 3).copied().unwrap_or_default() >> (7 - (bit & 7)) & 1 != 0 {
                        pids.insert(usize::from(base) + bit + 1);
                    }
                }
                more |= pids.contains(&(usize::from(base) + 0x20));
            }
            if !more {
                break;
            }
        }
        if self.engine().is_empty() {
            return Err(CarError::new(Trouble::NoCar));
        }
        Ok(())
    }
}
bridge! {}
