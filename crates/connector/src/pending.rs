use glovebox_core::{
    format::Units,
    js::Date,
    now::CarNow,
    papers::paper::About,
    records::{Entry, GloveboxRecord, Paper},
    same::Same,
};
use glovebox_files::Done;
use serde_json::Value;
pub fn about_for(_: &[GloveboxRecord], _: Units, _: &str, _: &str) -> Done<About> {
    Err("Missing core function papers/matters.about_for".into())
}
pub fn open_on(_: &Same<Paper>, _: &CarNow, _: &About, _: Date) -> Done<Vec<f64>> {
    Err("Missing core function papers/file-paper.open_on".into())
}
pub fn place_for(_: &Value, _: &[f64], _: &Same<Paper>, _: &CarNow, _: &About, _: Date) -> Done<f64> {
    Err("Missing core function papers/file-paper.place_for".into())
}
pub fn open_without(_: &[Entry], _: &[Entry], _: &CarNow) -> Done<Vec<Entry>> {
    Err("Missing core function papers/file-paper.open_without".into())
}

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
pub fn open_again(_: usize, _: &Same<Paper>, _: &CarNow, _: &About, _: Date) -> Done<Vec<f64>> {
    Err("Missing core function papers/file-paper.open_again".into())
}
pub fn all_places(_: &[f64], _: &[f64]) -> Done<Vec<f64>> {
    Err("Missing core function papers/file-paper.all_places".into())
}
