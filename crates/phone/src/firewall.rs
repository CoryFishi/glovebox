use glovebox_core::js::text::trim;
use serde::Serialize;
use std::path::Path;

/// What Windows Firewall does when a phone calls: it asks the owner first, lets it in, lets it in only where the network
/// counts as private, or keeps it out without a word.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Firewall {
    Asks,
    Open,
    #[serde(rename = "private only")]
    PrivateOnly,
    Closed,
}

/// Reading the rules takes no administrator. None if that didn't work, or if this isn't Windows.
#[cfg(windows)]
pub fn firewall_for(program: &Path) -> Option<Firewall> {
    const RULES: &str = r"SYSTEM\CurrentControlSet\Services\SharedAccess\Parameters\FirewallPolicy\FirewallRules";
    let key = windows_registry::LOCAL_MACHINE.open(RULES).ok()?;
    let rules = key.values().ok()?.filter_map(|(_, value)| String::try_from(value).ok());
    Some(check(rules, program.to_str()?))
}

#[cfg(not(windows))]
pub fn firewall_for(_: &Path) -> Option<Firewall> {
    None
}

/// Each rule is a line such as 'v2.33|Action=Allow|Active=TRUE|Dir=In|Protocol=6|Profile=Private|App=C:\…\Glovebox.exe|…'.
pub fn read_rules(text: &str, program: &str) -> Firewall {
    check(text.lines(), program)
}

fn check(rules: impl Iterator<Item = impl AsRef<str>>, program: &str) -> Firewall {
    let app = format!("app={}", program.to_lowercase());
    let mut found = false;
    let (mut public, mut private) = (Profile::default(), Profile::default());
    for rule in rules {
        let lower = rule.as_ref().to_lowercase();
        if !lower.contains(&app) {
            continue;
        }
        let parts: Vec<_> = lower.split('|').map(trim).collect();
        // 6 is TCP. A rule without a protocol is for all of them.
        if !parts.contains(&"active=true")
            || !parts.contains(&"dir=in")
            || !parts.contains(&app.as_str())
            || (!parts.contains(&"protocol=6") && parts.iter().any(|p| p.starts_with("protocol=")))
        {
            continue;
        }
        found = true;
        // A rule that names no kind of network is for all of them.
        let all = !parts.iter().any(|p| p.starts_with("profile="));
        for (name, profile) in [("profile=private", &mut private), ("profile=public", &mut public)] {
            if all || parts.contains(&name) {
                profile.allow |= parts.contains(&"action=allow");
                profile.block |= parts.contains(&"action=block");
            }
        }
    }
    if !found {
        Firewall::Asks
    } else if public.open() {
        Firewall::Open
    } else if private.open() {
        Firewall::PrivateOnly
    } else {
        Firewall::Closed
    }
}

#[derive(Default)]
struct Profile {
    allow: bool,
    block: bool,
}

impl Profile {
    // One that blocks wins over one that allows.
    fn open(&self) -> bool {
        self.allow && !self.block
    }
}
