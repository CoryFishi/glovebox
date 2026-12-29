use glovebox_core::re;
use std::net::Ipv4Addr;

#[cfg(windows)]
mod windows;

/// One IPv4 address of a network card.
#[derive(Debug, serde::Deserialize)]
pub struct Card {
    pub name: String,
    pub address: Ipv4Addr,
    pub internal: bool,
    pub mac: String,
    pub netmask: Ipv4Addr,
}

/// Where a phone in the owner's home can reach this computer, the most likely address first. A computer has more than
/// that: for a VPN, for virtual machines, for WSL and Docker. No phone is behind those.
pub fn home_addresses() -> Vec<Ipv4Addr> {
    #[cfg(windows)]
    let (cards, ways) = windows::networks();
    // What Windows itself goes by. Empty on other systems.
    #[cfg(not(windows))]
    let (cards, ways) = (networks(), vec![]);
    pick_addresses(&cards, &ways)
}

/// This computer's own addresses from which a router leads on, the best way first. Windows translates its words, so only
/// the numbers count. A VPN says 'On-link' in the place of the router.
pub fn ways_out_in(table: &str) -> Vec<String> {
    let mut rows: Vec<_> = re!(r"^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+[\d.]+\s+([\d.]+)\s+(\d+)\s*$", "gm")
        .all(table)
        .map(|row| (row.or(2).parse::<f64>().unwrap_or_default(), row.or(1).to_owned()))
        .collect();
    rows.sort_by(|a, b| a.0.total_cmp(&b.0));
    rows.into_iter().map(|(_, address)| address).collect()
}

pub fn pick_addresses(networks: &[Card], ways_out: &[Ipv4Addr]) -> Vec<Ipv4Addr> {
    let mut real = vec![];
    let mut virtuals = vec![];
    let mut others = vec![];
    for card in networks {
        // Only those that nobody outside the home can reach. A tunnel has no card of its own, or a network with nobody else in it.
        if card.internal || !card.address.is_private() || re!(r"^[0:]+$").test(&card.mac) || card.netmask == Ipv4Addr::BROADCAST {
            continue;
        }
        // Network cards that exist only in software: Hyper-V with WSL and Docker, VMware, VirtualBox, Docker, and the VPNs
        // of OpenVPN, Cisco, GlobalProtect, Fortinet and Juniper.
        let virtual_card = re!(r"^(00:15:5d|00:50:56|00:0c:29|00:05:69|0a:00:27|08:00:27|02:42|00:ff|00:05:9a|02:50:41|00:09:0f|02:05:85)", "i")
            .test(&card.mac)
            || re!(r"vEthernet|WSL|VMware|VirtualBox|Docker|VPN|TAP|WireGuard|Tailscale|ZeroTier", "i").test(&card.name);
        if let Some(rank) = ways_out.iter().position(|&a| a == card.address) {
            let list = if virtual_card { &mut virtuals } else { &mut real };
            list.push((rank, card.address));
        } else if !virtual_card {
            others.push(card.address);
        }
    }
    // A phone's Wi-Fi ends at the router too. A virtual card only counts if it has taken the place of the real one, as for
    // virtual computers in the home network. Otherwise it could belong to a VPN, and nobody there should find the door.
    let mut with_router = if real.is_empty() { virtuals } else { real };
    with_router.sort_by_key(|&(rank, _)| rank);
    with_router.into_iter().map(|(_, address)| address).chain(others).collect()
}

fn mac(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect::<Vec<_>>().join(":")
}

#[cfg(unix)]
fn networks() -> Vec<Card> {
    use nix::{ifaddrs::getifaddrs, net::if_::InterfaceFlags as Flags};
    let Ok(all) = getifaddrs() else { return vec![] };
    let all: Vec<_> = all.collect();
    all.iter()
        .filter_map(|card| {
            if !card.flags.contains(Flags::IFF_UP | Flags::IFF_RUNNING) {
                return None;
            }
            let address = card.address?.as_sockaddr_in()?.ip();
            let netmask = card.netmask?.as_sockaddr_in()?.ip();
            let hardware = all
                .iter()
                .filter(|other| other.interface_name == card.interface_name)
                .find_map(|other| other.address?.as_link_addr()?.addr())
                .unwrap_or_default();
            Some(Card { name: card.interface_name.clone(), address, internal: card.flags.contains(Flags::IFF_LOOPBACK), mac: mac(&hardware), netmask })
        })
        .collect()
}
