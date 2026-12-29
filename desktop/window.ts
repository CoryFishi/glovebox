import { join } from 'node:path';
import { BrowserWindow, Menu, nativeTheme, shell } from 'electron';

export const ORIGIN = 'app://glovebox';

/** `--bay` and `--ink` of base.css, for the moment before the page is there and for the buttons Windows draws. */
const colors = () => (nativeTheme.shouldUseDarkColors ? { bay: '#16181b', ink: '#f1f2ef' } : { bay: '#dfe0de', ink: '#15171a' });
/** The page draws the bar. Only the three window buttons lie on top of it. */
const buttons = () => ({ color: '#00000000', symbolColor: colors().ink, height: 48 });

export function openWindow(): BrowserWindow {
  const window = new BrowserWindow({
    // Under this name Electron remembers where the window was and how big.
    name: 'main',
    windowStatePersistence: true,
    width: 1280,
    height: 820,
    minWidth: 880,
    minHeight: 600,
    show: false,
    backgroundColor: colors().bay,
    titleBarStyle: 'hidden',
    titleBarOverlay: buttons(),
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // It could fetch its dictionaries from Google.
      spellcheck: false,
    },
  });
  window.once('ready-to-show', () => window.show());
  const recolor = () => {
    window.setBackgroundColor(colors().bay);
    window.setTitleBarOverlay(buttons());
  };
  nativeTheme.on('updated', recolor);
  window.once('closed', () => nativeTheme.off('updated', recolor));

  // Electron has no menu for the right mouse button by itself.
  window.webContents.on('context-menu', (_, { isEditable, selectionText }) => {
    if (isEditable) Menu.buildFromTemplate([{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }]).popup({ window });
    else if (selectionText) Menu.buildFromTemplate([{ role: 'copy' }]).popup({ window });
  });

  // The page never leaves the window, and nothing else gets in.
  window.webContents.on('will-navigate', (event) => {
    event.preventDefault();
    openElsewhere(event.url, window);
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    openElsewhere(url, window);
    return { action: 'deny' };
  });
  return window;
}

function openElsewhere(url: string, parent: BrowserWindow): void {
  if (url.startsWith('https://')) void shell.openExternal(url);
  // A text that comes with the app, such as the licenses.
  if (url.startsWith(`${ORIGIN}/`) && url.endsWith('.txt')) {
    const reader = new BrowserWindow({ parent, width: 760, height: 720, autoHideMenuBar: true, webPreferences: { sandbox: true } });
    void reader.loadURL(url);
  }
}

/** There is no menu bar. This is only for the shortcuts. Reloading isn't among them, because it would break off a check-up. */
export function setShortcuts(): void {
  const zoom = (role: 'zoomIn' | 'zoomOut' | 'resetZoom', ...keys: string[]) => keys.map((key) => ({ role, accelerator: `CommandOrControl+${key}` }));
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: 'editMenu' },
      {
        label: 'View',
        submenu: [
          ...zoom('zoomIn', 'Plus', '=', 'numadd'),
          ...zoom('zoomOut', '-', 'numsub'),
          ...zoom('resetZoom', '0', 'num0'),
          { role: 'togglefullscreen' },
          { role: 'toggleDevTools' },
        ],
      },
      { role: 'windowMenu' },
    ]),
  );
}
