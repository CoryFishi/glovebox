import type { Piece } from '../../core/records.ts';
import type { Read, Turn } from './recognize.ts';
import { columnsIn, parted, wordsIn, type Span } from './recognize-columns.ts';
import { bendAt, cutOut, TALL, withHalf, type Dots } from './recognize-cut.ts';
import { linesIn } from './recognize-lines.ts';
import { placed, type Strip } from './recognize-strips.ts';
import { signsIn, STEP, textOf, type Sign } from './recognize-text.ts';

/** What the networks do. They get a picture as numbers, all of its blue before the green and the red. */
export interface Networks {
  /** How likely each dot is print. The sides have to be multiples of 32. */
  find(input: Float32Array, width: number, height: number): Promise<Float32Array>;
  /** The same, but worse and in a third of the time. */
  glance(input: Float32Array, width: number, height: number): Promise<Float32Array>;
  /** For each step along a line of print, how likely each letter is. */
  read(input: Float32Array, width: number): Promise<Float32Array>;
  /** The same, but better and in five times the time. */
  readAgain(input: Float32Array, width: number): Promise<Float32Array>;
}

/** Words next to each other in a line of print, and what was read there. */
interface Stretch {
  /** The whole line, and how many dots long it is. */
  cut: Float32Array;
  long: number;
  words: Span[];
  signs: Sign[];
}

/**
 * What reading a page may cost, in dots that `read` gets: less than three seconds on a fast computer. It isn't a time,
 * so that a slow device reads the same.
 */
const MOST = 85_000;
/** What a dot costs that `readAgain` gets. */
const AGAIN = 5;

/** A word gets a second look if it is less sure than this. Below the second number there is nothing to read. */
const [CLEAR, HOPELESS] = [0.92, 0.001];

/** So many dots around some words help to read them. */
const [AROUND, AROUND_AGAIN] = [6, 26];
/** With less than this the networks see too little to tell what is a letter. */
const SHORTEST = 64;

/** Reads one page. */
export async function readPage(whole: Dots, page: number, networks: Networks): Promise<Read> {
  const picture = withHalf(whole);
  const { strips, turned } = await linesIn(picture, networks);
  const rows: { strip: Strip; stretches: Stretch[] }[] = [];
  for (const strip of strips) {
    const long = Math.ceil((strip.width * TALL) / strip.height);
    const cut = cutOut(picture, strip, long);
    for (const row of wordsIn(cut, long)) {
      const stretches: Stretch[] = [];
      for (const words of parted(row)) stretches.push({ cut, long, words, signs: await readPart({ cut, long }, words[0]!.from - AROUND, words.at(-1)!.to + AROUND, networks.read) });
      rows.push({ strip, stretches });
    }
  }
  await lookAgain(rows.flatMap(({ stretches }) => stretches), networks);
  const pieces = rows.flatMap(({ strip, stretches }) =>
    columnsOf(stretches).map(({ text, sure, from, to }): Piece => ({ text, page, ...boxOf(from, to, strip, picture, turned), sure: share(sure) })),
  );
  return { pieces: pieces.sort((a, b) => a.y - b.y || a.x - b.x), turned };
}

/** Reads from one dot of a line of print to another. The signs tell where they stand in the whole line. */
async function readPart({ cut, long }: Pick<Stretch, 'cut' | 'long'>, left: number, right: number, network: Networks['read']): Promise<Sign[]> {
  const [from, to] = [Math.max(0, left), Math.min(long, right)];
  const width = Math.max(SHORTEST, Math.ceil((to - from) / STEP) * STEP);
  const part = new Float32Array(3 * TALL * width);
  for (let row = 0; row < 3 * TALL; row++) part.set(cut.subarray(row * long + from, row * long + to), row * width);
  return signsIn(await network(part, width)).map((sign) => ({ ...sign, at: from + (sign.at + 0.5) * STEP }));
}

