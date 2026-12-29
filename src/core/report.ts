import { describeCode } from './codes.ts';
import { codesNow, codesOf, findingsOf, headlineOf, untold, type CodeNow } from './compare.ts';
import { costsOf, type Costs } from './costs.ts';
import { dayOf, formatOn } from './days.ts';
import { shoppingText } from './finder/for-claude.ts';
import { carePlanText, causesText, entryLine, mileageText, noticedText, signatureNote, suggestionLine } from './for-claude.ts';
import { formatDay, formatEconomy, formatMoment, formatMoney, formatRange, formatReading, type Units } from './format.ts';
import { averageUse, legsOf, trendOf } from './fuel.ts';
import { openNoticed, unsureText } from './logbook.ts';
import { choiceOf, type Choice } from './looks.ts';
import { whyNoCheckUp, type CarNow } from './now.ts';
import { problemsOf, type Problem } from './places.ts';
import { SHOWN, type Unit } from './readings.ts';
import { happenedOn, only, type CheckUp, type Entry } from './records.ts';
import { listed, lower } from './words.ts';

const MOST_COLUMNS = 8;
const MOST_ENTRIES = 40;
const MOST_TANKS = 12;

const REQUEST = 'This is my car, and I’d like your help with it. Please tell me what this says about it and how sure you are, what has changed over time, and what to do or check first, starting with whatever is free or cheap.';
const MANNER = 'I’m not a mechanic, so please use plain words. Ask me if you need to know more, such as noises, smells, when it happens or recent repairs.';

const LIMITS = [
  'Glovebox reads the engine and emissions data every car has to share. It can’t see airbag, brake (ABS), steering or body codes, so “no codes” says nothing about those.',
  'A code says where the car noticed something. It isn’t a diagnosis, and neither is anything Glovebox suggests or says stands out: those are simple rules of thumb.',
  'What the car didn’t answer or nobody logged is unknown. That is no good news and no bad news.',
];

interface Options {
  /** Puts the owner's request on top, for pasting into a chat. */
  ask?: boolean;
  /** What the owner wants to know, instead of what is asked by default. */
  question?: string;
  /** What belongs to this question. */
  about?: string | undefined;
}

/** Everything that is known about a car as text, the most important first. */
export function carReport(now: CarNow, units: Units, { ask = false, question, about }: Options = {}): string {
  const { car, checkUps: [latest, ...earlier] } = now;
  const request = question ? `This is my car, and I have a question about it: ${question.trim()} Please say how sure you are, and start with whatever is free or cheap.` : REQUEST;
  const parts = [
    (ask || question) && `${request} ${MANNER}`,
    section('What the question is about', about?.trim() ?? false),
    `# ${car.name}`,
    car.nickname && `Its owner calls it “${car.nickname}”.`,
    car.pretend && PRETEND,
    aboutCar(now, units),
    section('What Glovebox suggests today', now.suggestions.length > 0 && `The most important first. “You” is the owner.\n\n${now.suggestions.map(suggestionLine).join('\n')}`),
    now.later.length > 0 && `Put off by the owner for now: ${now.later.map(({ title }) => lower(title)).join('; ')}.`,
    section('What the owner noticed and still goes on', openNoticed(now.entries).map((entry) => noticedText(entry, now, units)).join('\n')),
    latest ? checkUpText(latest, now, units, earlier.length === 0)
      : now.takesAdapter ? 'No check-up has been saved for this car yet, so nothing is known from its computers.'
      : `Nothing is known from this car’s computers. ${whyNoCheckUp(now.looks)}`,
    aboutLog(now, units),
    (ask || question) && unfiledText(now),
    section('Care plan', carePlanText(now, units)),
    section('Shopping list', shoppingText(now, units)),
    section('Fuel economy', aboutFuel(now.entries, units)),
    section('Costs, as far as they are logged', costsOf(now.entries).map(costLine).join('\n')),
    latest && section('Readings over time', earlier.length > 0 && overTime([latest, ...earlier], units, 1)),
    `## What this can’t show\n\n${LIMITS.map((limit) => `- ${limit}`).join('\n')}`,
  ];
  return parts.filter(Boolean).join('\n\n') + '\n';
}

const PRETEND = 'This is a pretend car from Glovebox’s demo. None of it comes from a real car.';

/** No heading without something below it. */
const section = (title: string, content: string | false | null): string | false => !!content && `## ${title}\n\n${content}`;

