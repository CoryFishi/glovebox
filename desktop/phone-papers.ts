import type { IncomingMessage } from 'node:http';
import { setTimeout as pause } from 'node:timers/promises';
import { typeOf } from '../src/core/papers/file-type.ts';
import type { Arrival } from './phone.ts';

/** page.js has the same limit and says so before it sends anything. */
const LARGEST = 50 * 1024 * 1024;
/** More than anybody photographs at once. After that the owner needs a new code. */
const MOST = 100;
const MOST_BYTES = 500 * 1024 * 1024;
/** How long a phone waits for news before it asks again. */
const PATIENCE = 25_000;

/** What the app can open afterwards. HEIC isn't among it, and a phone sends JPEG instead where it can. */
const TAKEN = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', 'application/pdf']);

interface Sent {
  /** The page it came from. No other phone hears about it. */
  visit: string;
  name: string;
  hasArrived: boolean;
  /** What became of it, as soon as somebody has said so. */
  text: string | null;
  /** Whether it was put away. */
  safe: Promise<boolean>;
}

/** What the page on the phone is told: everything that has arrived from it, the first one first. */
export interface PhoneNews {
  /** The page sends this back the next time, and only hears from the door once there is more. */
  seen: number;
  isOver: boolean;
  papers: { id: string; name: string; text: string | null }[];
}

/** Everything that comes in through one door. It is only in memory until `take` has it. */
export function incoming(take: (arrival: Arrival) => Promise<void>) {
  const papers = new Map<string, Sent>();
  let room = MOST_BYTES;
  let changes = 0;
  let change = Promise.withResolvers<void>();
  let isOver = false;

  function tell(): void {
    changes += 1;
    change.resolve();
    change = Promise.withResolvers();
  }

  /** Gives back the status for the phone, which only listens once it has sent everything. */
  async function receive(request: IncomingMessage, visit: string, id: string, name: string): Promise<number> {
    // A phone that didn't hear that a photo has arrived sends it again.
    const known = papers.get(id);
    const size = Number(request.headers['content-length']);
    // Without a size it might never end.
    const refusal = !(size <= LARGEST) ? 413 : papers.size >= MOST || size > room ? 507 : null;
    const isWanted = !known && !refusal;
    const parts: Buffer[] = [];
    if (isWanted) room -= size;
    try {
      for await (const part of request as AsyncIterable<Buffer>) if (isWanted) parts.push(part);
    } catch {
      // The connection broke, so nobody hears this answer.
      return 400;
    } finally {
      if (isWanted) room += size;
    }
    if (!known && refusal) return refusal;
    const bytes = Buffer.concat(parts);
    // A picture or a PDF tells what it is right at the beginning.
    const type = typeOf(bytes.subarray(0, 1100));
    if (!known && !TAKEN.has(type)) return 415;
    const paper = known ?? papers.get(id) ?? put(visit, { id, name, type, bytes });
    return (await paper.safe) ? 200 : 500;
  }

  function put(visit: string, arrival: Arrival): Sent {
    const { id, name, bytes } = arrival;
    const safe = take(arrival).then(
      () => {
        paper.hasArrived = true;
        tell();
        return true;
      },
      () => {
        // The owner can send it again.
        papers.delete(id);
        room += bytes.length;
        return false;
      },
    );
    const paper: Sent = { visit, name, hasArrived: false, text: null, safe };
    papers.set(id, paper);
    room -= bytes.length;
    return paper;
  }

  /** Waits a while if the phone knows everything already. */
  async function news(visit: string, seen: string): Promise<PhoneNews> {
    if (seen === String(changes) && !isOver) await Promise.race([change.promise, pause(PATIENCE, null, { ref: false })]);
    const mine = [...papers].filter(([, paper]) => paper.visit === visit && paper.hasArrived);
    return { seen: changes, isOver, papers: mine.map(([id, { name, text }]) => ({ id, name, text })) };
  }

  function say(id: string, text: string): void {
    const paper = papers.get(id);
    if (!paper) return;
    paper.text = text;
    tell();
  }

  /** Phones that wait for news hear that there won't be any more. */
  function end(): void {
    isOver = true;
    tell();
  }

  return { receive, news, say, end };
}
