/** What the page can ask the app, and what it is told. Only types, because the bridge has to stay one file. */

export type Question =
  | 'records.load' | 'records.save' | 'records.remove'
  | 'papers.file' | 'papers.keep' | 'papers.open'
  | 'inbox.list' | 'inbox.file' | 'inbox.put' | 'inbox.done' | 'inbox.show'
  | 'folder.path' | 'folder.show' | 'folder.choose'
  | 'claude.here' | 'claude.ready' | 'claude.ask'
  | 'phone.open' | 'phone.close' | 'phone.say' | 'phone.firewall'
  | 'connector';

export type Request = 'bluetooth.pick' | 'bluetooth.cancel';

export type News = 'records.changed' | 'inbox.changed' | 'bluetooth.devices' | 'phone.here' | 'phone.closed';
