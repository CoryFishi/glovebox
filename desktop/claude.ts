import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app, shell } from 'electron';
import { replaceFile } from '../src/mcp/folder.ts';
import type { Connector } from '../src/web/connect.ts';

/** Claude Code answers in its own window, with the owner's own account. Glovebox only opens it. */

const ADDRESS = 'claude-cli://';
/** Windows takes no address over 2,081 characters, and the folder has to fit in too. */
export const LONGEST_QUESTION = 400;

/** What Claude Code keeps for one folder, as far as it matters here. */
interface Settings {
  mcpServers?: object;
  enabledMcpjsonServers?: unknown;
  disabledMcpjsonServers?: unknown;
}

const settingsIn = (folder: string): string => join(folder, '.claude', 'settings.local.json');

/** Claude Code listens to these addresses once somebody has used it in a terminal. It refuses folders on a network. */
export const canAsk = (folder: string): boolean => app.getApplicationNameForProtocol(ADDRESS) !== '' && !folder.startsWith('\\\\');

/** Whether the owner has let Claude Code use the connector. It only asks about that in a folder the owner trusts, so both are settled then. */
export async function isReady(folder: string): Promise<boolean> {
  const file = await read(settingsIn(folder));
  return hasGlovebox(file?.settings.enabledMcpjsonServers);
}

/** The question is only typed in. The owner sends it. */
export async function ask(question: string, folder: string, connector: Connector): Promise<void> {
  await introduce(folder, connector);
  await allowToAsk(folder);
  await shell.openExternal(`${ADDRESS}open?q=${encodeURIComponent(question)}&cwd=${encodeURIComponent(folder)}`);
}

/** Claude Code finds the connector in this file and asks before it uses it, so nobody has to type a command. */
const introduce = (folder: string, { command, args, env }: Connector): Promise<void> =>
  change(join(folder, '.mcp.json'), (settings) => ({ ...settings, mcpServers: { ...settings.mcpServers, glovebox: { command, args, env } } }));

/**
 * After a no, Claude Code never asks about the connector again. No is what it has marked, so that can be a slip, and
 * whoever presses "Ask Claude" wants the connector. The answer is still up to the owner.
 */
const allowToAsk = (folder: string): Promise<void> =>
  change(settingsIn(folder), (settings) => {
    const refused = settings.disabledMcpjsonServers;
    return hasGlovebox(refused) ? { ...settings, disabledMcpjsonServers: refused.filter((name) => name !== 'glovebox') } : settings;
  });

const hasGlovebox = (names: unknown): names is unknown[] => Array.isArray(names) && names.includes('glovebox');

async function change(path: string, how: (settings: Settings) => Settings): Promise<void> {
  const file = await read(path);
  // Somebody else's file, and Claude Code will say what is wrong with it.
  if (!file) return;
  const after = how(file.settings);
  const text = `${JSON.stringify(after, null, 2)}\n`;
  if (after !== file.settings && text !== file.text) await replaceFile(path, text);
}

/** `null` if it can't be understood. */
async function read(path: string): Promise<{ text: string; settings: Settings } | null> {
  const text = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return '{}';
  });
  try {
    return { text, settings: JSON.parse(text) };
  } catch {
    return null;
  }
}
