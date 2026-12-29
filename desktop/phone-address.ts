import { execFile } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

/**
 * Where a phone in the owner's home can reach this computer, the most likely address first. A computer has more than
 * that: for a VPN, for virtual machines, for WSL and Docker. No phone is behind those.
 */
export async function homeAddresses(): Promise<string[]> {
  return pickAddresses(networkInterfaces(), waysOutIn(await routes()));
}

/** What Windows itself goes by. Empty on other systems. */
async function routes(): Promise<string> {
  const program = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'ROUTE.EXE');
  return promisify(execFile)(program, ['print', '-4'], { windowsHide: true, timeout: 3000 }).then(({ stdout }) => stdout, () => '');
}

/**
 * This computer's own addresses from which a router leads on, the best way first. Windows translates its words, so only
 * the numbers count. A VPN says 'On-link' in the place of the router.
 */
export function waysOutIn(table: string): string[] {
  const rows = [...table.matchAll(/^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+[\d.]+\s+([\d.]+)\s+(\d+)\s*$/gm)];
  return rows.sort(([, , a], [, , b]) => Number(a) - Number(b)).map(([, address]) => address!);
}

/** Only those that nobody outside the home can reach. */
const isPrivate = (address: string): boolean => /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(address);

/** Network cards that exist only in software: Hyper-V with WSL and Docker, VMware, VirtualBox, Docker, and the VPNs of OpenVPN, Cisco, GlobalProtect, Fortinet and Juniper. */
const VIRTUAL_CARD = /^(00:15:5d|00:50:56|00:0c:29|00:05:69|0a:00:27|08:00:27|02:42|00:ff|00:05:9a|02:50:41|00:09:0f|02:05:85)/i;
const VIRTUAL_NAME = /vEthernet|WSL|VMware|VirtualBox|Docker|VPN|TAP|WireGuard|Tailscale|ZeroTier/i;

export function pickAddresses(networks: ReturnType<typeof networkInterfaces>, waysOut: readonly string[]): string[] {
  const cards = Object.entries(networks).flatMap(([name, all = []]) =>
    all
      // A tunnel has no card of its own, or a network with nobody else in it.
      .filter(({ family, internal, address, mac, netmask }) => family === 'IPv4' && !internal && isPrivate(address) && !/^[0:]+$/.test(mac) && netmask !== '255.255.255.255')
      .map(({ address, mac }) => ({ address, isVirtual: VIRTUAL_CARD.test(mac) || VIRTUAL_NAME.test(name) })),
  );
  const leadsOut = ({ address }: { address: string }) => waysOut.includes(address);
  const real = cards.filter(({ isVirtual }) => !isVirtual);
  // A phone's Wi-Fi ends at the router too. A virtual card only counts if it has taken the place of the real one, as for
  // virtual computers in the home network. Otherwise it could belong to a VPN, and nobody there should find the door.
  const withRouter = real.some(leadsOut) ? real.filter(leadsOut) : cards.filter(leadsOut);
  withRouter.sort((a, b) => waysOut.indexOf(a.address) - waysOut.indexOf(b.address));
  return [...withRouter, ...real.filter((card) => !leadsOut(card))].map(({ address }) => address);
}
