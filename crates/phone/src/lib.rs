mod address;
mod firewall;
mod http;
mod inbox;
mod page;
mod papers;
mod phone;

pub use address::{Card, home_addresses, pick_addresses, ways_out_in};
pub use firewall::{Firewall, firewall_for, read_rules};
pub use inbox::Phone;
pub use papers::Arrival;
pub use phone::Door;

use std::sync::{Mutex, MutexGuard, PoisonError};

fn lock<T>(value: &Mutex<T>) -> MutexGuard<'_, T> {
    value.lock().unwrap_or_else(PoisonError::into_inner)
}
