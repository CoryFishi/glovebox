import { dueText } from '../care.ts';
import { formatOn } from '../days.ts';
import { quoted, sentences } from '../for-claude.ts';
import { formatDistance, type Units } from '../format.ts';
import { jobOf } from '../jobs.ts';
import type { CarNow } from '../now.ts';
import { listed, lower } from '../words.ts';
import { carText, fitsOf, fitText, isNone, needsEngine, onlyText, othersText, sharedCars, sourcesOf, together, valuesOf, type Fit } from './fits.ts';
import { historyOf, type LastTime } from './last.ts';
import { allIn, boughtSince, listedOn, onList, shoppingList, supplyNamed } from './list.ts';
import { findSupplies, jobsTaking, suppliesFor, supplyOf, type Supply } from './supplies.ts';
import { ANY_BRAND } from './supply-list.ts';
import { dueTakes } from './takes.ts';
import { storeCar, storesFor } from './where.ts';

/** What fits a car, what is on its shopping list and where to get it, in whole lines for Claude. */

/** '- Oil filter: ACDelco PF47. On the list since Dec 20, 2026.' `null` if there is nothing to buy. */
export function shoppingText(now: CarNow, units: Units): string | null {
  const lines = shoppingList(now, units).map(({ todo, name, fits, others }) =>
    `- ${sentences([`${name}${fits ? `: ${orOthers(fits, others)}` : ''}`, `On the list since ${formatOn(listedOn(todo))}`, todo.by === 'claude' && 'Put there by Claude'])}`);
  return lines.length > 0 ? lines.join('\n') : null;
}

/** Everything for one car. The addresses of the stores are left out here, because there are some for each part. */
export function partsText(now: CarNow, units: Units): string {
  const { looks, care } = now;
  const due = dueTakes(now).map(({ item, takes }) => `- ${item.job.name} (${lower(dueText(item, care, units))}): ${takes.map(({ supply, fits }) => [lower(supply.name), fitText(supply, fits, units), stateOf(supply, now)].filter(Boolean).join(', ')).join('; ')}.`);
  const supplies = suppliesFor(looks);
  const fits = supplies.flatMap((supply) => {
    const known = fitsOf(supply, care);
    const text = fitText(supply, known, units);
    return text ? `- ${sentences([`${supply.name}: ${orOthers(text, othersText(supply, known))}`])}` : [];
  });
  const before = supplies.flatMap((supply) => {
    const { last } = historyOf(supply, now);
    return last ? `- ${supply.name}: ${lastText(last, units)}` : [];
  });
  return [
    `**Shopping list**\n${shoppingText(now, units) ?? 'Nothing is on it.'}`,
    due.length > 0 && `**What the owner needs for the jobs that are due now or soon**, without those for a shop\n${due.join('\n')}`,
    fits.length > 0 ? `**What fits this car**, as its owner’s manual or a maker’s catalog says\n${fits.join('\n')}` : NOBODY,
    before.length > 0 && `**What was put in last time**, as the log has it\n${before.join('\n')}`,
    engineText(now),
    'Ask for one part to get who says so, what to check before paying and the addresses of the stores. Glovebox knows no prices.',
  ].filter(Boolean).join('\n\n');
}

/** One part, by its id, its name, a number or whatever the owner calls it. */
export function partText(words: string, now: CarNow, units: Units): string {
  const exact = supplyOf(words) ?? supplyNamed(words);
  const found = exact ? [exact] : findSupplies(words, now.looks, (supply) => valuesOf(supply, now.care));
  const [supply, ...rest] = found;
  if (!supply) return [`**${words.trim()}**\nThis isn’t one of the parts Glovebox knows, so nobody has written down which one fits.`, storesText(words, now)].join('\n');
  const fits = fitsOf(supply, now.care);
  if (isNone(fits)) return `**${supply.name}**\n${sourcesText(fits).map((line) => `- ${sentences([line])}`).join('\n')}`;
  const { last, silent } = historyOf(supply, now);
  const state = stateOf(supply, now);
  const others = rest.filter((other) => allIn(words, [other.name, ...(other.words ?? [])].join(' ')));
  const lines = [
    supply.what,
    ...(fits.length > 0 ? sourcesText(fits) : [unknownText(supply, now)]),
    needsEngine(fits, now.care) && engineText(now),
    sharedText(fits),
    last && `Last time: ${lastText(last, units)}`,
    silent && `${last ? 'Since then' : 'Last time'} on ${formatOn(silent.on)}, but the log doesn’t say which one`,
    state ? `The owner has it ${state}` : 'Not on the shopping list',
    jobsText(supply, now, units),
    `Check before paying: ${supply.check.join(' ')}`,
  ];
  return [
    `**${supply.name}**`,
    ...lines.filter((line) => !!line).map((line) => `- ${sentences([line as string])}`),
    storesText(supply, now),
    others.length > 0 && `“${words.trim()}” can also mean: ${others.slice(0, 5).map(({ name }) => lower(name)).join(', ')}.`,
  ].filter(Boolean).join('\n');
}

