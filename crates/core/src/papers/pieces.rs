//! What was read on a paper, as its record has it. A page can have hundreds of pieces and there can be hundreds of papers, so
//! each takes one short line: page, x, y, width and height in ten-thousandths of the page, how sure it is in percent, and
//! the words.

use crate::{
    js::{
        Num,
        num::{number, round},
        text,
    },
    records::{Piece, PieceOnPaper},
};
use serde::Deserialize;

pub fn packed(pieces: &[Piece]) -> Vec<String> {
    let share = |share: f64| Num(round(share * 10_000.0));
    pieces
        .iter()
        .map(|one| {
            format!(
                "{} {} {} {} {} {} {}",
                Num(one.page),
                share(one.x),
                share(one.y),
                share(one.width),
                share(one.height),
                Num(round(one.sure.unwrap_or(1.0) * 100.0)),
                one.text
            )
        })
        .collect()
}

/// `read` is the field of a paper.
pub fn pieces_of(read: Option<&[String]>) -> Vec<Piece> {
    let piece = |line: &String| {
        let found = re!(r"^((?:-?\d+ ){6})(.*)$", "s").exec(line)?;
        let numbers: Vec<f64> = found.get(1)?.trim_end().split(' ').map(number).collect();
        let [page, x, y, width, height, sure] = numbers[..] else { return None };
        Some(
            PieceOnPaper {
                page,
                x: x / 10_000.0,
                y: y / 10_000.0,
                width: width / 10_000.0,
                height: height / 10_000.0,
                sure: Some(sure / 100.0),
                text: found.or(2).into(),
            }
            .into(),
        )
    };
    read.unwrap_or_default().iter().filter_map(piece).collect()
}

/// How well it could be read, from 0 to 1. A long line counts for more than a short one.
pub fn clearness_of<'a>(pieces: impl IntoIterator<Item = (&'a str, Option<f64>)>) -> f64 {
    let (sum, length) = pieces.into_iter().fold((0.0, 0.0), |(sum, all), (words, sure)| {
        let length = text::len(words) as f64;
        (sum + length * sure.unwrap_or(1.0), all + length)
    });
    sum / f64::max(1.0, length)
}

/// All words of a paper, for a search and for Claude.
pub fn words_on(read: Option<&[String]>) -> String {
    pieces_of(read).iter().map(|piece| piece.text.as_str()).collect::<Vec<_>>().join("\n")
}

#[derive(Deserialize)]
struct Read {
    read: Option<Vec<String>>,
}
#[derive(Deserialize)]
struct Words {
    text: String,
    sure: Option<f64>,
}

bridge! {
    "packed" => |given| say(packed(&given.get::<Vec<_>>(0)?)),
    "piecesOf" => |given| say(pieces_of(given.get::<Read>(0)?.read.as_deref())),
    "clearnessOf" => |given| say(clearness_of(given.get::<Vec<Words>>(0)?.iter().map(|one| (one.text.as_str(), one.sure)))),
    "wordsOn" => |given| say(words_on(given.get::<Read>(0)?.read.as_deref())),
}
