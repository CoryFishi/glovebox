import { codesNow, codesOf, findingsOf, headlineOf, type CodeNow } from './compare.ts';
import { formatDay, formatMoment, formatRange, formatReading, type Units } from './format.ts';
import { SHOWN, type Unit } from './readings.ts';
import type { CarRecord, CheckUp, Note } from './records.ts';

const MOST_COLUMNS = 8;

const REQUEST = `This is my car, and I'd like your help with it. Please tell me what this data suggests and how sure you are, what has changed over time, and what to check first, starting with whatever is free or cheap. Ask me if you need to know more, such as noises, smells, when it happens or recent repairs.`;

const LIMITS = `What this can't show: Glovebox reads the engine and emissions data every car has to share. It can't see airbag, brake (ABS), steering or body codes, so "no codes" says nothing about those. Average readings come from watching the car for a few seconds. "Stands out" is based on simple rules of thumb and is not a diagnosis.`;

/** A car's history as text. `ask` puts the owner's request on top, for pasting into a chat. */
export function carReport(car: CarRecord, checkUps: CheckUp[], notes: Note[], units: Units, ask = false): string {
  const [latest, ...earlier] = checkUps;
  const parts = [
    ask && REQUEST,
    `# ${car.name}`,
    car.pretend && "This is a pretend car from Glovebox's demo. None of it comes from a real car.",
    latest ? checkUpText(latest, earlier, units) : 'No check-up has been saved for this car yet.',
    earlier.length > 0 && latest && `## Over time\n\n${historyTable(checkUps.slice(0, MOST_COLUMNS), units)}`,
    checkUps.length > MOST_COLUMNS && `${checkUps.length - MOST_COLUMNS} older check-ups are not in the table.`,
    notes.length > 0 && `## Notes\n\n${notes.map(noteLine).join('\n')}`,
    LIMITS,
  ];
  return parts.filter(Boolean).join('\n\n') + '\n';
}

export function checkUpText(checkUp: CheckUp, earlier: CheckUp[], units: Units): string {
  const codes = codesNow(checkUp, earlier);
  const missing = Object.entries(checkUp.codes).filter(([, list]) => list === null).map(([name]) => name);
  const findings = findingsOf(checkUp, earlier, units);
  const tests = Object.entries(checkUp.selfTests ?? {});
  const parts = [
    `## Check-up on ${formatMoment(checkUp.at)}`,
    `${headlineOf(checkUp, earlier, units).text}. ${engineText(checkUp)}`,
    codes.length > 0 && `Codes:\n${codes.map(codeLine).join('\n')}`,
    missing.length > 0 && `The car didn't answer when asked for its ${missing.join(' and ')} codes, so there may be some.`,
    checkUp.freezeFrame && `When ${checkUp.freezeFrame.code} was stored:\n${valueLines(checkUp.freezeFrame.readings, units)}`,
    findings.length > 0 && `Stands out:\n${findings.map(({ text }) => `- ${text}`).join('\n')}`,
    tests.length > 0 && `Self-tests: ${tests.map(([name, done]) => `${name.toLowerCase()} ${done ? 'finished' : 'not finished'}`).join(', ')}.`,
    `Readings (average, and lowest to highest where it moved):\n${readingLines(checkUp, units)}`,
    `Car software: ${checkUp.software.join(', ') || 'not reported'}. Standard: ${checkUp.standard === 'newer' ? 'OBD on UDS (SAE J1979-2)' : 'OBD-II (SAE J1979)'}.`,
  ];
  return parts.filter(Boolean).join('\n\n');
}

export function engineText({ engine, warm }: CheckUp): string {
  const doing = {
    off: 'The engine was off',
    idling: 'The engine was idling',
    running: 'The engine was running above idle',
    driving: 'The car was moving',
    'on and off': 'The engine switched on and off by itself, as hybrids do',
    unknown: "The car didn't report its engine speed",
  }[engine];
  return doing + (warm === null ? '.' : warm ? ' and warmed up.' : ' and still cold.');
}

const codeLine = ({ code, meaning, state, since }: CodeNow) => `- ${code} (${state}, first seen ${formatDay(since)}): ${meaning}`;

const noteLine = ({ at, by, text }: Note) => `- ${formatDay(at)}, ${by === 'claude' ? 'Claude' : 'owner'}: ${text.replaceAll('\n', ' ')}`;

const label = (name: string, unit: Unit) => (unit === 'λ' ? `${name} (1.00 is ideal)` : name);

function readingLines(checkUp: CheckUp, units: Units): string {
  return SHOWN.flatMap(({ id, name, unit }) => {
    const reading = checkUp.readings[id];
    if (!reading) return [];
    const average = formatReading(id, reading.average, unit, units);
    const range = formatRange(id, reading.low, reading.high, unit, units);
    return `- ${label(name, unit)}: ${average}${range === average ? '' : ` (${range})`}`;
  }).join('\n');
}

const valueLines = (values: Record<string, number>, units: Units) =>
  SHOWN.flatMap(({ id, name, unit }) => {
    const value = values[id];
    return value === undefined ? [] : `- ${label(name, unit)}: ${formatReading(id, value, unit, units)}`;
  }).join('\n');

function historyTable(checkUps: CheckUp[], units: Units): string {
  const row = (name: string, cells: string[]) => `| ${[name, ...cells].join(' | ')} |`;
  const readings = SHOWN.filter(({ id }) => checkUps.some((checkUp) => checkUp.readings[id])).map(({ id, name, unit }) =>
    row(
      label(name, unit),
      checkUps.map(({ readings }) => (readings[id] ? formatReading(id, readings[id].average, unit, units) : 'not reported')),
    ),
  );
  return [
    row('Check-up', checkUps.map(({ at }, index) => `${index + 1}: ${formatDay(at)}`)),
    `|${' --- |'.repeat(checkUps.length + 1)}`,
    row('Engine', checkUps.map(({ engine, warm }) => engine + (warm === null ? '' : warm ? ', warm' : ', cold'))),
    row('Codes', checkUps.map(codesCell)),
    ...readings,
  ].join('\n');
}

function codesCell(checkUp: CheckUp): string {
  const codes = [...codesOf(checkUp)].map(([code, list]) => `${code} (${list})`);
  if (codes.length > 0) return codes.join(', ');
  return checkUp.codes.stored === null ? 'no answer' : 'none';
}
