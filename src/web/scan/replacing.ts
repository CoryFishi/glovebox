import { carNow, type CarNow } from '../../core/now.ts';
import { fileAnew, isAsMade } from '../../core/papers/file-paper.ts';
import { mattersIn } from '../../core/papers/matters.ts';
import type { About } from '../../core/papers/paper.ts';
import { readIn, stackOf } from '../../core/papers/stack.ts';
import { changed, papersIn, type Entry, type Paper } from '../../core/records.ts';
import { takeBack, versionsOf } from '../actions.ts';
import type { Shelf } from '../shelf.ts';
import { atOnce, keepNew, toldBy, type Done } from './filer.ts';
import type { Item } from './item.ts';

/** The owner has taken a better photo of a page. It takes the place of the old one, and what was made from that is made anew. Throws if there is no room for it. */
export async function replacePaper(shelf: Shelf, old: Paper, item: Item, { car }: CarNow, about: About): Promise<Done> {
  const fresh = await keepNew(shelf, car, toldBy(item), item.fresh!.file, item.at, []);
  // Keeping the file took a moment, and somebody may have changed the log in it.
  const now = carNow(car, shelf.state().records ?? [], about.units, about.today);
  const stack = stackOf(old, now.papers).map((paper) => (paper.id === old.id ? fresh : paper));
  // Their `at` stays, or nobody could tell any more that only Glovebox has had a hand in them.
  const renamed = now.entries.map((entry) => (papersIn(entry).includes(old.id) ? ({ ...entry, papers: papersIn(entry).map((id) => (id === old.id ? fresh.id : id)) } as Entry) : entry));
  const there = carNow(now.car, [...renamed, ...now.papers.filter(({ id }) => id !== old.id), fresh], about.units, about.today);
  const { filing, old: anew } = fileAnew(mattersIn(stack.map(readIn), about, [there]), stack, there, about, true, stackOf(old, now.papers));

  const has = (entries: readonly Entry[], { id }: Entry) => entries.some((entry) => entry.id === id);
  const others = renamed.filter((entry) => !now.entries.includes(entry) && !has(anew, entry) && !has(filing.entries, entry));
  const gone = [old, ...now.entries.filter((entry) => has(anew, entry))];
  const saved = [...filing.papers, ...filing.entries, ...others.map((entry) => changed<Entry>(entry, {}, isAsMade(entry) ? new Date(entry.at) : new Date()))];
  const before = versionsOf(shelf);
  await atOnce(shelf, saved, gone);
  return { filing, undo: () => atOnce(shelf, [...gone, ...takeBack(shelf, before, saved.filter(({ id }) => before.has(id)))], saved.filter(({ id }) => !before.has(id))) };
}