const NOBODY = 'Nobody has written down what fits this car, so don’t name a part number from memory as if it were certain.';

const unknownText = ({ tell }: Supply, now: CarNow): string => (tell === ANY_BRAND ? tell : [NOBODY, tell, pickText(now)].filter(Boolean).join(' '));

/** 'ACDelco PF47, or PF47E or WIX 51040' */
const orOthers = (fits: string, others: string | null) => (others ? `${fits}, or ${others}` : fits);

/** 'on the list since Dec 20, 2026' */
function stateOf(supply: Supply, now: CarNow): string | null {
  const todo = onList(supply, now);
  if (todo) return `on the shopping list since ${formatOn(listedOn(todo))}`;
  const bought = boughtSince(supply, now);
  return bought && `bought already, on ${formatOn(bought)}`;
}

const lastText = ({ work: { on, odometer }, text }: LastTime, units: Units) =>
  `${quoted(text)} on ${formatOn(on)}${odometer === undefined ? '' : ` at ${formatDistance(odometer, units)}`}.`;

/** One line for each source, because it says how far it can be trusted. */
function sourcesText(fits: readonly Fit[]): string[] {
  const all = fits.flatMap((fit) => [{ fit, inPlaceOf: '' }, ...(fit.or ?? []).map((other) => ({ fit: other, inPlaceOf: fit.value }))]);
  return sourcesOf(all.map(({ fit }) => fit)).map(({ name, url }) => {
    const own = all.filter(({ fit }) => fit.source.name === name);
    const isOnePage = own.every(({ fit }) => fit.source.url === url);
    const values = own.map(({ fit, inPlaceOf }) => [
      fit.name && `${lower(fit.name)}:`,
      fit.amount ? together(fit.amount, fit.value) : fit.value,
      inPlaceOf ? `in place of ${inPlaceOf}` : lower(onlyText(fit) ?? ''),
      fit.note && `(${lower(fit.note.replace(/\.$/, ''))})`,
      !isOnePage && fit.source.url,
    ].filter(Boolean).join(' '));
    return `From ${name}${isOnePage && url ? ` (${url})` : ''}: ${values.join('; ')}`;
  });
}

function sharedText(fits: readonly Fit[]): string | false {
  const lists = sharedCars(fits);
  const texts = lists.map(({ labels, cars }) => `${lists.length > 1 ? `${listed(labels.map(lower))}: ` : ''}${cars.map(carText).join(', ')}`);
  return texts.length > 0 && `Cars that take the very same part: ${texts.join('; ')}`;
}

function engineText({ care: { model, plan } }: CarNow): string | false {
  if (!model || model.engines.length < 2 || model.engines.some(({ id }) => id === plan?.engine)) return false;
  return `The owner hasn’t said which engine it has, so ask first. ${model.engines.map(({ name, tell }) => `${name}: ${tell}`).join(' ')}`;
}

function jobsText(supply: Supply, { care }: CarNow, units: Units): string | false {
  const names = jobsTaking(supply).flatMap((id) => {
    const item = care.items.find(({ job }) => job.id === id);
    const name = lower(jobOf(id)?.name ?? '');
    const when = supply.maybe?.[id];
    return name ? [name, when && `only ${lower(when)}`, item && item.state !== 'no-record' && item.state !== 'off' && lower(dueText(item, care, units))].filter(Boolean).join(', ') : [];
  });
  return names.length > 0 && `Jobs that take it: ${names.join('; ')}`;
}

/** 'A store finds it by year 2008, make Pontiac, model Torrent. Ask the owner for the engine.' */
function pickText(now: CarNow): string {
  const { year, make, model, engine } = storeCar(now);
  const known = [year && `year ${year}`, make && `make ${make}`, model && `model ${model}`, engine && `engine ${engine}`].filter(Boolean);
  const open = [!year && 'the year', !make && 'the make', !model && 'the model', engine === null && 'the engine'].filter(Boolean);
  return sentences([known.length > 0 && `A store finds it by ${known.join(', ')}`, open.length > 0 && `Ask the owner for ${listed(open as string[])}`]);
}

function storesText(wanted: Supply | string, now: CarNow): string {
  const offers = storesFor(wanted, now).map(({ store: { name, what, tip }, link }) => `  - ${sentences([`${name}: ${lower(what)}`, tip])} ${link}`);
  return `- Stores, each with the address of its own search for this. Glovebox knows no prices:\n${offers.join('\n')}`;
}
