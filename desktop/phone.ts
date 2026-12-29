import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type IncomingMessage, type RequestListener, type Server, type ServerResponse } from 'node:http';
import { setTimeout as pause } from 'node:timers/promises';
import { homeAddresses } from './phone-address.ts';
import { FILES } from './phone-page.ts';
import { incoming } from './phone-papers.ts';

/** Something the owner's phone has sent. */
export interface Arrival {
  /** Which one it was, for `say`. */
  id: string;
  /** As the phone calls it, so it can be anything. */
  name: string;
  /** Told from its content. */
  type: string;
  bytes: Uint8Array;
}

export interface Door {
  /** What the phone has to open. It is only good until the door closes. */
  address: string;
  /** The same in other networks of this computer, most often none. For a phone that can't open the first one. */
  others: string[];
  /** Tells the phone what became of something it has sent: 'Oil and filter changed, March 14'. */
  say(id: string, text: string): void;
  close(): Promise<void>;
}

export interface DoorOptions {
  /** Puts it away safely. The phone only hears that it arrived after this. */
  take(arrival: Arrival): Promise<void>;
  /** A phone has opened the page. */
  onVisit?: () => void;
  /** It closed by itself, most often because nobody used it for a while. */
  onClose?: () => void;
  /** Which address of this computer to listen on. Tests only use 127.0.0.1. */
  host?: string;
}

/** After this time without a new page or photo it closes. A page that is only open doesn't count. */
const UNUSED = 15 * 60_000;
/** Nobody guesses the secret. This only ends the noise. */
const WRONG_TRIES = 50;
/** What is on its way when the door closes has so long to arrive. */
const LAST_CALL = 3000;

/** The page gets nothing but its own files, and nobody else gets the page. */
const HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

interface Answer {
  status: number;
  type?: string;
  content?: string | Buffer;
}

/** Lets a phone in the same network send photos and PDFs, for as long as the owner has it open. */
export async function openDoor({ take, onVisit, onClose, host }: DoorOptions): Promise<Door> {
  const secret = randomBytes(16).toString('base64url');
  const papers = incoming(take);
  const underWay = new Set<Promise<unknown>>();
  let wrongTries = 0;
  let closing: Promise<void> | null = null;
  let timer: NodeJS.Timeout | undefined;

  const servers = await listen(host ? [host] : await homeAddresses(), (request, response) => {
    const done = once(response, 'close').catch(() => {}).finally(() => underWay.delete(done));
    underWay.add(done);
    void answerTo(request)
      .catch((): Answer => ({ status: 500 }))
      // Every photo gets a connection of its own, because an iPhone can stumble over one that has been idle.
      .then((answer) => reply(response, answer, request.method !== 'GET' || closing !== null));
  });
  const [address, ...others] = servers.map(({ at }) => `http://${at}/${secret}/`);
  if (!address) throw new Error('This computer isn’t in your home network right now. Connect it to the same Wi-Fi as your phone, then try again.');
  use();
  return { address, others, say: papers.say, close };

  async function answerTo(request: IncomingMessage): Promise<Answer> {
    const { socket, headers, method, url = '' } = request;
    const [path = '', query = ''] = url.split('?');
    const [, given = '', ...rest] = path.split('/');
    const here = `${socket.localAddress}:${socket.localPort}`;
    // Any other name would be a website that claims to live at this address.
    if (headers.host !== here || !isSame(given, secret)) {
      // Browsers ask for these by themselves.
      if (!/^(favicon|apple-touch-icon)/.test(given)) wrongTries += 1;
      if (wrongTries > WRONG_TRIES) closeItself();
      return { status: 404 };
    }
    const [what = '', visit = '', last = ''] = rest;
    if (method === 'GET' && what === 'news' && isId(visit)) return { status: 200, type: 'application/json', content: JSON.stringify(await papers.news(visit, last)) };
    if (closing) return { status: 410 };
    const file = method === 'GET' && rest.length === 1 && FILES.get(what);
    if (file) {
      if (what === '') onVisit?.();
      if (what === '') use();
      return { status: 200, ...file };
    }
    if (method !== 'POST' || what !== 'papers' || !isId(visit) || !isId(last) || headers.origin !== `http://${here}`) return { status: 404 };
    use();
    const name = new URLSearchParams(query).get('name')?.slice(0, 200) || 'Photo';
    const status = await papers.receive(request, visit, last, name);
    use();
    return { status };
  }

  function use(): void {
    clearTimeout(timer);
    if (!closing) timer = setTimeout(closeItself, UNUSED);
  }

  function closeItself(): void {
    if (closing) return;
    void close();
    onClose?.();
  }

  function close(): Promise<void> {
    closing ??= shut();
    return closing;
  }

  async function shut(): Promise<void> {
    clearTimeout(timer);
    for (const { server } of servers) server.close();
    papers.end();
    await Promise.race([Promise.all(underWay), pause(LAST_CALL, null, { ref: false })]);
    for (const { server } of servers) server.closeAllConnections();
  }
}

/** One server for each address, so that no other network gets to see them. Leaves out an address that is gone by now. */
async function listen(hosts: string[], answer: RequestListener): Promise<{ server: Server; at: string }[]> {
  const opened = hosts.map(async (host) => {
    const server = createServer(answer);
    // Not HTTP, such as a browser that tries https: first. The sooner it is over, the sooner that comes the right way.
    server.on('clientError', (_, socket) => socket.destroy());
    // Without a listener, a problem of the network would end the whole app.
    server.on('error', () => {});
    // A phone that went out of reach doesn't say goodbye. One that waits for news is quiet for 25 seconds.
    server.setTimeout(40_000);
    server.maxConnections = 50;
    for (let tries = 0; tries < 10; tries += 1) {
      // Browsers refuse some ports below this, and Windows keeps a few of the others for itself.
      const port = randomInt(20_000, 60_000);
      if (await once(server.listen(port, host), 'listening').then(() => true, () => false)) return [{ server, at: `${host}:${port}` }];
    }
    return [];
  });
  return (await Promise.all(opened)).flat();
}

function reply(response: ServerResponse, { status, type, content = '' }: Answer, isLast: boolean): void {
  response.writeHead(status, { ...HEADERS, 'Content-Length': Buffer.byteLength(content), ...(type && { 'Content-Type': type }), ...(isLast && { Connection: 'close' }) });
  response.end(content);
}

/** What the page has made up to tell its photos apart. */
const isId = (text: string): boolean => /^[\w-]{8,40}$/.test(text);

/** Takes the same time wherever the two differ. */
const isSame = (a: string, b: string): boolean => timingSafeEqual(digest(a), digest(b));
const digest = (text: string) => createHash('sha256').update(text).digest();
