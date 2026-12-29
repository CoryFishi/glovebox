import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

/**
 * What Windows Firewall does when a phone calls: it asks the owner first, lets it in, lets it in only where the network
 * counts as private, or keeps it out without a word.
 */
export type Firewall = 'asks' | 'open' | 'private only' | 'closed';

const RULES = 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters\\FirewallPolicy\\FirewallRules';

/** Reading the rules takes no administrator. `null` if that didn't work, or if this isn't Windows. */
export async function firewallFor(program = process.execPath): Promise<Firewall | null> {
  const reg = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'reg.exe');
  return promisify(execFile)(reg, ['query', RULES, '/f', program, '/d'], { windowsHide: true, timeout: 3000, maxBuffer: 2 ** 24 }).then(
    ({ stdout }) => readRules(stdout, program),
    // It ends with a 1 when it has found nothing.
    (error: { code?: unknown }) => (error.code === 1 ? 'asks' : null),
  );
}

/** Each rule is a line such as 'v2.33|Action=Allow|Active=TRUE|Dir=In|Protocol=6|Profile=Private|App=C:\…\Glovebox.exe|…'. */
export function readRules(text: string, program: string): Firewall {
  const rules = text
    .split(/\r?\n/)
    .map((line) => line.split('|').map((part) => part.trim().toLowerCase()))
    // 6 is TCP. A rule without a protocol is for all of them.
    .filter((parts) => parts.includes('active=true') && parts.includes('dir=in') && parts.includes(`app=${program.toLowerCase()}`) && (parts.includes('protocol=6') || !parts.some((part) => part.startsWith('protocol='))));
  if (rules.length === 0) return 'asks';
  /** A rule that names no kind of network is for all of them. */
  const isFor = (action: 'allow' | 'block', network: 'private' | 'public') =>
    rules.some((parts) => parts.includes(`action=${action}`) && (parts.includes(`profile=${network}`) || !parts.some((part) => part.startsWith('profile='))));
  // One that blocks wins over one that allows.
  const isOpen = (network: 'private' | 'public') => isFor('allow', network) && !isFor('block', network);
  if (isOpen('public')) return 'open';
  return isOpen('private') ? 'private only' : 'closed';
}
