import { formatOn } from '../../core/days.ts';
import { formatMoney, type Units } from '../../core/format.ts';
import { entryText, unsureText } from '../../core/logbook.ts';
import { theCar, theModel } from '../../core/name.ts';
import type { Outcome } from '../../core/papers/file-paper.ts';
import type { Question } from '../../core/papers/filing.ts';
import type { Matter } from '../../core/papers/matters.ts';
import type { Visit, Written } from '../../core/papers/paper.ts';
import type { CarRecord, Paper } from '../../core/records.ts';
import { listed } from '../../core/words.ts';
import { keyOf, type Route } from '../route.ts';
import type { Stuck } from './intake.ts';
import { areHardToRead, itemOf } from './item.ts';
import type { WhyNot } from './open.ts';

/** What became of the papers that came in, in words. The owner's phone gets the same ones. */

export type News =
  /** `file` is what it was called when it came in. */
  | { is: 'filing'; outcome: Outcome; car: CarRecord; papers: readonly Paper[]; file: string }
  /** It waited until something else said what it is about. */
  | { is: 'settled'; outcome: Outcome; car: CarRecord; papers: readonly Paper[]; file: string }
  /** It was there before. */
  | { is: 'known'; car: CarRecord; papers: readonly Paper[] }
  /** It was with another car before. */
  | { is: 'moved'; car: CarRecord; papers: readonly Paper[] }
  /** A paper was about a car that wasn't in the log yet. */
  | { is: 'new-car'; car: CarRecord }
  | { is: 'stuck'; stuck: Stuck };

export interface Telling {
  units: Units;
  /** The names of all cars. */
  cars: readonly string[];
  demo: boolean;
}

/** A message can still be read with so many cars in it. */
const MOST_NAMES = 3;

/** One message for everything that came in together, and where to see it. */
export function newsOf(news: readonly News[], telling: Telling, bought = 0): { text: string; see: Route } | null {
  const added = news.flatMap((one) => (one.is === 'new-car' ? one.car : []));
  const told = newsOfPapers(news.filter(({ is }) => is !== 'new-car'), telling);
  const list = bought > 0 && `${count(bought, 'thing')} on the shopping list ${bought === 1 ? 'is' : 'are'} ticked off.`;
  const text = [added.length > 0 && `Added ${added.length > MOST_NAMES ? `${added.length} cars` : listed(added.map(({ name }) => theCar(name)))}.`, told?.text, list].filter(Boolean).join(' ');
  if (added.length === 0) return told && { ...told, text };
  return { text, see: added.length === 1 ? { demo: telling.demo, page: 'car', car: added[0]!.id } : { demo: telling.demo, page: 'papers' } };
}

function newsOfPapers(news: readonly News[], telling: Telling): { text: string; see: Route } | null {
  const [first, ...more] = news;
  if (!first) return null;
  if (more.length === 0) return { text: textOf(first, telling), see: placeOf(first, telling) };
  if (news.every(({ is }) => is === 'known')) return { text: 'You have these receipts already.', see: { demo: telling.demo, page: 'papers' } };
  const filed = news.flatMap((one) => (one.is === 'filing' ? one.outcome : []));
  const receipts = filed.filter(({ is }) => is === 'filed').length;
  const lists = listsIn(news);
  const full = lists.filter(({ added }) => added > 0);
  const rows = full.reduce((sum, { added }) => sum + added, 0);
  const vague = lists.filter(({ left }) => left.length > 0);
  const unclear = vague.flatMap(({ left }) => left);
  /** The file is named already. */
  const isSaid = full.length === 1 && full[0] === vague[0];
  const settled = news.filter(({ is }) => is === 'settled').length;
  const waiting = news.filter(({ is }) => is === 'stuck').length + filed.filter(({ is }) => is === 'asks').length + lists.filter(({ added, known }) => added + known === 0).length;
  const again = filed.filter((outcome) => outcome.is === 'kept' && outcome.again).length;
  const known = news.filter(({ is }) => is === 'known').length + lists.filter(({ added, known }) => added === 0 && known > 0).length;
  const kept = filed.filter(({ is }) => is === 'kept').length - again;
  const moved = news.find(({ is }) => is === 'moved');
  const sentences = [
    moved && textOf(moved, telling).slice(0, -1),
    receipts > 0 && `Filed ${count(receipts, 'receipt')}`,
    rows > 0 && `Added ${count(rows, 'entry', 'entries')} from ${full.length === 1 ? `“${full[0]!.file}”` : `${full.length} files`}`,
    settled > 0 && `${count(settled, 'receipt')} that waited ${settled === 1 ? 'is' : 'are'} filed now too`,
    known > 0 && `${known} ${known === 1 ? 'was' : 'were'} there already`,
    kept > 0 && `${count(kept, 'old estimate')} ${kept === 1 ? 'is' : 'are'} only kept`,
    again > 0 && (again === 1 ? '1 is only kept, like the rest of it' : `${again} are only kept, like the rest of them`),
    unclear.length > 0 && `${vague.length > 1 ? count(unclear.length, 'line') : `${linesText(unclear)}${isSaid ? '' : ` in “${vague[0]!.file}”`}`} ${unclear.length === 1 ? 'wasn’t' : 'weren’t'} clear`,
    waiting > 0 && `${waiting} ${waiting === 1 ? 'needs' : 'need'} you`,
  ].filter((sentence) => !!sentence);
  return { text: sentences.length > 0 ? `${sentences.join('. ')}.` : 'Nothing new was in there.', see: { demo: telling.demo, page: 'papers' } };
}

