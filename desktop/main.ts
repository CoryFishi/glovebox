import { basename, extname, join } from 'node:path';
import { app, dialog, protocol, session, shell, type BrowserWindow } from 'electron';
import { INBOX, parseRecord, type Paper } from '../src/core/records.ts';
import type { Change } from '../src/core/versions.ts';
import type { Connector } from '../src/web/connect.ts';
import { answerPairing, offerDevices } from './bluetooth.ts';
import type { News, Question, Request } from './channels.ts';
import { ask, canAsk, isReady, LONGEST_QUESTION } from './claude.ts';
import { RecordFolder } from './folder.ts';
import { Inbox } from './inbox.ts';
import { firewallFor } from './phone-firewall.ts';
import { offerPhone } from './phone-inbox.ts';
import { openWindow, ORIGIN, setShortcuts } from './window.ts';

/** The desktop app: a window for the page, and what a page can't do by itself. */

/** Reading a photo needs WebAssembly and a worker, and showing it a picture out of memory. */
const POLICY =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' blob: data:; " +
  "object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
/** With these the page is on its own, and only then the reader may use several processor cores. Every file needs them, or it waits for ever. */
const ALONE = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
/** For the copy buttons, and so the screen stays on during a check-up. */
const ALLOWED = ['clipboard-sanitized-write', 'screen-wake-lock'];

// All of this has to happen before the app is ready.
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }]);
app.enableSandbox();
// The same as in installer.config.ts, so the taskbar knows that window and shortcut belong together.
app.setAppUserModelId('io.github.coryfishi.glovebox');
// Nothing goes to the internet, so the app doesn't have to look for a way there.
app.commandLine.appendSwitch('no-proxy-server');
if (app.requestSingleInstanceLock()) void app.whenReady().then(start);
else app.quit();

