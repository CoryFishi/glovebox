import { core } from './core.ts';
import type { Entry, NoticedEntry, Work } from './records.ts';

/**
 * What changes for the problems in the log when work is saved, changed or deleted. What it fixed is over since then,
 * and what it no longer fixes goes on again, unless other work fixed it too. `null` stands for work that isn't there.
 */
export const noticedAfter: (entries: readonly Entry[], before: Work | null, after: Work | null) => NoticedEntry[] = core.of('fixes', 'noticedAfter');
/** The work as it is without having fixed this. */
export const withoutFix: (work: Work, id: string) => Work = core.of('fixes', 'withoutFix');
