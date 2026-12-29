use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![tool(
        "change_paper",
        "Keep a paper or move it to another car",
        "Keeps a paper that needs no entry, such as a warranty or an old estimate, so that nobody is asked about it again. Or moves a paper to the car it is really about, with the entries that Glovebox or Claude made from it. What the old car also has from a list, or had before the paper, stays there. A paper that gets an entry doesn’t need this, because the tools that write entries take it in papers. Returns what changed, with the new keys.",
        Changes,
        &["paper"],
        json!({
        "paper": described(words(1000), "The key of the paper, or the name of a file in the inbox"),
        "car": described(json!({"type":"string"}), "The car it is about, by its name or a part of it. If the paper is with another car, it moves."),
        "kept": described(json!({"type":"boolean"}), "true: it needs no entry. false: it waits for one again."),
        "owner_confirmed": owner_confirmed()
        }),
    )]
}
