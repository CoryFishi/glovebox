import type { JobId } from '../jobs.ts';
import type { Money } from '../records.ts';
import { jobsWanted } from './job-words.ts';
import type { About, Row, Said, Visit } from './paper.ts';
import { adviceOf } from './visit-advice.ts';
import { behindCar, carOn, nameOther } from './visit-car.ts';
import { CREATED, dayOf, daysIn, OPENED } from './visit-day.ts';
import { fuelOn } from './visit-fuel.ts';
import { apart, withoutEarlier } from './visit-halves.ts';
import { itemsOf } from './visit-items.ts';
import { jobsOf, withPads } from './visit-jobs.ts';
import { isBill, isOffer, isOrder, isStoreOn, kindOf, topicOf, tradeOf } from './visit-kind.ts';
import { linesOf } from './visit-lines.ts';
import { mileageOn } from './visit-mileage.ts';
import { amountsIn, chargedIn, costOf, type Bill } from './visit-money.ts';
import { isLogged, isNamed, isNote, mileageIn, noted } from './visit-note.ts';
import { numberOf } from './visit-number.ts';
import { othersOf } from './visit-others.ts';
import { goodsIn, isLaborPaid, meantBy, partsOf, sideOf, withoutReturned } from './visit-parts.ts';
import { shopOf } from './visit-shop.ts';
import { asideIn, isNoName } from './visit-private.ts';
import { pilesOf, type Pile } from './visit-split.ts';
import { toldIn, type Told } from './visit-told.ts';
import { vinEndOf } from './visit-vin.ts';
import { headingsOf, zonesOf } from './visit-zones.ts';

/** What the pages of a file say. They can be one long invoice or a stack of receipts. */
export const visitsIn = (rows: readonly Row[], about: About): Visit[] => (isReport(rows) ? [reportOn(rows)] : pilesOf(rows, about).map((pile) => visitOn(pile, about)));

const SELLER = /\b(?:car ?fax|auto ?check|nmvtis|vinaudit|clearvin)\b/i;
/** What is sold about a used car has the days and miles of many years, and explains words like 'total loss'. Garages that only tell such a company about their work name it once or twice, and they want to be paid. */
const isReport = (rows: readonly Row[]): boolean =>
  rows.filter(({ text }) => SELLER.test(text)).length > 3 && rows.some(({ text }) => /\bvehicle history|\bhistory report/i.test(text)) && !rows.some(({ text }) => /\b(?:total|balance|amount due)\b[^a-z]*\d\.\d\d(?!\d)/i.test(text));

/** Only which car it is about. */
function reportOn(rows: readonly Row[]): Visit {
  const lines = linesOf(rows);
  const [car, vinEnd] = [carOn(lines), vinEndOf(lines)];
  return { pages: [...new Set(rows.map(({ page }) => page))], is: 'other', jobs: [], others: [], parts: [], advice: [], ...(vinEnd && { vinEnd }), ...(car && { car }) };
}

/** What the customer wrote before stands below the answer of the shop. */
function withoutQuote(rows: readonly Row[]): readonly Row[] {
  const at = rows.findIndex(({ text }) => /\bwrote:\s*$|^\W*original message\W*$/i.test(text));
  return rows.slice(0, Math.max(at, 0)).some(({ text }) => /\d\.\d\d(?!\d)|\$ ?\d/.test(text)) ? rows.slice(0, at) : rows;
}

/** 'Front brake service, choose one', and below it three kinds of pads. A letter has it all in a sentence: 'Front pads would be $412.' */
function offeredIn(told: readonly Told[], jobs: readonly JobId[]): JobId[] {
  const inWords = jobs.length > 0 ? [] : told.filter(({ is, text }) => is === 'wants' && /[$£€] ?\d/.test(text)).flatMap(({ text }) => jobsWanted(text));
  if (inWords.length > 0) return [...new Set(inWords)];
  const side = jobs.includes('front-pads') || jobs.includes('rear-pads') ? undefined : sideOf(told.filter(({ is }) => is === 'did' || is === 'named').map(({ text }) => text));
  return side ? [...jobs, side] : [...jobs];
}

/** What nobody wanted can stand above the total and cost more than the whole bill. That says nothing against the total. */
function costWithout(told: readonly Told[], bill: Bill, about: About, cost: Said<Money>): Said<Money> {
  const refused = [...Map.groupBy(told, ({ item }) => item)].filter(([, its]) => its.every(({ is, zone }) => is === 'wants' || zone === 'advice'));
  const lines = new Set(refused.flatMap(([{ parts, amount }]) => [...parts.map(({ place }) => place.line), ...(amount ? [amount.line] : [])]));
  const rest = costOf({ ...bill, amounts: bill.amounts.filter(({ line, kind }) => kind !== 'item' || !lines.has(line)) }, about);
  return rest?.sure && rest.value.amount === cost.value.amount ? rest : cost;
}