const DRIVEN: Record<Choice, string> = {
  three: 'three cylinders in a row', four: 'four cylinders in a row', 'straight-six': 'six cylinders in a row', six: 'a V6', eight: 'a V8', diesel: 'a diesel engine',
  hybrid: 'an engine and an electric motor', 'plug-in': 'an engine and an electric motor with a battery that charges from a plug', electric: 'an electric motor',
};

function aboutCar({ car, looks, care, verdict }: CarNow, units: Units): string {
  const { model, plan, since, today } = care;
  const engine = model?.engines.find(({ id }) => id === plan?.engine);
  const lines = [
    `Today is ${formatOn(today)}. In short: ${lower(verdict.text)}.`,
    `Mileage: ${mileageText(care, units)}.`,
    engine ? `Engine: ${engine.name}.`
      : model?.engines.length ? `Engine: the owner hasn’t said which one it is. ${model.engines.map(({ name, tell }) => `${name}: ${tell}`).join(' ')}`
      : !model && looks.electric ? `Engine: none, because it runs on electricity alone, going by ${car.looks ? 'what the owner chose' : 'its name'}.`
      : !model && (car.looks ? `Engine: ${DRIVEN[choiceOf(looks)]}, going by what the owner chose.` : `Engine: not known. Glovebox draws it with ${DRIVEN[choiceOf(looks)]}, which is only a guess from the name.`),
    plan?.since ? `On the road since ${formatOn(plan.since)}.` : since ? `On the road since about ${since.slice(0, 4)}, going by its model year.` : 'Nobody has said since when it is on the road.',
    plan?.use === 'hard' ? (model ? 'Hard use, so the shorter intervals count.' : 'Hard use, as the owner says.') : plan?.use ? 'Normal use, as the owner says.' : model && `The owner hasn’t said if it has a hard life (${model.hard}), so the plan assumes normal use.`,
    model && `Owner’s manual: ${model.manual.url}`,
  ];
  return lines.filter(Boolean).map((line) => `- ${line}`).join('\n');
}

const NOT_LISTED: [Entry['kind'], string][] = [['fuel', 'fill-ups'], ['mileage', 'mileage readings'], ['check-up', 'check-ups']];

function aboutLog(now: CarNow, units: Units): string {
  const entries = now.entries.filter((entry) => ['work', 'noticed', 'asked', 'note'].includes(entry.kind) || (entry.kind === 'to-do' && entry.done));
  if (entries.length === 0) return 'Nobody has logged any work on this car or anything they noticed, so what was done to it is unknown.';
  const more = entries.slice(MOST_ENTRIES);
  const others = NOT_LISTED.filter(([kind]) => now.entries.some((entry) => entry.kind === kind)).map(([, name]) => name);
  const about = [
    signatureNote(now.entries.filter((entry) => entries.includes(entry) || entry.kind === 'to-do')),
    more.length > 0 && `${more.length} older ${more.length === 1 ? 'entry is' : 'entries are'} left out here, back to ${formatOn(happenedOn(more.at(-1)!))}.`,
    others.length > 0 && `The log also has ${listed(others)}, which are left out of this list.`,
  ].filter(Boolean);
  return ['## The log, newest first', entries.slice(0, MOST_ENTRIES).map((entry) => `- ${entryLine(entry, now, units)}${fromPaperText(entry)}`).join('\n'), about.join(' ')].filter(Boolean).join('\n\n');
}

const fromPaperText = (entry: Entry): string => (unsureText(entry) ? ` (Filled in from a receipt. ${unsureText(entry)})` : '');

/** The log can lack what stands on these. The connector shows them to Claude, so its report doesn't need this. */
const unfiledText = ({ waiting }: CarNow): string | false =>
  waiting.length > 0 && `${waiting.length === 1 ? 'One paper in Glovebox, such as a receipt, has' : `${waiting.length} papers in Glovebox, such as receipts, have`} no entry yet, so the log may lack what ${waiting.length === 1 ? 'it says' : 'they say'}.`;

function aboutFuel(entries: readonly Entry[], units: Units): string | false {
  const legs = legsOf(entries);
  const average = averageUse(legs);
  if (average === null) return false;
  const trend = trendOf(legs);
  const percent = Math.round(Math.abs(trend ?? 0) * 100);
  const tanks = legs.slice(-MOST_TANKS).reverse().map(({ on, use }) => `${formatEconomy(use, units)} (${formatOn(on)})`);
  return [
    `${formatEconomy(average, units)} on average since ${formatOn(only(entries, 'fuel').at(-1)!.on)}.`,
    trend !== null && (percent < 3 ? ' The last three tanks were like the ones before.' : ` The last three tanks took ${percent}% ${trend > 0 ? 'more' : 'less'} than the ones before.`),
    ` From one full tank to the next, newest first: ${tanks.join(', ')}.`,
  ].filter(Boolean).join('');
}

