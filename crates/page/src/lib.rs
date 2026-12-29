//! The core for the page. `src/core/rust.ts` is the other side: it writes JSON into this memory, calls, and reads the answer.

mod live;

use glovebox_core::{
    bridge::{self, Given},
    js::json,
    same::kept,
};
use serde_json::Value;
use std::cell::RefCell;

#[cfg(target_arch = "wasm32")]
mod page {
    #[link(wasm_import_module = "page")]
    unsafe extern "C" {
        /// The core has given up and says why.
        pub fn failed(text: *const u8, length: usize);
        /// What a check-up wants to have done, see `live.rs`.
        pub fn tell(text: *const u8, length: usize);
    }
}

thread_local! {
    static QUESTION: RefCell<Vec<u8>> = const { RefCell::new(vec![]) };
    static ANSWER: RefCell<String> = const { RefCell::new(String::new()) };
}

#[unsafe(no_mangle)]
pub extern "C" fn start() {
    #[cfg(target_arch = "wasm32")]
    std::panic::set_hook(Box::new(|why| {
        let text = why.to_string();
        // SAFETY: the page only reads the text, and only during the call.
        unsafe { page::failed(text.as_ptr(), text.len()) }
    }));
}

/// Makes room for a question of so many bytes and says where it goes.
#[unsafe(no_mangle)]
pub extern "C" fn room(length: usize) -> *mut u8 {
    QUESTION.with_borrow_mut(|question| {
        question.clear();
        question.resize(length, 0);
        question.as_mut_ptr()
    })
}

/// The same for bytes that come with the next question.
#[unsafe(no_mangle)]
pub extern "C" fn hand(length: usize) -> *mut u8 {
    bridge::hand(length)
}

fn asked() -> Value {
    let question = QUESTION.take();
    serde_json::from_slice(&question).unwrap_or_else(|error| panic!("the page asks in JSON: {error}"))
}

/// Answers `[module, name, ...given]` and says how long the answer is. It begins with 'y', or with 'n' and what went wrong.
#[unsafe(no_mangle)]
pub extern "C" fn call() -> usize {
    bridge::forget_said();
    let Value::Array(mut all) = asked() else { panic!("a call is a list") };
    let given = all.split_off(2);
    let (module, name) = (all[0].as_str().unwrap_or_default(), all[1].as_str().unwrap_or_default());
    let answer = match if module == "live" { live::call(name, &mut Given::new(given)) } else { bridge::call(module, name, &mut Given::new(given)) } {
        Some(Ok(answer)) => format!("y{}", json::stringify(&answer)),
        Some(Err(why)) => format!("n{why}"),
        None => format!("n{module} has no {name}"),
    };
    bridge::forget_handed();
    let length = answer.len();
    ANSWER.set(answer);
    length
}
/// Where the last answer is.
#[unsafe(no_mangle)]
pub extern "C" fn answer() -> *const u8 {
    ANSWER.with_borrow(|answer| answer.as_ptr())
}

/// Keeps `[[number, record], …]`, so that from now on a number is enough.
#[unsafe(no_mangle)]
pub extern "C" fn keep() {
    let Value::Array(all) = asked() else { panic!("what is kept comes as a list") };
    for mut one in all {
        kept::put(one[0].as_u64().unwrap_or_default() as u32, one[1].take());
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn forget(number: u32) {
    kept::drop(number);
}
