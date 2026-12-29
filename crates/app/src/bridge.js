(() => {
  const { invoke, transformCallback } = window.__TAURI_INTERNALS__;
  const ask = (question, given) => invoke(question.replace('.', '_'), { given: given ?? null }).catch((reason) => { throw new Error(String(reason)); });
  const listen = (news, listener) => {
    const handler = transformCallback(({ payload }) => listener(payload));
    const id = invoke('plugin:event|listen', { event: news.replace('.', '-'), target: { kind: 'Any' }, handler });
    return () => void id.then((eventId) => invoke('plugin:event|unlisten', { event: news.replace('.', '-'), eventId }));
  };
  const nobody = () => () => {};
  window.glovebox = {
    version: '0.4.0',
    records: { load: () => ask('records.load'), save: async () => [], remove: async () => {}, onChange: (listener) => listen('records.changed', () => listener()) },
    papers: { file: async () => null, keep: async () => false, open: async () => {} },
    inbox: { list: async () => [], file: async () => null, put: async (name) => name, done: async () => {}, show: async () => {}, onChange: nobody },
    phone: { open: async () => [], close: async () => {}, say: async () => {}, firewall: async () => null, onVisit: nobody, onClose: nobody },
    folder: { path: () => ask('folder.path'), show: async () => {}, choose: async () => null },
    bluetooth: { onDevices: nobody, pick() {}, cancel() {} },
    claude: { isHere: async () => false, isReady: async () => false, ask: async () => {} },
    connector: async () => ({ command: '', args: [], env: {} }),
  };
})();