async function start(): Promise<void> {
  // Straight from the app's own files, without a web server.
  protocol.registerSource('app', {
    routes: [{ match: { host: 'glovebox' }, source: { type: 'directory', root: join(import.meta.dirname, 'page'), headers: { 'Content-Security-Policy': POLICY, ...ALONE } } }],
  });
  session.defaultSession.setPermissionRequestHandler((_, permission, answer) => answer(ALLOWED.includes(permission)));
  session.defaultSession.setPermissionCheckHandler((_, permission) => ALLOWED.includes(permission));
  // The only file the page saves is a copy of everything. Without a title the dialog would show an address.
  session.defaultSession.on('will-download', (_, item) =>
    item.setSaveDialogOptions({ title: 'Save a copy', filters: [{ name: 'Glovebox copy', extensions: [extname(item.getFilename()).slice(1)] }] }),
  );
  setShortcuts();

  const window = openWindow();
  const send = (news: News, value?: unknown) => {
    if (!window.isDestroyed()) window.webContents.send(news, value);
  };
  const folder = await RecordFolder.open(app.getPath('userData'), (where) => send(`${where}.changed`));
  const toBin = (path: string) => shell.trashItem(path);
  const inbox = new Inbox(() => join(folder.path, INBOX), () => send('inbox.changed'), toBin);
  const phone = offerPhone(folder, {
    onVisit: () => send('phone.here'),
    onClose: () => send('phone.closed'),
    // For tests. On any other address than 127.0.0.1 Windows would ask whether that is all right.
    host: app.commandLine.getSwitchValue('phone-host') || undefined,
  });
  // A page that loads anew or has crashed shows no code any more, and can't say so.
  window.webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
    if (isMainFrame && !isSameDocument) void phone.close();
  });
  window.webContents.on('render-process-gone', () => void phone.close());
  answerPage(window, folder, inbox, phone, send);

  app.on('second-instance', () => {
    if (window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  // Something may still be on its way to its file.
  app.on('window-all-closed', () => void phone.close().then(() => folder.settled()).then(() => app.quit()));
  await window.loadURL(`${ORIGIN}/`);
  await folder.emptyRemoved(toBin);
}

function answerPage(window: BrowserWindow, folder: RecordFolder, inbox: Inbox, phone: ReturnType<typeof offerPhone>, send: (news: News, value?: unknown) => void): void {
  const devices = offerDevices(window, (around) => send('bluetooth.devices', around));
  answerPairing(window);

  // The app is its own Node.js, so nobody has to install one. The connector lies next to the app's archive, not in it.
  const connector = (): Connector => ({
    command: process.execPath,
    args: [join(app.getAppPath(), '..', 'glovebox-mcp.mjs'), folder.path],
    env: { ELECTRON_RUN_AS_NODE: '1' },
  });
  const answers: Record<Question, (given: unknown) => unknown> = {
    'records.load': () => folder.load(),
    'records.save': (changes) => saveIn(folder, changes),
    'records.remove': (ids) => folder.remove(listOf(ids, (id) => (typeof id === 'string' ? id : null))),
    'papers.file': (paper) => folder.file(paperIn(paper)),
    'papers.keep': (given) => folder.keep(paperIn(given), contentIn(given)),
    'papers.open': (paper) => open(folder.pathOf(paperIn(paper))),
    'inbox.list': () => inbox.list(),
    'inbox.file': (name) => inbox.file(nameIn(name)),
    'inbox.put': (given) => folder.inTurn(() => inbox.put(nameIn(given), contentIn(given))),
    'inbox.done': async (name) => {
      await folder.inTurn(() => inbox.done(nameIn(name)));
      phone.forget(nameIn(name));
    },
    'inbox.show': async () => open(await inbox.made()),
    'phone.open': () => phone.open(),
    'phone.close': () => phone.close(),
    'phone.say': (given) => phone.say(nameIn(given), textIn(given)),
    'phone.firewall': () => firewallFor(),
    'folder.path': () => folder.path,
    'folder.show': () => open(folder.path),
    'folder.choose': async () => {
      const { filePaths } = await dialog.showOpenDialog(window, {
        title: 'Where to keep your cars',
        buttonLabel: 'Use this folder',
        defaultPath: folder.path,
        properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'],
      });
      if (!filePaths[0]) return null;
      await folder.moveTo(filePaths[0]);
      return folder.path;
    },
    'claude.here': () => canAsk(folder.path),
    'claude.ready': () => isReady(folder.path),
    'claude.ask': (question) => {
      if (typeof question !== 'string' || question.length > LONGEST_QUESTION) throw new Error('A short question was expected.');
      return ask(question, folder.path, connector());
    },
    connector,
  };
  const requests: Record<Request, (given: unknown) => void> = { 'bluetooth.pick': devices.pick, 'bluetooth.cancel': devices.cancel };

  const { ipc } = window.webContents;
  const isPage = (frame: Electron.WebFrameMain | null) => frame?.origin === ORIGIN;
  for (const [question, answer] of Object.entries(answers)) {
    ipc.handle(question, async ({ senderFrame }, given: unknown) => {
      if (!isPage(senderFrame)) throw new Error('Only the page of the app may ask.');
      try {
        return await answer(given);
      } catch (error) {
        throw new Error(REASONS[(error as NodeJS.ErrnoException).code ?? ''] ?? (error as Error).message);
      }
    });
  }
  for (const [request, act] of Object.entries(requests)) {
    ipc.on(request, ({ senderFrame }, given: unknown) => {
      if (isPage(senderFrame)) act(given);
    });
  }
}

/** In Explorer, or in the program Windows has for such a file. */
async function open(path: string): Promise<void> {
  const problem = await shell.openPath(path);
  if (problem) throw new Error(problem);
}

/** Gives back the ids of what isn't saved. A record that doesn't fit must not hold up the others. */
async function saveIn(folder: RecordFolder, given: unknown): Promise<string[]> {
  const asked = listOf(given, (item) => (typeof item === 'object' && item !== null && 'before' in item && 'after' in item ? item : null));
  const changes: Change[] = [];
  const unfit: string[] = [];
  for (const { before, after } of asked) {
    const record = parseRecord(after);
    if (record) changes.push({ before: parseRecord(before), after: record });
    else unfit.push(String((after as { id?: unknown } | null)?.id));
  }
  return [...unfit, ...(await folder.save(changes))];
}

/** Nothing from the page is taken on trust, not even its shape. */
function listOf<T>(given: unknown, check: (item: unknown) => T | null): T[] {
  if (!Array.isArray(given)) throw new Error('A list was expected.');
  return given.map((item) => {
    const checked = check(item);
    if (checked === null) throw new Error('Something in the list isn’t what it should be.');
    return checked;
  });
}

const partOf = (given: unknown, name: string): unknown => (typeof given === 'object' && given !== null && name in given ? (given as Record<string, unknown>)[name] : given);

function paperIn(given: unknown): Paper {
  const paper = parseRecord(partOf(given, 'paper'));
  if (paper?.kind !== 'paper') throw new Error('A paper was expected.');
  return paper;
}

/** Only a name, so it can't lead out of the Inbox. */
function nameIn(given: unknown): string {
  const name = partOf(given, 'name');
  if (typeof name !== 'string' || name !== basename(name) || /^\.{0,2}$|[:\0]/.test(name)) throw new Error('The name of a file was expected.');
  return name;
}

function contentIn(given: unknown): Uint8Array {
  const content = partOf(given, 'content');
  if (!(content instanceof Uint8Array)) throw new Error('The content of a file was expected.');
  return content;
}

function textIn(given: unknown): string {
  const text = partOf(given, 'text');
  if (typeof text !== 'string') throw new Error('A text was expected.');
  return text;
}

/** What usually goes wrong with files, in words for the owner. */
const REASONS: Record<string, string> = {
  ENOENT: 'The folder isn’t there any more.',
  ENOSPC: 'The disk is full.',
  EACCES: 'Windows doesn’t let Glovebox in.',
  EPERM: 'Windows doesn’t let Glovebox in.',
  EROFS: 'Nothing can be saved on this drive.',
  EBUSY: 'Another program is using the files.',
};
