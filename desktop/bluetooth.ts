import { dialog, shell, type BrowserWindow } from 'electron';

/**
 * Electron has no list of Bluetooth devices like browsers do. It says what is
 * around, again and again, and waits for an answer. The page shows the list.
 */
export function offerDevices(window: BrowserWindow, show: (devices: { id: string; name: string }[]) => void) {
  let around = new Set<string>();
  let answer: ((id: string) => void) | null = null;

  window.webContents.on('select-bluetooth-device', (event, devices, callback) => {
    event.preventDefault();
    around = new Set(devices.map(({ deviceId }) => deviceId));
    answer = callback;
    show(devices.map(({ deviceId, deviceName }) => ({ id: deviceId, name: deviceName })));
  });

  /** An empty answer ends the search without a choice. */
  const end = (id: string) => {
    answer?.(id);
    answer = null;
  };
  return {
    pick(id: unknown) {
      if (typeof id === 'string' && around.has(id)) end(id);
    },
    cancel() {
      // Sometimes the page only does this to begin anew, because Chromium looks for no longer than a minute.
      // A search has to begin with a click, and this counts as one.
      const click = window.webContents.executeJavaScript('0', true);
      void click.then(() => end(''), () => end(''));
    },
  };
}

/** Most adapters connect without being paired. Windows asks for the few that don't. */
export function answerPairing(window: BrowserWindow): void {
  window.webContents.session.setBluetoothPairingHandler(({ pairingKind, pin }, callback) => {
    const reply = (confirmed: boolean) => callback({ confirmed });
    // The owner has just picked this adapter from the list, which is answer enough.
    if (pairingKind === 'confirm') return reply(true);
    if (pairingKind === 'confirmPin') {
      const asking = dialog.showMessageBox(window, {
        type: 'question',
        message: `Does your adapter show the number ${pin}?`,
        buttons: ['Yes, connect', 'No'],
        cancelId: 1,
      });
      return void asking.then(({ response }) => reply(response === 0));
    }
    reply(false);
    const telling = dialog.showMessageBox(window, {
      type: 'info',
      message: 'This adapter wants a PIN',
      detail: 'Add the adapter in the Bluetooth settings of Windows. The PIN is usually in its manual. Then connect again here.',
      buttons: ['Open Bluetooth settings', 'Not now'],
      cancelId: 1,
    });
    void telling.then(({ response }) => {
      if (response === 0) void shell.openExternal('ms-settings:bluetooth');
    });
  });
}
