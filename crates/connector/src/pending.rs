use glovebox_core::{
    now::CarNow,
    papers::paper::About,
    records::{Entry, Paper},
    same::Same,
};
use glovebox_files::Done;
use serde_json::Value;
use std::collections::HashMap;
pub struct Along {
    pub papers: Vec<Same<Paper>>,
    pub entries: Vec<Entry>,
    pub left: Vec<Entry>,
}
pub struct Stays {
    pub entry: Entry,
    pub changes: Value,
}
pub fn going_along(_: &Same<Paper>, _: &CarNow) -> Done<Along> {
    Err("Missing core function papers/moving.going_along".into())
}
pub fn open_there(_: &Along, _: &CarNow, _: &About) -> Done<HashMap<String, Vec<f64>>> {
    Err("Missing core function papers/moving.open_there".into())
}
pub fn left_behind(_: &Along, _: &CarNow, _: &About) -> Done<Vec<Stays>> {
    Err("Missing core function papers/moving.left_behind".into())
}
pub fn work_lost(_: &Along, _: &[Stays]) -> Done<Vec<Entry>> {
    Err("Missing core function papers/moving.work_lost".into())
}
pub fn open_without_its(_: &Entry, _: &CarNow, _: &About) -> Done<HashMap<String, Vec<f64>>> {
    Err("Missing core function papers/moving.open_without_its".into())
}