function visitOn({ pages, rows }: Pile, about: About): Visit {
  const lines = linesOf(apart(withoutEarlier(withoutQuote(rows))));
  const fuel = fuelOn(lines, about);
  const amounts = amountsIn(lines);
  const offer = isOffer(lines, amounts);
  const isPlan = isOrder(lines, amounts);
  const shop = shopOf(lines, about);
  const car = carOn(lines, shop?.value);
  const bill = { lines, amounts, fuel: fuel?.cost, isOffer: offer === 'yes' };
  const days = daysIn(lines, about);
  const [on, stood, total, vinEnd, number] = [
    dayOf(days, about, offer === 'yes' ? CREATED : isPlan ? OPENED : undefined), mileageOn(lines, about, lines.find(({ pieces }) => car?.from.some((piece) => pieces.includes(piece)))), costOf(bill, about), vinEndOf(lines), numberOf(lines),
  ];
  const isOwed = offer !== 'yes' && isBill(lines, amounts);
  const items = itemsOf(lines, amounts, isOwed ? chargedIn(bill) : undefined);
  const isOwn = offer === 'no' && isNote({ lines, items, amounts, shop });
  const odometer = isOwn ? mileageIn(lines, stood, about, car) : stood;
  const headings = headingsOf(items, amounts, offer === 'yes').filter((one) => !isOwn || !isNamed(one));
  const zones = zonesOf({ items, amounts, headings, isEstimate: offer === 'yes', isBill: isOwed, aside: asideIn(items, new Set(days.map(({ line }) => line)), { ...(car && { car }), ...(shop && { shop }) }) });
  const sentences = toldIn(items, zones, new Set(headings.map(({ item }) => item)), { days, on, odometer, units: about.units });
  const told = isOwn && (on || odometer) ? noted(sentences, car, isLogged(on, odometer, about)) : sentences;
  const cost = total && !total.sure ? costWithout(told, bill, about, total) : total;
  const topic = topicOf(lines, items, amounts);
  const trade = tradeOf(lines);
  const is = offer === 'yes' ? 'estimate' : kindOf({ lines, items, amounts, told, hasOdometer: odometer !== undefined, hasFuel: fuel !== undefined, isOrder: isPlan, topic, trade });
  const isWork = is === 'work';
  // A certificate or a printout names many parts, but sells none.
  const sold = is === 'other' || is === 'fuel' || topic || trade === 'wash' || trade === 'tow' ? [] : goodsIn({ items, told, zones, lines, amounts, isStore: is === 'parts', isFitted: isWork && isStoreOn(lines, odometer !== undefined) });
  const [goods, bought] = [withoutReturned(sold, items), new Set(sold.map(({ item }) => item))];
  const enough = new Set(meantBy(goods));
  const jobs = isWork ? withPads(jobsOf({ told, topic, trade, enough, isDoubtful: offer === 'maybe', isOrder: isPlan }), told) : [];
  const shortened = (said: Said<string>): Said<string> => ({ ...said, value: behindCar(said.value, car) });
  const others = isWork || is === 'estimate' ? othersOf({ told, goods, bought, amounts, trade, shop: shop?.value, hasLabor: isLaborPaid(items, bought, amounts), isTested: topic !== undefined && topic.job !== 'look-over', isOffer: is === 'estimate', hasJobs: jobs.length > 0 }).map(shortened).filter(({ value }) => value && !isNoName(value, car)) : [];
  const advice = isWork ? adviceOf({ lines, told, done: new Set(jobs.map(({ value }) => value)), others: others.map(({ value }) => value), topic }, about) : [];
  const meant = is === 'parts' ? [...enough] : is === 'estimate' ? offeredIn(told, jobsOf({ told, topic: undefined, trade, enough, isDoubtful: false, isOrder: false }).map(({ value }) => value)) : undefined;
  // The work on two cars has no place in the log of one of them.
  const priced = items.filter(({ price, isSum }) => price !== undefined && !isSum).map(({ line }) => line.at);
  const isShared = isWork && car !== undefined && nameOther(lines.slice(Math.min(...priced), Math.max(...priced) + 1), car);
  const doubted = <T>(said: Said<T>): Said<T> => (isShared ? { ...said, sure: false } : said);
  return {
    pages, is, ...(on && { on }), ...(odometer && { odometer: doubted(odometer) }), ...(shop && { shop }), ...(cost && { cost: doubted(cost) }), jobs: jobs.map(doubted), others: others.map(doubted),
    parts: partsOf(goods, isWork ? told : []).map(shortened).filter(({ value }) => !isNoName(value, car)).map(doubted), advice, ...(meant && { meant }),
    ...(vinEnd && { vinEnd }), ...(car && { car }), ...(number && { number }), ...(fuel && is === 'fuel' && { liters: fuel.liters }),
  };
}
