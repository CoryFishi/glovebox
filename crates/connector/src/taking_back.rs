use crate::inputs::{Effect::*, *};
use serde_json::{Value, json};

pub fn tools() -> Vec<Value> {
    vec![
        tool(
            "delete_entry",
            "Delete an entry or a paper",
            "Deletes an entry that Claude logged or that Glovebox filled in from a paper, because it is wrong or the owner doesn’t want it. To correct it, use change_entry instead. Its paper stays and waits for another entry, and a problem that it fixed is open again. The owner’s own entries can only be deleted in Glovebox. Also deletes a paper without an entry or a file in the inbox, but only if the owner says so or if there is another one just like it. Returns what was deleted.",
            Replaces,
            &["key"],
            json!({
            "car": car(),
            "key": described(words(1000), "The key of the entry or the paper, or the name of a file in the inbox")
            }),
        ),
        tool(
            "undo",
            "Take back a change",
            "Takes back the last call that wrote something with this key, together with everything else that call changed, such as a problem it closed or a paper it filed. Use it when the owner didn’t want it after all, also for what has no other way back: a cause ruled out, a problem closed, a to-do ticked off, a paper deleted or moved, a change to the care plan. Using it again takes back the call before that. It only reaches back to when this server was started, which is usually the beginning of this conversation.",
            Replaces,
            &["key"],
            json!({
            "key": described(words(1000), "The key from the answer of the call, such as “20261227T101112Z-work”, or “plan” for the care plan. For a file from the inbox, its name.")
            }),
        ),
    ]
}
