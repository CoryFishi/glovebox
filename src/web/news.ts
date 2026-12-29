import { changesOf, codesOf, rulesOfThumb, type Change, type Noticed, type Rule } from '../core/compare.ts';
import type { Units } from '../core/format.ts';
import { SHOWN } from '../core/readings.ts';
import type { CheckUp } from '../core/records.ts';

/** What a check-up added to the car's story: 'P0171 confirmed, warning light on'. */

const VALUES: Partial<Record<Rule, string>> = {
  lean: 'fuel correction',
  rich: 'fuel correction',
  overheating: 'coolant',
  overcharging: '12-volt system',
  'not-charging': '12-volt system',
  'low-battery': '12-volt battery',
};

/** `earlier` is newest first. */
export function newsOf(checkUp: CheckUp, earlier: CheckUp[], units: Units): string {
  const [previous, ...before] = earlier;
  const now = codesOf(checkUp);
  const then = previous ? codesOf(previous) : new Map<string, string>();
  const [codes, were] = [[...now.keys()], [...then.keys()]];
  const news: string[] = [];

  if (checkUp.codes.stored === null) news.push('the car didn’t give its codes');
  const add = (list: string[], what: string) => list.length > 0 && news.push(`${some(list)} ${what}`);
  add(codes.filter((code) => !then.has(code)), previous ? 'new' : 'already there');
  add(codes.filter((code) => then.get(code) === 'pending' && now.get(code) === 'stored'), 'confirmed');
  add(codes.filter((code) => then.get(code) === 'stored' && now.get(code) === 'permanent'), 'cleared');
  // A list the car kept quiet about doesn't mean its codes are gone.
  add(were.filter((code) => !now.has(code) && checkUp.codes[then.get(code) as keyof CheckUp['codes']] !== null), 'gone');

  if (checkUp.warningLight !== null && checkUp.warningLight !== (previous?.warningLight ?? false)) news.push(`warning light ${checkUp.warningLight ? 'on' : 'off'}`);

  const unusual = rulesOfThumb(checkUp, units).filter(({ rule }) => VALUES[rule]);
  const wasUnusual = new Set(previous ? rulesOfThumb(previous, units).map(({ rule }) => rule) : []);
  const at = ({ rule, value }: Noticed) => `${VALUES[rule]} at ${value}`;
  news.push(...new Set(unusual.filter(({ rule }) => !wasUnusual.has(rule)).map(at)));

  if (previous) {
    // A slow creep is news once, when it has gone far enough. What it led to is told above.
    const known = new Set(changesOf(previous, before).map(directionOf));
    const moved = changesOf(checkUp, earlier).filter((change) => !known.has(directionOf(change)) && !(unusual.length > 0 && isPartOf(change, unusual)));
    news.push(...moved.slice(0, 2).map((change) => `${nameOf(change.id)} ${change.now > change.before ? 'up' : 'down'}`));
    if (moved.length > 2) news.push(`${moved.length - 2} more ${moved.length === 3 ? 'reading' : 'readings'} moved`);
  }

  if (news.length === 0 && codes.length > 0) news.push(`${some(codes)} still there`);
  if (news.length === 0 && unusual[0]) news.push(`${VALUES[unusual[0].rule]} still at ${unusual[0].value}`);
  if (news.length === 0) news.push('nothing stood out');
  const text = (previous ? news : ['first check-up', ...news]).join(', ');
  return text[0]!.toUpperCase() + text.slice(1);
}

const directionOf = ({ id, before, now }: Change) => `${id} ${Math.sign(now - before)}`;

const isPartOf = ({ id }: Change, unusual: Noticed[]) =>
  unusual.some(({ rule }) => (rule === 'lean' || rule === 'rich' ? id.includes('_trim_') : rule === 'overheating' ? id === 'coolant' : id === 'voltage'));

function nameOf(id: string): string {
  const name = SHOWN.find((shown) => shown.id === id)?.name ?? id;
  return name[0]!.toLowerCase() + name.slice(1);
}

/** 'P0171, P0174 and 2 more' */
function some(codes: string[]): string {
  const [shown, more] = [codes.slice(0, 3), codes.length - 3];
  if (more > 0) return `${shown.join(', ')} and ${more} more`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : (shown[0] ?? '');
}
