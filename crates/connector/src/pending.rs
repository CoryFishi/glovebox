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
