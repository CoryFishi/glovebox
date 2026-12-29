import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { filePath, INBOX, newPaper, type GloveboxRecord, type Paper } from '../src/core/records.ts';

/** A Glovebox folder of its own, and the real server on it. The tests talk to it the way Claude does. */

/** Build once for all connections in this test file, unless it is testing a finished program. */
let server = process.env.GLOVEBOX_MCP;
export const connector = (): string => (server ??= buildConnector());
function buildConnector(): string {
  const hidden = { windowsHide: true, encoding: 'utf8' } as const;
  execFileSync('cargo', ['build', '--quiet', '--jobs', '6', '-p', 'glovebox-connector'], { ...hidden, stdio: 'inherit' });
  const target: string = JSON.parse(execFileSync('cargo', ['metadata', '--format-version=1', '--no-deps'], hidden)).target_directory;
  return join(target, 'debug', process.platform === 'win32' ? 'glovebox-mcp.exe' : 'glovebox-mcp');
}

export interface Answer {
  text: string;
  failed: boolean;
  /** Of the entry that was written. */
  key: string;
  pictures: { data: string; mimeType: string }[];
}

export interface Connector {
  client: Client;
  call: (name: string, input?: Record<string, unknown>) => Promise<Answer>;
}

/** `name` is what the program calls itself. */
export async function connectTo(root: string, name = 'glovebox-test'): Promise<Connector> {
  const client = new Client({ name, version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: connector(), args: [root], stderr: 'inherit' }));
  return {
    client,
    async call(name, input = {}) {
      const result = await client.callTool({ name, arguments: input });
      const content = result.content as { type: string; text?: string; data?: string; mimeType?: string }[];
      const text = content.find(({ type }) => type === 'text')?.text ?? '';
      const pictures = content.flatMap(({ type, data = '', mimeType = '' }) => (type === 'image' ? { data, mimeType } : []));
      return { text, failed: result.isError === true, key: /^Key: (\S+)/m.exec(text)?.[1] ?? '', pictures };
    },
  };
}

export const newFolder = (): Promise<string> => mkdtemp(join(tmpdir(), 'glovebox-'));
export const removeFolder = (root: string): Promise<void> => rm(root, { recursive: true, force: true, maxRetries: 5 });

export async function save(root: string, records: readonly GloveboxRecord[]): Promise<void> {
  for (const record of records) {
    const [folder, file] = filePath(record);
    await mkdir(join(root, folder), { recursive: true });
    await writeFile(join(root, folder, file), JSON.stringify(record));
  }
}

/** Puts a file where a scanner or a phone would. */
export async function putIn(root: string, name: string, content: string | Uint8Array): Promise<string> {
  await mkdir(join(root, INBOX), { recursive: true });
  await writeFile(join(root, INBOX, name), content);
  return join(root, INBOX, name);
}

let second = 0;

/** A paper that the app has filed, with a file that says so. Each gets a second of its own. */
export function paperOf(car: string, filled: Partial<Paper> = {}): Paper {
  second += 1;
  return newPaper(car, { by: 'owner', name: 'receipt.txt', type: 'text/plain', hash: String(second).padStart(32, '0'), ...filled }, new Date(Date.UTC(2026, 11, 20, 12, 0, second)));
}

/** It has been there for an hour, because the server waits for what may follow a new one. */
export async function savePaper(root: string, paper: Paper, content: string | Uint8Array = `Receipt ${paper.hash}`, ending = 'txt'): Promise<void> {
  const path = join(root, ...filePath(paper));
  const before = new Date(Date.now() - 3_600_000);
  await save(root, [paper]);
  await utimes(path, before, before);
  await writeFile(path.replace(/json$/, ending), content);
}

export const keyOf = ({ id }: { id: string }): string => id.slice(id.indexOf('/') + 1);

/** What the folder has under a key, without the time of the last change. */
export async function saved(root: string, car: string, key: string): Promise<Record<string, unknown>> {
  const { at: _, ...record } = JSON.parse(await readFile(join(root, car, `${key}.json`), 'utf8')) as Record<string, unknown>;
  return record;
}

/** Every file by its path, without the time of the last change. */
export async function filesIn(root: string): Promise<Record<string, unknown>> {
  const files = (await readdir(root, { withFileTypes: true, recursive: true })).filter((entry) => entry.isFile()).map(({ parentPath, name }) => join(parentPath, name));
  const contents = await Promise.all(files.map(async (path) => {
    const content = await readFile(path);
    const place = path.slice(root.length + 1).replaceAll('\\', '/');
    if (!path.endsWith('.json')) return [place, content.toString('base64')] as const;
    try {
      const { at: _, ...record } = JSON.parse(content.toString('utf8')) as Record<string, unknown>;
      return [place, record] as const;
    } catch {
      return [place, content.toString('utf8')] as const;
    }
  }));
  return Object.fromEntries(contents.sort(([a], [b]) => a.localeCompare(b)));
}

export const without = (record: Record<string, unknown>, ...names: string[]): Record<string, unknown> => Object.fromEntries(Object.entries(record).filter(([name]) => !names.includes(name)));
