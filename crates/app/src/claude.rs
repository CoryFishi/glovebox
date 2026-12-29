//! Claude Code answers in its own window, with the owner's own account. Glovebox only opens it.

use crate::system;
use glovebox_core::js::json;
use glovebox_files::{
    Done,
    files::{read_if_there, replace},
};
use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, utf8_percent_encode};
use serde::Serialize;
use serde_json::{Map, Value, json};
use std::path::{Path, PathBuf};

/// Windows takes no address over 2,081 characters, and the folder has to fit in too.
pub const LONGEST_QUESTION: usize = 400;

/// How Claude starts the connector.
#[derive(Serialize)]
pub struct Connector {
    pub command: String,
    pub args: Vec<String>,
    pub env: Map<String, Value>,
}

/// It lies next to the app.
pub fn connector(folder: &Path) -> Connector {
    let program = std::env::current_exe().unwrap_or_default().with_file_name(format!("glovebox-mcp{}", std::env::consts::EXE_SUFFIX));
    Connector { command: program.to_string_lossy().into(), args: vec![folder.to_string_lossy().into()], env: Map::new() }
}

fn settings_in(folder: &Path) -> PathBuf {
    folder.join(".claude").join("settings.local.json")
}

/// Claude Code listens to its addresses once somebody has used it in a terminal. It refuses folders on a network.
pub fn can_ask(folder: &Path) -> bool {
    system::has_claude() && !folder.to_string_lossy().starts_with(r"\\")
}

/// Whether the owner has let Claude Code use the connector. It only asks about that in a folder the owner trusts, so both
/// are settled then.
pub fn is_ready(folder: &Path) -> Done<bool> {
    Ok(read(&settings_in(folder))?.is_some_and(|(_, settings)| has_glovebox(&settings, "enabledMcpjsonServers")))
}

/// The question is only typed in. The owner sends it.
pub fn ask(question: &str, folder: &Path) -> Done<()> {
    introduce(folder)?;
    allow_to_ask(folder)?;
    system::open_address(&format!("claude-cli://open?q={}&cwd={}", encoded(question), encoded(&folder.to_string_lossy())))
        .map_err(|_| "Windows couldn’t open Claude Code. Open it yourself and try again.")?;
    Ok(())
}

/// What JavaScript's `encodeURIComponent` leaves as it is.
const PLAIN: &AsciiSet =
    &NON_ALPHANUMERIC.remove(b'-').remove(b'_').remove(b'.').remove(b'!').remove(b'~').remove(b'*').remove(b'\'').remove(b'(').remove(b')');
fn encoded(text: &str) -> String {
    utf8_percent_encode(text, PLAIN).to_string()
}

/// Claude Code finds the connector in this file and asks before it uses it, so nobody has to type a command.
fn introduce(folder: &Path) -> Done<()> {
    change(&folder.join(".mcp.json"), |settings| {
        let servers = settings.entry("mcpServers").or_insert_with(|| json!({}));
        if !servers.is_object() {
            *servers = json!({});
        }
        servers["glovebox"] = json!(connector(folder));
        true
    })
}

/// After a no, Claude Code never asks about the connector again. No is what it has marked, so that can be a slip, and
/// whoever presses "Ask Claude" wants the connector. The answer is still up to the owner.
fn allow_to_ask(folder: &Path) -> Done<()> {
    change(&settings_in(folder), |settings| {
        let is_refused = has_glovebox(settings, "disabledMcpjsonServers");
        if is_refused && let Some(Value::Array(refused)) = settings.get_mut("disabledMcpjsonServers") {
            refused.retain(|name| name != "glovebox");
        }
        is_refused
    })
}

fn has_glovebox(settings: &Map<String, Value>, list: &str) -> bool {
    settings.get(list).and_then(Value::as_array).is_some_and(|names| names.iter().any(|name| name == "glovebox"))
}

/// `how` says whether there is anything to write.
fn change(path: &Path, how: impl FnOnce(&mut Map<String, Value>) -> bool) -> Done<()> {
    // Somebody else's file, and Claude Code will say what is wrong with it.
    let Some((before, mut settings)) = read(path)? else { return Ok(()) };
    let is_changed = how(&mut settings);
    let after = format!("{}\n", json::pretty(&settings));
    if is_changed && after != before { replace(path, after.as_bytes()) } else { Ok(()) }
}

/// `None` if it can't be understood.
fn read(path: &Path) -> Done<Option<(String, Map<String, Value>)>> {
    let content: String = read_if_there(path)?.map_or_else(|| "{}".into(), |content| String::from_utf8_lossy(&content).into());
    Ok(serde_json::from_str(&content).ok().map(|settings| (content, settings)))
}