/** Nothing logged is not the same as nothing spent. */
const costLine = ({ year, currency, work, fuel }: Costs) =>
  `- ${year}: ${[work > 0 && `${formatMoney({ amount: work, currency })} for work`, fuel > 0 && `${formatMoney({ amount: fuel, currency })} for fuel`].filter(Boolean).join(', ')}`;

/** One of the car's check-ups, judged by those before it. The readings are left out where a table shows them anyway. */
export function checkUpText(checkUp: CheckUp, now: CarNow, units: Units, withReadings = true): string {
  const index = now.checkUps.indexOf(checkUp);
  const earlier = now.checkUps.slice(index + 1);
  const codes = codesNow(checkUp, earlier);
  const findings = findingsOf(checkUp, earlier, units);
  // What the owner has ruled out since then counts for the newest one only.
  const problems = index === 0 ? now.problems : problemsOf(checkUp, earlier, units, now.looks);
  const parts = [
    `## Check-up on ${formatMoment(checkUp.at)}`,
    `${headlineOf(checkUp, earlier, units).text}. ${engineText(checkUp)}`,
    codes.length > 0 && `Codes:\n${codes.map(codeLine).join('\n')}`,
    ...silence(checkUp),
    checkUp.freezeFrame && `When ${checkUp.freezeFrame.code} was stored: ${valuesText(checkUp.freezeFrame.readings, units)}.`,
    findings.length > 0 && `Stands out:\n${findings.map(({ text }) => `- ${text}`).join('\n')}`,
    problems.length > 0 && `Where Glovebox tells the owner to look (its own rules of thumb, not from the car and not a diagnosis):\n${problems.map((problem, place) => `${place + 1}. ${problemText(problem, now)}`).join('\n')}`,
    testsText(checkUp),
    withReadings && `Readings (average, and lowest to highest where it moved):\n${readingLines(checkUp, units)}`,
    `Car software: ${checkUp.software.join(', ') || 'not reported'}. Standard: ${checkUp.standard === 'newer' ? 'OBD on UDS (SAE J1979-2)' : 'OBD-II (SAE J1979)'}.`,
  ];
  return parts.filter(Boolean).join('\n\n');
}

/** The unfinished ones are among what stands out. */
function testsText({ selfTests }: CheckUp): string | false {
  const finished = Object.entries(selfTests ?? {}).filter(([, done]) => done).map(([name]) => lower(name));
  return finished.length > 0 && `Self-tests that finished: ${listed(finished)}.`;
}

/** What the car didn't answer. */
function silence(checkUp: CheckUp): (string | false)[] {
  const missing = untold(checkUp);
  return [
    missing.length > 0 && `The car didn’t answer when asked for its ${listed(missing)} codes, so there may be some.`,
    checkUp.warningLight === null && 'The car didn’t say if its warning light is on.',
    checkUp.selfTests === null && 'The car didn’t say if its self-tests are finished.',
  ];
}

export function engineText({ engine, warm }: CheckUp): string {
  const doing = {
    off: 'The engine was off',
    idling: 'The engine was idling',
    running: 'The engine was running above idle',
    driving: 'The car was moving',
    'on and off': 'The engine switched on and off by itself, as hybrids do',
    unknown: 'The car didn’t report its engine speed',
  }[engine];
  return doing + (warm === null ? '.' : warm ? ' and warmed up.' : ' and still cold.');
}

/** What is different between two check-ups, and what was done to the car in between. */
export function comparisonText(newer: CheckUp, older: CheckUp, now: CarNow, units: Units): string {
  const { car, entries } = now;
  const changes = [...newCodes(newer, older), ...findingsOf(newer, [older], units).filter(({ look }) => !look).map(({ text }) => text)];
  const [from, to] = [dayOf(older.at), dayOf(newer.at)];
  const between = entries.filter((entry) => (entry.kind === 'work' || entry.kind === 'noticed') && happenedOn(entry) >= from && happenedOn(entry) <= to);
  const parts = [
    `# ${car.name}: ${formatDay(newer.at)} compared with ${formatDay(older.at)}`,
    car.pretend && PRETEND,
    changes.length > 0 ? `What changed:\n${changes.map((text) => `- ${text}`).join('\n')}` : 'Nothing changed enough to mention.',
    between.length > 0 ? `Logged between them, newest first:\n${between.map((entry) => `- ${entryLine(entry, now, units)}`).join('\n')}` : 'No work was logged between them, and nothing that the owner noticed.',
    overTime([newer, older], units, 2),
  ];
  return parts.filter(Boolean).join('\n\n');
}

