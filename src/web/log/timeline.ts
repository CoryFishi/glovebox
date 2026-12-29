import { averageUse, legOf, type Leg } from '../../core/fuel.ts';
import { formatEconomy, type Units } from '../../core/format.ts';
import { formatOn } from '../../core/days.ts';
import { happenedOn, only, type Entry, type EntryKind, type Fuel, type Mileage, type Money, type Plan, type Todo } from '../../core/records.ts';
import { listed } from '../../core/words.ts';

/** How the log is laid out: what stands together, and what folds into one line. */

/** The plan is something the owner decided, not something that happened. */
export type Logged = Exclude<Entry, Plan>;
export type LoggedKind = Exclude<EntryKind, 'plan'>;

type Small = Fuel | Mileage | Todo;
/** Somebody can put ten parts on the shopping list with one click. */
const isSmall = (entry: Logged): entry is Small => entry.kind === 'fuel' || entry.kind === 'mileage' || (entry.kind === 'to-do' && !!entry.buy);
export interface Fold {
  /** Newest first. */
  entries: Small[];
  /** The same for as long as only newer ones come along. */
  id: string;
}
export type Line = Logged | Fold;
export const isFold = (line: Line): line is Fold => 'entries' in line;

export interface Group {
  /** '2026' or '2026-12', and nothing if there is only one group. */
  of: string;
  lines: Line[];
}

/** As many as somebody sees at once. */
const FEW = 8;

/** `entries` are newest first. They stand together by year, or by month if all lies within one. */
export function groupsOf(entries: readonly Logged[], folds: boolean): Group[] {
  const years = new Set(entries.map((entry) => happenedOn(entry).slice(0, 4)));
  const long = entries.length <= FEW ? 0 : years.size > 1 ? 4 : 7;
  const [newest] = entries;
  return [...Map.groupBy(entries, (entry) => happenedOn(entry).slice(0, long))].map(([of, members]) => ({ of, lines: folds ? folded(members, newest) : members }));
}

/** Fill-ups in a row become one line, and so do entries that hold only a mileage, and what was on the shopping list. The newest entry of all stays, because its owner looks for it. */
function folded(entries: readonly Logged[], newest: Logged | undefined): Line[] {
  const lines: Line[] = [];
  let run: Small[] = [];
  const close = () => {
    const [first] = run;
    if (first) lines.push(run.length > 1 ? { entries: run, id: run.at(-1)!.id } : first);
    run = [];
  };
  for (const entry of entries) {
    if (isSmall(entry) && entry !== newest) {
      // The sum next to the fill-ups is only theirs.
      if (run[0] && (run[0].kind === 'to-do') !== (entry.kind === 'to-do')) close();
      run.push(entry);
    } else {
      close();
      lines.push(entry);
    }
  }
  close();
  return lines;
}

const many = (count: number, one: string, more: string) => count > 0 && `${count} ${count === 1 ? one : more}`;

/** '6 fill-ups, 23.1 mpg on average'. `legs` are from `legsBy`. */
export function foldText({ entries }: Fold, legs: ReadonlyMap<string, Leg>, units: Units): string {
  const fills = only(entries, 'fuel');
  const parts = [many(fills.length, 'fill-up', 'fill-ups'), many(only(entries, 'mileage').length, 'mileage reading', 'mileage readings'), many(only(entries, 'to-do').length, 'thing', 'things for the shopping list')].filter((part) => part !== false);
  const use = averageUse(fills.flatMap(({ id }) => legs.get(id) ?? []));
  return `${listed(parts)}${use === null ? '' : `, ${formatEconomy(use, units)} on average`}`;
}

/** What several cost together. Nothing if the price of one is missing, because then the sum would be wrong. */
export function sumOf({ entries }: Fold): Money | undefined {
  const fills = only(entries, 'fuel');
  const [first] = fills;
  if (!first?.cost || fills.some(({ cost }) => cost?.currency !== first.cost?.currency)) return undefined;
  return { amount: Math.round(fills.reduce((sum, { cost }) => sum + cost!.amount, 0) * 100) / 100, currency: first.cost.currency };
}

/** 'December' */
export const monthOf = (day: string): string => new Date(`${day.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' });

/** 'December' or '2026' */
export const groupName = (of: string): string => (of.length < 7 ? of : monthOf(of));

/** 'Dec 11' where the year stands above it, 'Dec 11, 2026' where nothing does. Empty if nobody knows more than what stands there. */
export function dayIn(day: string, of: string): string {
  if (of === '' || !day.startsWith(of)) return formatOn(day);
  if (day === of) return '';
  return day.length === 7 ? monthOf(day) : formatOn(day).replace(/, \d{4}$/, '');
}

/** What each fill-up says about the fuel economy, by its id. Some can't tell any. */
export function legsBy(entries: readonly Entry[]): ReadonlyMap<string, Leg> {
  const fills = only(entries, 'fuel');
  return new Map(fills.flatMap(({ id }, index) => {
    const leg = legOf(fills.slice(index));
    return leg ? [[id, leg] as const] : [];
  }));
}
