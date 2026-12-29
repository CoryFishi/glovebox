import type { CarNow } from '../../core/now.ts';
import { piecesOf } from '../../core/papers/pieces.ts';
import { rowsOf } from '../../core/papers/rows.ts';
import { papersIn, type Paper } from '../../core/records.ts';
import { matcherOf } from './search.ts';

/** The receipts of each entry that are about nothing else. A service history says too little about a single one of its entries. */
export function receiptsBy({ entries, papers }: Pick<CarNow, 'entries' | 'papers'>): ReadonlyMap<string, readonly Paper[]> {
  const there = new Map(papers.map((paper) => [paper.id, paper]));
  // A reminder only says what its receipt said.
  const main = entries.filter(({ kind }) => kind !== 'to-do');
  const uses = new Map<string, number>();
  for (const id of main.flatMap((entry) => papersIn(entry))) uses.set(id, (uses.get(id) ?? 0) + 1);
  return new Map(
    main.flatMap((entry) => {
      const own = papersIn(entry).flatMap((id) => (uses.get(id) === 1 && there.get(id)) || []);
      return own.length > 0 ? [[entry.id, own] as const] : [];
    }),
  );
}

/** The line of a receipt that has these words, or at least the longest of them. */
export function lineWith(words: readonly string[], papers: readonly Paper[]): string | undefined {
  const lines = papers.flatMap((paper) => rowsOf(piecesOf(paper))).map(({ text }) => text.replaceAll('\t', ' '));
  const [longest = ''] = [...words].sort((a, b) => b.length - a.length);
  return lines.find(matcherOf(words.join(' '))) ?? lines.find(matcherOf(longest));
}