/** Only those the older check-up asked for as well. What the car kept to itself then can't be called new now. */
function newCodes(newer: CheckUp, older: CheckUp): string[] {
  const before = codesOf(older);
  return [...codesOf(newer)].flatMap(([code, list]) => {
    const was = before.get(code);
    if (was) return was === list ? [] : `${code} went from ${was} to ${list}: ${describeCode(code)}.`;
    return older.codes[list] === null ? [] : `${code} (${list}) is new: ${describeCode(code)}.`;
  });
}

const codeLine = ({ code, meaning, state, since }: CodeNow) => `- ${code} (${state}, first seen ${formatDay(since)}): ${meaning}`;

/** 'Engine runs lean (P0171): intake hose. …', and below that what it can be and how the owner can tell. */
function problemText({ title, codes, main, suspects, ruledOut, driving, note }: Problem, now: CarNow): string {
  const found = codes.length > 0 ? ` (${codes.map(({ code }) => code).join(', ')})` : '';
  const lines = [
    [`${title}${found}${main ? `: ${lower(main.name)}` : ''}.`, driving?.text, note].filter(Boolean).join(' '),
    ruledOut.length > 0 && `Checked by the owner, and not the cause: ${ruledOut.map(lower).join('; ')}.`,
    suspects.length > 0 && `${ruledOut.length > 0 ? 'Usual suspects that are left' : 'Usual suspects'}, the easiest to check first:\n${causesText(suspects.map(({ place, ...cause }) => ({ ...cause, place: place?.id ?? null })), now)}`,
    suspects.length === 0 && ruledOut.length > 0 && 'None of the usual suspects is left, so a shop should look at it.',
  ];
  return lines.filter(Boolean).join('\n').replaceAll('\n', '\n   ');
}

const label = (name: string, unit: Unit) => (unit === 'λ' ? `${name} (1.00 is ideal)` : name);

/** '0.5 V (0.1 to 0.8 V)' */
function readingText(checkUp: CheckUp, { id, unit }: (typeof SHOWN)[number], units: Units, withRange: boolean): string | null {
  const reading = checkUp.readings[id];
  if (!reading) return null;
  const average = formatReading(id, reading.average, unit, units);
  const range = formatRange(id, reading.low, reading.high, unit, units);
  return withRange && range !== average ? `${average} (${range})` : average;
}

const readingLines = (checkUp: CheckUp, units: Units): string =>
  SHOWN.flatMap((shown) => {
    const text = readingText(checkUp, shown, units, true);
    return text === null ? [] : `- ${label(shown.name, shown.unit)}: ${text}`;
  }).join('\n');

const valuesText = (values: Record<string, number>, units: Units): string =>
  SHOWN.flatMap(({ id, name, unit }) => {
    const value = values[id];
    return value === undefined ? [] : `${lower(label(name, unit))} ${formatReading(id, value, unit, units)}`;
  }).join(', ');

/** A table with the newest check-up first. The first `ranges` columns also get the lowest and the highest. */
function overTime(all: CheckUp[], units: Units, ranges: number): string {
  const checkUps = all.slice(0, MOST_COLUMNS);
  const row = (name: string, cells: string[]) => `| ${[name, ...cells].join(' | ')} |`;
  const readings = SHOWN.filter(({ id }) => checkUps.some((checkUp) => checkUp.readings[id])).map((shown) =>
    row(label(shown.name, shown.unit), checkUps.map((checkUp, index) => readingText(checkUp, shown, units, index < ranges) ?? 'not reported')),
  );
  const table = [
    row('Check-up', checkUps.map(({ at }, index) => `${index + 1}: ${formatDay(at)}`)),
    `|${' --- |'.repeat(checkUps.length + 1)}`,
    row('Engine', checkUps.map(({ engine, warm }) => engine + (warm === null ? '' : warm ? ', warm' : ', cold'))),
    row('Codes', checkUps.map(codesCell)),
    ...readings,
  ].join('\n');
  const left = all.length - checkUps.length;
  return [
    'Averages of a few seconds. In brackets, the lowest and the highest where it moved.',
    table,
    left > 0 && `${left} older ${left === 1 ? 'check-up is' : 'check-ups are'} not in the table.`,
  ].filter(Boolean).join('\n\n');
}

function codesCell(checkUp: CheckUp): string {
  const codes = [...codesOf(checkUp)].map(([code, list]) => `${code} (${list})`);
  if (codes.length > 0) return codes.join(', ');
  return checkUp.codes.stored === null ? 'no answer' : 'none';
}
