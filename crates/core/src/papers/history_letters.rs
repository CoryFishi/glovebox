//! A web page that was printed to a file can look right and still say something else, because its font has one sign for two letters.
use super::visit_lines::Line;

/// 'instal ed': 'll' became an 'l' and a blank. Every report says 'following' and 'usually' somewhere.
static TORN: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:fol ow|usual y|typical y|(?:re)?(?:fil|instal) (?:s|ed|er|ing|ation)\b)", "i"));
static IN_WORDS: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"(?<=[a-z]l) (?=(?:ed|e|e?s|y|ing|ers?|eys?|oys?|isions?|ations?|ators?|ow\w*)\b)", "gi"));
/// 'Nitrogen fil tires' also stands in reports whose letters are fine.
static AT_END: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:(?:re)?fil|(?:re)?instal)(?= |$)", "gi"));
/// Every word of a name begins with a capital letter, so what doesn't is the end of one: 'Val ey Auto Repair'
static IN_NAMES: std::sync::LazyLock<crate::js::Re> =
    std::sync::LazyLock::new(|| crate::js::Re::new(r"(?<=[a-z]l) (?=[a-z])(?!(?:of|and|the|at|in|on|by|for|to|with|or|de|la|du)\b)", "gi"));
/// 'Oil and alter changed', 'Brake euid eushed': 'fi' became an 'a', and 'fl' an 'e'.
static LOST: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| crate::js::Re::new(r"\b(?:veriaed|qualiaed|deanes|arst owner)\b", "i"));
static LOST_FI: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\ba(?=lters?\b|llers?\b|elds?\b|rst\b|xed\b|tt(?:ed|ings?)\b|nal drive\b|nish)|(?<=\bre)a(?=ll(?:ed|s)?\b|nish)|(?<=[a-z])a(?=ed\b|eld\b)|(?<=i)a(?=cat)|(?<=\bcon)a(?=rm|gur)",
        "g",
    )
});
static LOST_FL: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(r"\be(?=uids?\b|ush|at tires?\b|eet\b|ood|oor|ex|ow\b|ange|asher|ywheel)|(?<=\b(?:in|de|re|air))e(?=at(?:ed?|ion|or)\b|ect|ow)", "g")
});
#[derive(Clone, Copy)]
pub struct Letters {
    torn: bool,
    lost: bool,
}
/// Puts the letters back, in sentences and in names.
pub fn letters_of(lines: &[Line]) -> Letters {
    let has = |sign: &crate::js::Re| lines.iter().any(|l| sign.test(&l.text));
    Letters { torn: has(&TORN), lost: has(&LOST) }
}
impl Letters {
    pub fn said(&self, text: &str) -> String {
        let text = if self.torn { IN_WORDS.replace(text, "l") } else { text.into() };
        let joined = AT_END.replace(&text, "$&l");
        if self.lost { LOST_FL.replace(&LOST_FI.replace(&joined, "fi"), "fl").into_owned() } else { joined.into_owned() }
    }
    pub fn named(&self, text: &str) -> String {
        let said = self.said(text);
        if self.torn { IN_NAMES.replace(&said, "l").into_owned() } else { said }
    }
}
bridge! {}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::papers::visit_lines::LineOnPaper;
    #[test]
    fn only_restores_letters_when_the_page_shows_the_fault() {
        let line = LineOnPaper { text: "Fol owing veriaed".into(), ..Default::default() }.into();
        let letters = letters_of(&[line]);
        assert_eq!(letters.said("Oil and alter changed, brake euid eushed"), "Oil and filter changed, brake fluid flushed");
        assert_eq!(letters.named("Val ey Auto Repair"), "Valley Auto Repair");
        assert_eq!(letters_of(&[]).said("Oil and alter changed"), "Oil and alter changed");
        assert_eq!(letters_of(&[]).said("Nitrogen fil tires"), "Nitrogen fill tires");
    }
}
