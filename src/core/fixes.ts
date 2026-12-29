import { changed, only, type Entry, type NoticedEntry, type Work } from './records.ts';

/**
 * What changes for the problems in the log when work is saved, changed or deleted. What it fixed is over since then,
 * and what it no longer fixes goes on again, unless other work fixed it too. `null` stands for work that isn't there.
 */
export function noticedAfter(entries: readonly Entry[], before: Work | null, after: Work | null): NoticedEntry[] {
  const byOthers = new Set(only(entries, 'work').flatMap(({ id, fixes }) => (id === before?.id ? [] : (fixes ?? []))));
  return only(entries, 'noticed').flatMap((entry) => {
    const { over, ...open } = entry;
    const isFixed = over?.how === 'fixed';
    const was = before?.fixes?.includes(entry.id) ?? false;
    const is = after?.fixes?.includes(entry.id) ?? false;
    if (!is) return was && isFixed && !byOthers.has(entry.id) ? [changed(open, {})] : [];
    // Its day moves along with the work. What came back since then stays open.
    const isNew = was ? isFixed && over.on === before?.on && over.on !== after!.on : !isFixed;
    return isNew ? [changed(entry, { over: { on: after!.on, how: 'fixed', ...(over?.text && { text: over.text }) } })] : [];
  });
}

/** The work as it is without having fixed this. */
export function withoutFix(work: Work, id: string): Work {
  const { fixes = [], ...rest } = work;
  const others = fixes.filter((one) => one !== id);
  return changed<Work>(others.length > 0 ? { ...rest, fixes: others } : rest, {});
}
