use super::{Card, mac};
use std::{net::Ipv4Addr, ptr, slice};
use windows_sys::Win32::{
    Foundation::ERROR_BUFFER_OVERFLOW,
    Globalization::lstrlenW,
    NetworkManagement::{IpHelper::*, Ndis::IfOperStatusUp},
    Networking::WinSock::{AF_INET, SOCKADDR_IN},
};

pub(super) fn networks() -> (Vec<Card>, Vec<Ipv4Addr>) {
    let mut cards = vec![];
    let mut ways = vec![];
    let routes = routes();
    let mut size = 15_000u32;
    let mut buffer = Vec::<u64>::new();
    let flags = GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER;
    for _ in 0..3 {
        buffer.resize((size as usize).div_ceil(8), 0);
        let mut next = buffer.as_mut_ptr().cast();
        // SAFETY: the buffer is aligned for the linked lists and holds at least size bytes.
        match unsafe { GetAdaptersAddresses(AF_INET.into(), flags, ptr::null(), next, &mut size) } {
            ERROR_BUFFER_OVERFLOW => continue,
            0 => {}
            _ => break,
        }
        // SAFETY: both lists, the terminated names and the IPv4 socket addresses belong to the buffer above,
        // which stays in place until both walks are over.
        unsafe {
            while let Some(card) = next.as_ref() {
                next = card.Next;
                if card.OperStatus != IfOperStatusUp || card.FriendlyName.is_null() {
                    continue;
                }
                let name = String::from_utf16_lossy(slice::from_raw_parts(card.FriendlyName, lstrlenW(card.FriendlyName) as usize));
                let mut item = card.FirstUnicastAddress;
                let mut first = true;
                while let Some(ip) = item.as_ref() {
                    item = ip.Next;
                    let Some(socket) = ip.Address.lpSockaddr.cast::<SOCKADDR_IN>().as_ref() else { continue };
                    let address = Ipv4Addr::from(socket.sin_addr.S_un.S_addr.to_ne_bytes());
                    if first {
                        for &(index, metric) in &routes {
                            if index == card.Anonymous1.Anonymous.IfIndex {
                                ways.push((u64::from(metric) + u64::from(card.Ipv4Metric), address));
                            }
                        }
                        first = false;
                    }
                    cards.push(Card {
                        name: name.clone(),
                        address,
                        internal: card.IfType == IF_TYPE_SOFTWARE_LOOPBACK,
                        mac: mac(&card.PhysicalAddress[..6]),
                        netmask: Ipv4Addr::from_bits(u32::MAX.unbounded_shl(32 - u32::from(ip.OnLinkPrefixLength.min(32)))),
                    });
                }
            }
        }
        break;
    }
    ways.sort_by_key(|&(metric, _)| metric);
    (cards, ways.into_iter().map(|(_, address)| address).collect())
}

/// Only default routes with a router. A VPN can lead straight on, without one.
fn routes() -> Vec<(u32, u32)> {
    let mut table = ptr::null_mut();
    // SAFETY: Windows gives us NumEntries IPv4 rows and we free the table once, after copying out the numbers.
    unsafe {
        if GetIpForwardTable2(AF_INET, &mut table) != 0 || table.is_null() {
            return vec![];
        }
        // Table is declared as a one-row array. Keep a raw pointer into the full Windows allocation
        // rather than deriving the slice from a reference limited to that first row.
        let rows = slice::from_raw_parts((&raw const (*table).Table).cast::<MIB_IPFORWARD_ROW2>(), (*table).NumEntries as usize);
        let ways = rows
            .iter()
            .filter(|row| row.DestinationPrefix.PrefixLength == 0 && row.NextHop.Ipv4.sin_addr.S_un.S_addr != 0)
            .map(|row| (row.InterfaceIndex, row.Metric))
            .collect();
        FreeMibTable(table.cast());
        ways
    }
}
