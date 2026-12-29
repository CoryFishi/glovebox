//! Until `glovebox-phone` is there.

use glovebox_files::folder::RecordFolder;
use std::{net::IpAddr, sync::Arc};

pub struct Phone;
impl Phone {
    pub fn new(_: Arc<RecordFolder>, _: impl Fn() + Send + Sync + 'static, _: impl Fn() + Send + Sync + 'static, _: Option<IpAddr>) -> Self {
        Self
    }
    pub fn open(&self) -> Result<Vec<String>, String> {
        Err("Not yet.".into())
    }
    pub fn close(&self) {}
    pub fn say(&self, _: &str, _: &str) {}
    pub fn forget(&self, _: &str) {}
}
pub fn firewall() -> Option<String> {
    None
}
