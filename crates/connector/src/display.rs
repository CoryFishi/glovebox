//! What the car's own display shows when it asks for service.
use crate::answers::unique;
use glovebox_core::{for_claude::quoted, js::text, models::Model, re, words::lower};
use glovebox_files::Done;
fn words_in(shown: &str) -> Vec<String> {
    re!(r"[^a-z0-9]+").split(&shown.to_lowercase()).into_iter().filter(|s| !s.is_empty()).map(str::to_owned).collect()
}
/// Without a model, its own words have to do, as in the app.
pub fn codes_shown(shows: &[String], model: Option<&Model>) -> Done<Vec<String>> {
    let Some(model) = model else {
        let shown = shows.join(", ");
        if text::len(&shown) > 80 {
            return Err("Give only what the display shows, in at most 80 characters.".into());
        }
        return Ok(vec![shown]);
    };
    let codes = model.display.codes;
    let ids_of = |shown: &str| {
        if let Some(c) = codes.iter().find(|c| [c.id, c.name].iter().any(|s| s.to_lowercase() == text::trim(shown).to_lowercase())) {
            return vec![c.id.to_owned()];
        }
        // All of its words, or the check engine light would pass for "Change engine oil".
        let words = words_in(shown);
        if let Some(c) = codes.iter().find(|c| text::len(c.name) > 2 && words_in(c.name).iter().all(|word| words.contains(word))) {
            return vec![c.id.to_owned()];
        }
        let letters = re!(r"[^A-Z0-9]", "g").replace(&shown.to_uppercase(), "").chars().map(|l| l.to_string()).collect::<Vec<_>>();
        if letters.iter().all(|l| codes.iter().any(|c| c.id == l)) { letters } else { vec![] }
    };
    let unknown = shows.iter().filter(|s| ids_of(s).is_empty()).map(|s| quoted(s)).collect::<Vec<_>>();
    if !unknown.is_empty() {
        let known = codes.iter().map(|c| format!("“{}” ({})", c.name, re!(r"\.$").replace(&lower(c.means), ""))).collect::<Vec<_>>();
        return Err(format!("When this car asks for service, it doesn’t show {}. It can show {}. Ask the owner what it says exactly. A warning light is a problem, and log_problem takes it.",unknown.join(" or "),known.join(", ")).into());
    }
    Ok(unique(shows.iter().flat_map(|s| ids_of(s))))
}
