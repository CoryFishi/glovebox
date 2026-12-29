//! A check-up from the page. The core asks and understands, the browser only carries the texts to the adapter and back. What
//! the core wants done goes to `tell`, and the page answers with `told` as soon as something has happened, but never in the
//! middle of a call.

use glovebox_core::{
    bridge::{Answer, Given, is_asked, say},
    checkup::{AbortSignal, CheckUpOptions, run_check_up},
    demo::demo_link,
    elm::Link,
    js::{Date, json},
    pretend::{PretendCar, PretendLink, pretend_link},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    cell::{Cell, RefCell},
    collections::{HashMap, VecDeque},
    future::{Future, poll_fn},
    pin::{Pin, pin},
    rc::Rc,
    task::{Context, Poll, Waker},
};

#[derive(Default)]
struct Page {
    run: u32,
    last: Cell<u32>,
    /// What came from the adapter and wasn't read yet.
    pieces: RefCell<VecDeque<String>>,
    is_closed: Cell<bool>,
    /// What the page was asked to do and has done, with what went wrong.
    done: RefCell<HashMap<u32, Option<String>>>,
    signal: AbortSignal,
}
struct Run {
    page: Rc<Page>,
    future: Pin<Box<dyn Future<Output = ()>>>,
}
thread_local! {
    static RUNS: RefCell<HashMap<u32, Run>> = RefCell::default();
    static ADAPTERS: RefCell<HashMap<u32, PretendLink>> = RefCell::default();
    static LAST: Cell<u32> = const { Cell::new(0) };
}

/// The page queues it. It doesn't call back before this call has come to its end.
fn tell(run: u32, what: &str, number: u32, value: impl Serialize) {
    let text = json::stringify(&json!([run, what, number, value]));
    #[cfg(target_arch = "wasm32")]
    // SAFETY: the page only reads the text, and only during the call.
    unsafe {
        crate::page::tell(text.as_ptr(), text.len());
    }
    #[cfg(not(target_arch = "wasm32"))]
    drop(text);
}

/// Something the page does. If it isn't wanted any more, the page hears of that too.
struct Doing<'a> {
    page: &'a Page,
    number: u32,
    is_done: bool,
}
impl Drop for Doing<'_> {
    fn drop(&mut self) {
        if !self.is_done {
            tell(self.page.run, "never mind", self.number, ());
        }
    }
}
impl Page {
    async fn doing(&self, what: &str, value: impl Serialize) -> Result<(), String> {
        let number = self.last.get() + 1;
        self.last.set(number);
        tell(self.run, what, number, value);
        let mut doing = Doing { page: self, number, is_done: false };
        let failure = poll_fn(|_| self.done.borrow_mut().remove(&number).map_or(Poll::Pending, Poll::Ready)).await;
        doing.is_done = true;
        failure.map_or(Ok(()), Err)
    }
}
impl Link for Page {
    async fn write(&self, text: &str) -> Result<(), String> {
        self.pieces.borrow_mut().clear();
        self.doing("write", text).await
    }
    async fn receive(&self) -> Option<String> {
        poll_fn(|_| match self.pieces.borrow_mut().pop_front() {
            Some(piece) => Poll::Ready(Some(piece)),
            None if self.is_closed.get() => Poll::Ready(None),
            None => Poll::Pending,
        })
        .await
    }
    async fn wait(&self, millis: u64) {
        let _ = self.doing("wait", millis).await;
    }
    async fn close(&self) -> Result<(), String> {
        self.doing("close", ()).await
    }
}

#[derive(Deserialize)]
struct Options {
    car: String,
    pretend: bool,
    at: Option<Date>,
    watch: Option<f64>,
}
fn begin(options: Options) -> u32 {
    let run = LAST.get() + 1;
    LAST.set(run);
    let page = Rc::new(Page { run, ..Page::default() });
    let future = Box::pin({
        let page = page.clone();
        async move {
            let mut on_progress = |stage, part| tell(run, "progress", 0, (stage, part));
            let options = CheckUpOptions {
                car: &options.car,
                pretend: options.pretend,
                on_progress: Some(&mut on_progress),
                signal: Some(&page.signal),
                at: options.at,
                watch: options.watch,
            };
            match run_check_up(&*page, options).await {
                Ok(check_up) => tell(run, "finished", 0, check_up),
                Err(error) => tell(run, "failed", 0, error),
            }
        }
    });
    go_on(Run { page, future });
    run
}
/// Goes as far as it can without the page.
fn go_on(mut run: Run) {
    if run.future.as_mut().poll(&mut Context::from_waker(Waker::noop())).is_pending() {
        RUNS.with_borrow_mut(|runs| runs.insert(run.page.run, run));
    }
}
fn told(run: u32, what: &str, number: u32, value: Option<String>) {
    // What comes after the end is of no interest.
    let Some(run) = RUNS.with_borrow_mut(|runs| runs.remove(&run)) else { return };
    match what {
        "text" => run.page.pieces.borrow_mut().extend(value),
        "closed" => run.page.is_closed.set(true),
        "stop" => run.page.signal.abort(),
        _ => drop(run.page.done.borrow_mut().insert(number, value)),
    }
    go_on(run);
}

fn adapter(link: PretendLink) -> u32 {
    let number = LAST.get() + 1;
    LAST.set(number);
    ADAPTERS.with_borrow_mut(|all| all.insert(number, link));
    number
}
/// What a pretend adapter says to that, in pieces. The page lets the time pass that this takes.
fn said_to(number: u32, text: &str) -> Result<Vec<String>, String> {
    ADAPTERS.with_borrow(|all| {
        let link = all.get(&number).ok_or("There is no such adapter.")?;
        let cx = &mut Context::from_waker(Waker::noop());
        if let Poll::Ready(result) = pin!(link.write(text)).poll(cx) {
            result?;
        }
        let mut pieces = vec![];
        while let Poll::Ready(Some(piece)) = pin!(link.receive()).poll(cx) {
            pieces.push(piece);
        }
        Ok(pieces)
    })
}

/// Like the ones of `glovebox_core::bridge`.
pub fn call(name: &str, given: &mut Given) -> Option<Answer> {
    const MODULE: &str = "glovebox_core::live";
    Some(match name {
        "begin" if const { is_asked(MODULE, "begin") } => given.get(0).and_then(|options| say(begin(options))),
        "told" if const { is_asked(MODULE, "begin") } => (|| {
            told(given.get(0)?, &given.get::<String>(1)?, given.get(2)?, given.get(3)?);
            Ok(Value::Null)
        })(),
        "pretend" if const { is_asked(MODULE, "pretend") } => given.get::<PretendCar>(0).and_then(|car| say(adapter(pretend_link(car, 0)))),
        "demo" if const { is_asked(MODULE, "demo") } => given.get::<String>(0).and_then(|id| say(adapter(demo_link(&id)?.with_wait(|_| async {})))),
        "saidTo" if const { is_asked(MODULE, "saidTo") } => (|| say(said_to(given.get(0)?, &given.get::<String>(1)?)?))(),
        "away" if const { is_asked(MODULE, "away") } => given.get::<u32>(0).map(|number| {
            ADAPTERS.with_borrow_mut(|all| all.remove(&number));
            Value::Null
        }),
        _ => return None,
    })
}
