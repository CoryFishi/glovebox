import { formatOn } from '../core/days.ts';
import { entryLine } from '../core/for-claude.ts';
import type { Units } from '../core/format.ts';
import type { CarNow } from '../core/now.ts';
import { piecesOf } from '../core/papers/pieces.ts';
import { rowsOf } from '../core/papers/rows.ts';
import { stackOf } from '../core/papers/stack.ts';
import type { Entry, Paper } from '../core/records.ts';
import { withoutVin } from '../core/vin.ts';
import { bullets, count, listOf, paragraphs } from './answers.ts';
import { aboutEntry, cameOn, isFromApp, unsureOf } from './filled-in.ts';
import { keyOf } from './finding.ts';
import { kindOf, sizeText, type Arrived } from './paper-files.ts';
import { keysAt, pagesText } from './papers.ts';

/** What nobody has filed yet and what wasn't clear on a paper, in words for Claude. */

export const inboxText = (inbox: readonly Arrived[]): string | false =>
  bullets('In the inbox, and not filed yet:', listOf(inbox, ({ name, size, on }) => `“${withoutVin(name)}” (${sizeText(size)}, since ${formatOn(on)})`));

/** What waits for one car. Empty if nothing does. */
export function waitingText(now: CarNow, units: Units): string {
  const unclear = unclearEntries(now);
  const unseen = now.entries.filter((entry) => isFromApp(entry, now) && !unclear.includes(entry)).length;
  return paragraphs(
    bullets('Papers without an entry:', listOf(now.waiting, (paper) => paperLine(paper, now))),
    bullets('Entries with something that wasn’t clear on their paper:', listOf(unclear, (entry) => `${entryLine(entry, now, units)} (${aboutEntry(entry, now)})`)),
    unseen > 0 && `The app has filled in ${count(unseen, unclear.length > 0 ? 'more entry' : 'entry', unclear.length > 0 ? 'more entries' : 'entries')} from papers that were clear. Nobody has looked ${unseen > 1 ? 'them' : 'it'} over yet, and nobody has to.`,
  );
}

/** Whether the tank was full stands on no receipt, so that alone is no reason to ask. */
export const unclearEntries = ({ entries }: Pick<CarNow, 'entries'>): Entry[] => entries.filter((entry) => unsureOf(entry).some((field) => field !== 'full'));

/** '20261227T102900Z-paper: PDF “invoice.pdf”, 3 pages, since Dec 27, 2026; it begins with “QUICK LUBE / Invoice 20418”' */
export function paperLine(paper: Paper, { papers }: Pick<CarNow, 'papers'>): string {
  const pages = pagesOf(stackOf(paper, papers)).length;
  const begins = firstWords(paper);
  return [
    `${keyOf(paper)}: ${kindOf(paper.type)}${paper.name ? ` “${withoutVin(paper.name)}”` : ''}${pages > 1 ? `, ${pages} pages` : ''}, since ${cameOn(paper)}`,
    openText(paper),
    begins && `it begins with “${begins}”`,
  ].filter(Boolean).join('; ');
}

/** 'of its receipts, those on pages 3 and 5 have no entry yet (20261227T102900Z-paper#3, 20261227T102900Z-paper#5)' */
export const openText = (paper: Paper): string | false =>
  !!paper.open?.length && `of its receipts, the ${paper.open.length > 1 ? 'ones' : 'one'} on ${pagesText(paper.open)} ${paper.open.length > 1 ? 'have' : 'has'} no entry yet (${keysAt(paper, paper.open).join(', ')})`;

/** Every page of a paper with the file it is in. All photos of one invoice count as one paper. */
export const pagesOf = (stack: readonly Paper[]): { paper: Paper; page: number }[] => stack.flatMap((paper) => Array.from({ length: paper.pages ?? 1 }, (_, page) => ({ paper, page })));

const MOST_WORDS = 80;

function firstWords(paper: Paper): string {
  const words = withoutVin(rowsOf(piecesOf(paper).filter(({ page }) => page === 0)).slice(0, 4).map(({ text }) => text.replaceAll('\t', ' ')).join(' / '));
  return words.length > MOST_WORDS ? `${words.slice(0, MOST_WORDS)}…` : words;
}
