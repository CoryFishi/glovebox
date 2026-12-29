import type { GloveboxRecord, Paper } from '../src/core/records.ts';
import type { Change } from '../src/core/versions.ts';
import type { Arrived } from '../src/web/scan/inbox.ts';
import { example, startExample } from './rust-example.ts';

const program = example('glovebox-files', 'folder');
export type Where = 'records' | 'inbox';
type News = { event: 'change'; where: Where } | { event: 'bin'; path: string };
type ToBin = (path: string) => Promise<void>;
export type RecordFolder = Awaited<ReturnType<typeof openFolder>>;

/** The folder and its inbox share one process, including after a move. */
export async function openFolder(data: string, tell: (where: Where) => void, toBin: ToBin) {
  let bin = toBin;
  const { ask: request, send, finish } = startExample<News>(program, [data], async (news) => {
    if (news.event === 'change') return tell(news.where);
    send(await bin(news.path).then(() => true, () => false));
  });
  // The next line while the bin is working must be its answer, even if another request is ready.
  let turn = Promise.resolve();
  function ask<T = void>(command: object, remove = toBin): Promise<T> {
    const answer = turn.then(() => {
      bin = remove;
      return request<T>(command);
    });
    turn = answer.then(() => {}, () => {});
    return answer;
  }
  let path = await ask<string>({ do: 'path' });
  const file = async (command: object) => {
    const bytes = await ask<number[] | null>(command);
    return bytes === null ? null : Buffer.from(bytes);
  };
  return {
    get path() { return path; },
    load: () => ask<{ records: GloveboxRecord[]; unreadable: string[] }>({ do: 'load' }),
    save: (changes: Change[]) => ask<string[]>({ do: 'save', changes }),
    remove: (ids: string[]) => ask({ do: 'remove', ids }),
    keep: (paper: Paper, bytes: Uint8Array) => ask<boolean>({ do: 'keep', paper, bytes: [...bytes] }),
    file: (paper: Paper) => file({ do: 'file', paper }),
    async moveTo(chosen: string) {
      path = await ask<string>({ do: 'moveTo', path: chosen });
    },
    emptyRemoved: (remove: ToBin) => ask({ do: 'emptyRemoved', now: Date.now() }, remove),
    inbox: {
      list: () => ask<Arrived[]>({ do: 'list' }),
      file: (name: string) => file({ do: 'read', name }),
      put: (name: string, bytes: Uint8Array) => ask<string>({ do: 'put', name, bytes: [...bytes] }),
      done: (name: string) => ask({ do: 'done', name }),
    },
    close: finish,
  };
}
