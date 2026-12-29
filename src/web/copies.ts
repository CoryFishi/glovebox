import { packCopy, type Copy } from '../core/copy.ts';
import { files as parts } from '../core/files.ts';
import { only, type GloveboxRecord } from '../core/records.ts';
import { isSame, together } from '../core/versions.ts';
import { keep, type OfCar } from './actions.ts';
import { desktop } from './desktop.ts';
import type { Shelf } from './shelf.ts';

/** Offers everything as one file. Gives back how many papers aren't in it, because their files are gone. */
export async function saveCopy(shelf: Shelf, records: GloveboxRecord[]): Promise<number> {
  const papers = only(records, 'paper');
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  for (const paper of papers) {
    const file = await shelf.file(paper);
    if (file) files.set(paper.id, new Uint8Array(await file.arrayBuffer()));
  }
  await parts.load();
  const { ending, content } = packCopy({ records, files });
  const name = `glovebox-${new Date().toLocaleDateString('sv')}.${ending}`;
  if (desktop) await desktop.saveCopy(name, typeof content === 'string' ? new TextEncoder().encode(content) : content);
  else download(name, new Blob([content], { type: `application/${ending}` }));
  return papers.length - files.size;
}

function download(name: string, content: Blob): void {
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(content);
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 60_000);
}

/** Adds what is new in a copy, and the files of papers that have lost theirs. Says what that was. */
export async function addCopy({ shelf, say }: Pick<OfCar, 'shelf' | 'say'>, { records, files }: Copy): Promise<void> {
  const known = new Map(shelf.state().records?.map((record) => [record.id, record]));
  const news = records.flatMap((record) => {
    const mine = known.get(record.id);
    const both = mine ? together(mine, record) : record;
    return isSame(both, mine) ? [] : both;
  });
  let back = 0;
  for (const paper of only(records, 'paper')) {
    const file = files.get(paper.id);
    if (file && (await shelf.keepFile(paper, new Blob([file], { type: paper.type }))) && known.has(paper.id)) back += 1;
  }
  const originals = back === 0 ? [] : [`The original${back === 1 ? ' of 1 receipt is' : `s of ${back} receipts are`} back.`];
  if (news.length === 0) return say(originals[0] ?? 'Everything in this file is already here.');
  keep({ shelf, say }, [added(news), ...originals].join(' '), ...news);
}

/** 'Added 1 car, 3 check-ups, 12 log entries, 4 receipts.' */
function added(news: GloveboxRecord[]): string {
  const count = (one: string, many: string, fits: (kind: GloveboxRecord['kind']) => boolean) => {
    const number = news.filter(({ kind }) => fits(kind)).length;
    return number === 0 ? [] : `${number} ${number === 1 ? one : many}`;
  };
  const parts = [
    count('car', 'cars', (kind) => kind === 'car'),
    count('check-up', 'check-ups', (kind) => kind === 'check-up'),
    count('log entry', 'log entries', (kind) => !['car', 'check-up', 'plan', 'paper'].includes(kind)),
    count('receipt', 'receipts', (kind) => kind === 'paper'),
  ].flat();
  return parts.length > 0 ? `Added ${parts.join(', ')}.` : 'Added the care plan.';
}
