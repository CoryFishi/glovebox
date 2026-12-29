import { core } from '../core.ts';
import { papers } from '../papers.ts';
import type { CarNow } from '../now.ts';
import type { Entry, NoticedEntry, Paper, Todo, Work } from '../records.ts';
import type { Answers, Question } from './filing.ts';
import type { Matter } from './matters.ts';
import type { About, Written } from './paper.ts';

/** Files everything that a paper is about, and says what came of it. */
/** `papers` are ids. */
export type Outcome = {
  papers: readonly string[];
} & (
/** `known`: the log had it before, so the paper only went to it. `reminders`: what the shop's advice was worth. */
{
  is: 'filed';
  entry: Entry;
  known: boolean;
  reminders: readonly Todo[];
  matter: Matter;
} | {
  is: 'asks';
  question: Question;
  matter: Matter;
}
/** Nobody has to do anything about it, such as an old estimate. `again`: its owner has said so about another photo of it, or has deleted what is on it. */
| {
  is: 'kept';
  matter: Matter;
  again?: true;
}
/** `again`: the log had the same file before, and lines of it aren't there any more. */
| {
  is: 'list';
  added: number;
  known: number;
  left: readonly Written[];
  again?: true;
});
export interface Filing {
  /** All entries that have to be saved, new and changed ones. */
  entries: Entry[];
  /** The papers as they have to be saved. */
  papers: Paper[];
  /** The same papers with everything on them still waiting, for whoever takes it back. */
  unfiled: Paper[];
  outcomes: Outcome[];
}
/** What is known about something that would ask otherwise. */
type Told = ReadonlyMap<Matter, Answers>;
/**
 * For one car. `papers` has the record of each file that the matters are about, in the same order. `isAll` is false if
 * there is more in the files than these matters.
 */
export const filePaper: (matters: readonly Matter[], papers: readonly Paper[], now: CarNow, about: About, at: Date, isAll?: boolean, told?: Told) => Filing = papers.of('papers/file-paper', 'filePaper');
/** Files a paper that came in alone. What another one has said about the same visit before, and its owner didn't want, stays away. */
export const fileNext: (matters: readonly Matter[], papers: readonly Paper[], now: CarNow, about: About, at: Date, isAll?: boolean, told?: Told) => Filing = papers.of('papers/file-paper', 'fileNext');
/**
 * With another photo or the PDF of the same invoice, everything it is about is made out anew, because now it may be
 * clearer. `old` is what was made from it before and has to go. An entry never turns back into a question, and what its
 * owner has said or done stays. `replaced` are the papers that the log had about it, if these aren't the same.
 */
export const fileAnew: (matters: readonly Matter[], papers: readonly Paper[], now: CarNow, about: About, isAll?: boolean, replaced?: readonly Paper[]) => {
  filing: Filing;
  old: Entry[];
} = papers.of('papers/file-paper', 'fileAnew');
/** Files each of these photos on its own. An entry that its owner has had a hand in stays as it is, with the photo that it has the most in common with. */
export const fileApart: (stack: readonly Paper[], now: CarNow, about: About) => {
  filing: Filing;
  old: Entry[];
} = papers.of('papers/file-paper', 'fileApart');
/**
 * What is open again once these are gone and the log keeps the others: problems that only they had fixed, and reminders
 * that were ticked off with them.
 */
export const openWithout: (gone: readonly Entry[], others: readonly Entry[], now: CarNow) => (NoticedEntry | Todo)[] = core.of('papers/file-paper', 'openWithout');
/** Each of these places once, in the order in which they come on the paper. */
export const allPlaces: (...places: readonly (readonly number[])[]) => number[] = papers.of('papers/file-paper', 'allPlaces');
/** Something on a paper that waits for its owner. */
export interface Waiting {
  matter: Matter;
  papers: Paper[];
  /** `null` if everything is clear by now. */
  question: Question | null;
  /** The entry of the log that it belongs to, if there is one by now. */
  fits: Entry | null;
  /** Something else on the same page waits too. */
  sharesPage: boolean;
  /** What else on these papers waits. */
  others?: readonly Matter[] | undefined;
}
/** What waits on a paper from `now.waiting`. It is made out anew, because the log may know more by now. */
export const waitingOn: (paper: Paper, now: CarNow, about: About, at: Date) => Waiting[] = papers.of('papers/file-paper', 'waitingOn');
/** `open` of a paper, also if it doesn't say so itself. One that Claude has added doesn't. */
export const openOn: (paper: Paper, now: CarNow, about: About, at: Date) => readonly number[] = papers.of('papers/file-paper', 'openOn');
/** Where a page waits if everything on it is to wait again that has no entry. */
export const openAgain: (page: number, paper: Paper, now: CarNow, about: About, at: Date) => number[] = papers.of('papers/file-paper', 'openAgain');
/** What is known about an entry, maybe before there is one. */
export type Facts = Pick<Entry, 'kind'> & Partial<Pick<Work, 'on' | 'odometer' | 'shop' | 'cost' | 'jobs'> & Pick<Todo, 'text' | 'job'>>;
/** Which of the receipts at these places on a paper an entry is about. */
export const placeFor: (facts: Facts, places: readonly [number, ...number[]], paper: Paper, now: CarNow, about: About, at: Date) => number = papers.of('papers/file-paper', 'placeFor');
/** Files what the log has the answer to by now, such as the estimate for work that has been done since. */
export const fileSettled: (papers: readonly Paper[], now: CarNow, about: About, at: Date) => Filing[] = papers.of('papers/file-paper', 'fileSettled');
/** What is still open after these answers. Whoever asks has to keep them until nothing is, because a paper can't. */
export const stillAsks: ({ matter, papers }: Waiting, answers: Answers, now: CarNow, at: Date) => Question | null = papers.of('papers/file-paper', 'stillAsks');
/** Files what waited, now that its owner has said more about it. With `about`, what they have taken out of its entry before stays out. */
export const fileAnswered: (waiting: Waiting, answers: Answers, now: CarNow, at: Date, about?: About) => Filing = papers.of('papers/file-paper', 'fileAnswered');
/** The papers of something that doesn't wait any more, as far as that changes them. With `isWholePage`, nothing on its page does. */
export const withoutOpen: ({ matter, papers, others }: Waiting, at: Date, isWholePage?: boolean) => Paper[] = papers.of('papers/file-paper', 'withoutOpen');
/** What Glovebox made from these papers alone and nobody has had a hand in since. It can be made anew when another page comes in. */
export const madeFrom: (papers: readonly Pick<Paper, 'id'>[], entries: readonly Entry[]) => Entry[] = papers.of('papers/file-paper', 'madeFrom');
/** Whether nothing about it has changed since. An id has the second in which it was made. */
export const isAsMade: (entry: Entry) => boolean = papers.of('papers/file-paper', 'isAsMade');