/** Reads what it isn't sure of with the better network, the most promising words first, as long as the page may take. */
async function lookAgain(stretches: readonly Stretch[], networks: Networks): Promise<void> {
  let left = MOST - stretches.reduce((sum, { words }) => sum + words.at(-1)!.to - words[0]!.from + 2 * AROUND, 0);
  const doubts = stretches.flatMap((stretch) => doubtsIn(stretch).map((doubt) => ({ ...doubt, stretch })));
  for (const { stretch, sure, from, to } of doubts.sort((a, b) => promiseOf(b) - promiseOf(a))) {
    const inside = stretch.words.filter((word) => word.to > from && word.from < to);
    if (inside.length === 0) continue;
    const begin = Math.max(stretch.words[0]!.from - AROUND, inside[0]!.from - AROUND_AGAIN);
    const end = Math.min(stretch.words.at(-1)!.to + AROUND, inside.at(-1)!.to + AROUND_AGAIN);
    left -= AGAIN * (end - begin);
    if (left < 0) return;
    const second = (await readPart(stretch, begin, end, networks.readAgain)).filter(({ at }) => at > from && at < to);
    // It is right more often, so it doesn't have to be as sure.
    if (textOf(second).sure < sure / 2) continue;
    stretch.signs = [...stretch.signs.filter(({ at }) => at <= from), ...second, ...stretch.signs.filter(({ at }) => at >= to)];
  }
}

/** Some words, and from which dot of the line to which one they reach. */
interface Words {
  text: string;
  sure: number;
  from: number;
  to: number;
}

/** What is almost sure or hardly legible gains little from a second look. Numbers matter most on a receipt. */
const promiseOf = ({ text, sure }: Words) => sure ** 0.3 * (1 - sure) * (/\d/.test(text) ? 2 : 1);

/** The words that need a second look. Neighbors are looked at together. */
function doubtsIn({ signs }: Stretch): Words[] {
  const doubts: Words[] = [];
  let [word, from]: [Sign[], number] = [[], -Infinity];
  for (const sign of [...signs, { text: ' ', sure: 1, at: Infinity }]) {
    if (sign.text !== ' ') {
      word.push(sign);
      continue;
    }
    const { text, sure } = textOf(word);
    if (sure < CLEAR && sure > HOPELESS) {
      const last = doubts.at(-1);
      if (last?.to === from) Object.assign(last, { text: last.text + text, sure: last.sure * sure, to: sign.at });
      else doubts.push({ text, sure, from, to: sign.at });
    }
    [word, from] = [[], sign.at];
  }
  return doubts;
}

/** The text of each column in a row of words, and from where to where it reaches. */
function columnsOf(stretches: readonly Stretch[]): Words[] {
  const words = stretches.flatMap((stretch) => stretch.words);
  const signs = stretches.flatMap((stretch): Sign[] => [{ text: ' ', sure: 1, at: stretch.words[0]!.from }, ...stretch.signs]);
  // The space between two words is narrower than this, also in print where all letters are equally wide.
  const columns = columnsIn(words, Math.max(39, 1.6 * pitchOf(words, signs)));
  return columns.flatMap(({ from, to }, index) => {
    const [before, next] = [columns[index - 1]?.to ?? -Infinity, columns[index + 1]?.from ?? Infinity];
    const { text, sure } = textOf(signs.filter(({ at }) => at >= (before + from) / 2 && at < (to + next) / 2));
    return text ? [{ text, sure, from, to }] : [];
  });
}

/** How far it is from one letter to the next. */
function pitchOf(words: readonly Span[], signs: readonly Sign[]): number {
  const letters = signs.filter(({ text }) => text !== ' ').length;
  const ink = words.reduce((sum, { from, to }) => sum + to - from, 0);
  return ink / Math.max(1, letters - words.length / 4);
}

/** Where on the upright page something is, that reaches from one dot of a strip to another. */
function boxOf(first: number, last: number, strip: Strip, picture: Dots, turned: Turn): Pick<Piece, 'x' | 'y' | 'width' | 'height'> {
  const step = strip.height / TALL;
  const [from, to] = [Math.max(0, first * step), Math.min(strip.width, last * step)];
  const along = (from + to) / 2 - strip.width / 2;
  const middle = placed({ x: along, y: bendAt(strip, along / strip.width + 0.5) }, strip);
  const upright = placed({ x: middle.x - picture.width / 2, y: middle.y - picture.height / 2 }, { x: 0, y: 0, tilt: (turned * Math.PI) / 180 });
  const [width, height] = turned % 180 === 0 ? [picture.width, picture.height] : [picture.height, picture.width];
  return { x: share(0.5 + (upright.x - (to - from) / 2) / width), y: share(0.5 + (upright.y - strip.height / 2) / height), width: share((to - from) / width), height: share(strip.height / height) };
}

/** To the width of a hair. More digits would only make the records longer. */
const share = (value: number) => Math.round(value * 1e4) / 1e4;