/** What each file with a list has brought. It can have lines for several cars. */
function listsIn(news: readonly News[]): { file: string; added: number; known: number; left: readonly Written[] }[] {
  const lists = news.flatMap((one) => (one.is === 'filing' && one.outcome.is === 'list' ? { ...one.outcome, file: one.file } : []));
  return [...Map.groupBy(lists, ({ file }) => file)].map(([file, its]) => ({
    file,
    added: its.reduce((sum, { added }) => sum + added, 0),
    known: its.reduce((sum, { known, again }) => sum + known + (again ? 1 : 0), 0),
    left: its.flatMap(({ left }) => left),
  }));
}

const count = (number: number, one: string, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;

function placeOf(news: News, { demo }: Telling): Route {
  const [paper] = 'papers' in news ? news.papers : [];
  if (news.is === 'stuck' || !paper) return { demo, page: 'papers' };
  // Hundreds of new entries are better seen in the log than on their paper. What wasn't clear only stands there.
  if ('outcome' in news && news.outcome.is === 'list' && news.outcome.left.length === 0) return { demo, page: 'car', car: news.car.id, tab: 'log' };
  return { demo, page: 'car', car: news.car.id, open: { is: 'paper', id: keyOf(paper) } };
}

export function textOf(news: News, telling: Telling): string {
  switch (news.is) {
    case 'filing': return news.outcome.is === 'asks' && areHardToRead(news.papers.map(itemOf)) ? BLURRED : outcomeText(news.outcome, news.car, news.file, telling);
    case 'settled': return `That also settled ${paperName(news.outcome, news.file)}.`;
    case 'known': return 'You have this receipt already.';
    case 'moved': return `Moved to ${theModel(news.car.name, telling.cars)}.`;
    case 'new-car': return `Added ${theCar(news.car.name)}.`;
    case 'stuck': return stuckText(news.stuck);
  }
}

function outcomeText(outcome: Outcome, car: CarRecord, file: string, telling: Telling): string {
  switch (outcome.is) {
    case 'filed': return filedText(outcome, car, telling);
    case 'asks': return outcome.question.ask === 'what' ? `Glovebox can’t tell what “${file}” is about.` : `${capital(paperName(outcome, file))} needs you: ${uncapital(ASKS[outcome.question.ask])}`;
    case 'kept': return outcome.again ? `“${file}” is only kept, like the rest of it.` : `${capital(paperName(outcome, file))} is over a year old, so it’s only kept.`;
    case 'list': return listText(outcome, file);
  }
}

const BLURRED = 'This photo is hard to read. Another one may help.';

/** The questions, as they also stand on the page. */
export const ASKS: Record<Question['ask'], string> = {
  day: 'Which day was it?',
  work: 'What was done?',
  fuel: 'How much fuel was it?',
  done: 'Was this work done?',
  fitted: 'Are the parts in the car?',
  what: 'What is this about?',
};

function filedText({ entry, known, reminders }: Extract<Outcome, { is: 'filed' }>, car: CarRecord, { units, cars }: Telling): string {
  const what = entryText(entry, units, null);
  const day = 'on' in entry && entry.on ? formatOn(entry.on) : null;
  const added = reminders.length > 0 && `${count(reminders.length, 'reminder')} added.`;
  if (known) return [`The receipt went to “${what}”${day ? ` from ${day}` : ''}.`, added].filter(Boolean).join(' ');
  const facts = [day, 'cost' in entry && entry.cost ? formatMoney(entry.cost) : null].filter((fact) => fact !== null).join(', ');
  const whose = cars.length > 1 ? ` for ${theModel(car.name, cars)}` : '';
  return [`Filed${whose}: ${ended(what)}`, facts && `${facts}.`, unsureText(entry), added].filter(Boolean).join(' ');
}

const ended = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

function listText({ added, known, left, again }: Extract<Outcome, { is: 'list' }>, file: string): string {
  if (again) return `You have “${file}” already.`;
  if (added + known === 0) return `Glovebox couldn’t make sense of “${file}”.`;
  const first = added > 0 ? `Added ${count(added, 'entry', 'entries')} from “${file}”.` : `Everything in “${file}” is in the log already.`;
  const more = [added > 0 && known > 0 && `${known} ${known === 1 ? 'was' : 'were'} there already.`, left.length > 0 && `${linesText(left)} ${left.length === 1 ? 'wasn’t' : 'weren’t'} clear.`];
  return [first, ...more].filter(Boolean).join(' ');
}

/** 'Rows 8 and 12 of “Repairs”', or '14 rows' if they are more than `most`. What is printed has no numbers: '2 lines'. */
export function linesText(lines: readonly Written[], most = 3): string {
  const rows = lines.flatMap(({ row }) => row ?? []);
  if (rows.length < lines.length) return count(lines.length, 'line');
  const [sheet, ...others] = new Set(lines.map((line) => line.sheet));
  if (rows.length > most || others.length > 0) return count(rows.length, 'row');
  return `${rows.length === 1 ? 'Row' : 'Rows'} ${listed(rows.map(String))}${sheet ? ` of “${sheet}”` : ''}`;
}

const NOUNS = { work: 'the receipt', parts: 'the receipt', fuel: 'the fuel receipt', estimate: 'the estimate', other: '' };

/** 'the estimate from Firestone' or, if nobody can tell more, 'the receipt “IMG_2031.jpg”' */
export function paperName(about: { matter: Matter } | Outcome, file: string): string {
  const visit = 'matter' in about && about.matter.is === 'visit' ? about.matter.visit : null;
  if (!visit || visit.is === 'other') return `“${file}”`;
  const from = originOf(visit);
  return `${NOUNS[visit.is]} ${from ? `from ${from}` : `“${file}”`}`;
}

/** The shop, or else the day. */
const originOf = ({ shop, on }: Visit): string | null => (shop?.sure ? shop.value : on?.sure ? formatOn(on.value) : null);

/** What is in the way of something that came in. */
export function stuckText({ why, names, isBlurred }: Stuck): string {
  const file = names[0] ?? '';
  switch (why.is) {
    case 'car': {
      if (isBlurred) return BLURRED;
      const matter = why.matters[0]!;
      const several = why.matters.length > 1 && `${why.matters.length} receipts in “${file}”`;
      if (why.which.other) return `${several ? `${several} are` : `${capital(paperName({ matter }, file))} is`} for ${withArticle(why.which.other)}, which isn’t in your Glovebox yet.`;
      if (several) return `Which car are the ${several} for?`;
      // The name of a photo says nothing to anyone.
      const isUnnamed = matter.is === 'visit' && (matter.visit.is === 'other' || !originOf(matter.visit));
      return isUnnamed ? 'Which car is this for?' : `Which car is ${paperName({ matter }, file)} for?`;
    }
    case 'shut': return SHUT[why.why](file);
    case 'long': return `“${file}” has ${why.pages} pages, which is a lot for a receipt.`;
    case 'reader': return 'Glovebox couldn’t load the part that reads photos. Check your connection and try again.';
    case 'full': return `There is no room left to keep “${file}”. Make some, then try again.`;
  }
}

const SHUT: Record<WhyNot | 'held', (file: string) => string> = {
  empty: (file) => `“${file}” is empty.`,
  'too-large': (file) => `“${file}” is larger than 50 MB, so Glovebox can’t open it.`,
  damaged: (file) => `“${file}” is damaged. Try to get it once more from where it came.`,
  locked: (file) => `“${file}” needs a password. Save it without one, then add it again.`,
  packed: (file) => `Glovebox can’t unpack “${file}”. Unpack it yourself, then add what is in it.`,
  unknown: (file) => `Glovebox can’t open “${file}”. It reads photos, PDFs, spreadsheets, e-mails and texts.`,
  held: (file) => `Another program still has “${file}” open. Close it there, then try again.`,
};

const withArticle = (name: string) => `${/^[aeio]/i.test(name) ? 'an' : 'a'} ${name}`;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const uncapital = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
