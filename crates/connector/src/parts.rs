use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![
        tool(
            "get_parts",
            "Find the part that fits",
            "Tells which parts fit a car and where to get them. Without part, it returns the shopping list, what the jobs that are due take, everything that is known to fit, and what was put in last time. With part, it returns that one in full: what fits and who says so, what to check before paying, and for each store the address of its own search with the car filled in. Use it before you name any part number, because one from memory may be for another engine or year. Where nobody has written down what fits, say so as well. Glovebox knows no prices. If the owner wants to compare them, open those addresses if you can, and give each price with its store and the day you saw it. Where a store doesn’t let you in, give the owner its address instead. Paying is always up to them.",
            Looks,
            &[],
            json!({
            "car": car(),
            "part": described(words(200), "Only this part: its name, its number or whatever the owner calls it, such as “oil filter”")
            }),
        ),
        tool(
            "add_to_shopping_list",
            "Put a part on the shopping list",
            "Puts something to buy on the car’s shopping list, which the owner takes along to the store. Glovebox adds by itself what fits, if it knows that. Only for what the owner wants to buy. It is ticked off by the receipt for it, by log_work for the job it was bought for, or by finish_to_do. Returns the item and its key.",
            Adds,
            &["part"],
            json!({
            "car": car(),
            "part": described(words(100), "Its name as in get_parts, or what the owner calls it"),
            "fits": described(words(200), "What the store has to be asked for, such as “WIX 51040”, instead of what Glovebox would add. Only if the owner wants this one, or if get_parts doesn’t know what fits and you found it in a source you can name to them."),
            "job": described(job(), "The job it is for, if there is one")
            }),
        ),
    ]
}
