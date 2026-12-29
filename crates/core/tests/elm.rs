use glovebox_core::{
    elm::{Elm, Link, Trouble},
    guard::is_read_only,
};
use pollster::block_on;
use std::{
    cell::{Cell, RefCell},
    collections::VecDeque,
    future::pending,
};
#[derive(Default)]
struct Wire {
    sent: RefCell<Vec<String>>,
    pieces: RefCell<VecDeque<String>>,
    waits: RefCell<Vec<u64>>,
    failed: Cell<bool>,
    unacknowledged: Cell<bool>,
}
impl Link for Wire {
    async fn write(&self, text: &str) -> Result<(), String> {
        self.sent.borrow_mut().push(text.into());
        if self.unacknowledged.get() {
            pending::<()>().await;
        }
        if self.failed.get() {
            return Err("unplugged".into());
        }
        Ok(())
    }
    async fn receive(&self) -> Option<String> {
        let piece = self.pieces.borrow_mut().pop_front();
        if piece.is_none() {
            pending::<()>().await
        }
        piece
    }
    async fn wait(&self, ms: u64) {
        self.waits.borrow_mut().push(ms)
    }
    async fn close(&self) -> Result<(), String> {
        Ok(())
    }
}
#[test]
fn reply_before_write_acknowledgement() {
    let wire = Wire::default();
    wire.unacknowledged.set(true);
    wire.pieces.borrow_mut().push_back("OK\r>".into());
    assert_eq!(block_on(Elm::new(&wire).send("ATH1")).unwrap(), ["OK"]);
    assert!(wire.waits.borrow().is_empty());
}
#[test]
fn refused_commands_never_reach_the_adapter() {
    let wire = Wire::default();
    let mut elm = Elm::new(&wire);
    for command in [
        "04",
        "14FFFFFF",
        "0800",
        "1003",
        "1101",
        "2701",
        "2EF190",
        "2F1234",
        "3101FF00",
        "3400",
        "3E00",
        "8501",
        "ATMA",
        "ATSH7E0",
        "ATPP2CSV01",
        "ATPP2CON",
        "AT@3ABC",
        "ATBRD10",
        "ATLP",
        "ATCAF0",
        "STP33",
        "STPX",
        "03\r04",
        "010C\n04",
        "03 04",
        "0104 ",
        "",
        " ",
        "01",
        "010",
        "010C0",
        "2204",
    ] {
        assert!(!is_read_only(command));
        assert!(block_on(elm.send(command)).unwrap_err().message.contains("only reads"));
    }
    assert!(wire.sent.borrow().is_empty());
    for command in ["ATZ", "ATSP6", "0100", "010C", "020200", "03", "07", "0A", "0902", "22F40C", "22F501", "22F802", "19423308FF", "1942330402", "195533"] {
        assert!(is_read_only(command))
    }
}
#[test]
fn silence_interrupts_and_a_reply_resets_the_count() {
    let wire = Wire::default();
    let mut elm = Elm::new(&wire);
    assert!(block_on(elm.send("03")).unwrap().is_empty());
    wire.pieces.borrow_mut().extend("03\r\n \0ok \r\n>ignored".chars().map(|c| c.to_string()));
    assert_eq!(block_on(elm.send("03")).unwrap(), ["OK"]);
    for _ in 0..2 {
        assert!(block_on(elm.send("03")).unwrap().is_empty())
    }
    assert_eq!(block_on(elm.send("03")).unwrap_err().trouble, Trouble::Silent);
    assert_eq!(*wire.waits.borrow(), [4000, 1000, 4000, 1000, 4000, 1000, 4000]);
    assert_eq!(*wire.sent.borrow(), ["03\r", " ", "03\r", "03\r", " ", "03\r", " ", "03\r"]);
}
#[test]
fn failed_write_is_logged() {
    let wire = Wire::default();
    wire.failed.set(true);
    let mut elm = Elm::new(&wire);
    assert_eq!(block_on(elm.send("ATZ")).unwrap_err().trouble, Trouble::Disconnected);
    assert_eq!(elm.log, ["! unplugged"]);
}
