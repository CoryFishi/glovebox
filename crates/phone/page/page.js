/**
 * What happens on the owner's phone. The app sends this file as it is, so it only uses what every phone's
 * browser knows, and nothing that browsers keep from pages without https:, such as crypto.randomUUID.
 */

/** crates/core/src/papers/file_type.rs has the same limit. */
const LARGEST = 50 * 1024 * 1024;
/** When nothing moves for so long the connection is broken, even if the phone hasn't noticed. */
const SILENCE = 20_000;
/** Without news the computer answers after 25 seconds. */
const PATIENCE = 35_000;
/** For an answer that comes at once if the computer is there. */
const SOON = 6000;

/** What to do about something the computer doesn't take. */
const REFUSED = {
  413: 'This file is too large. Take a photo of it instead.',
  415: 'Glovebox can’t read this kind of file. Take a photo of it instead.',
  500: 'Your computer couldn’t save this. Look at Glovebox there, then send it again.',
  507: 'That was more than fits through one code. Press “Use your phone” on your computer again and scan the new code.',
};
const LOST = 'Your phone can’t open this file any more. Take or choose it again.';
const NEW_CODE = 'press “Use your phone” on your computer again and scan the new code.';
const CLOSED = 'Glovebox has closed this page.';

const byId = (id) => document.getElementById(id);
/** Everything that was sent from this page, by its id. `state` is 'waiting', 'sending', 'arrived' or 'failed'. */
const papers = new Map();
const queue = [];
/** What a pause waits for besides its time. */
const sleepers = new Set();
let isSending = false;
let isOutOfReach = false;
let isClosed = false;
let note = '';
let poll = null;

/** Only this tab remembers it, and some browsers don't let a page do even that. */
const memory = {
  get: (key) => {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      sessionStorage.setItem(key, value);
    } catch {
      // It works without.
    }
  },
};

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** Stays the same when the page loads again, so that it can ask what has arrived so far. */
const visit = memory.get('visit') ?? newId();
memory.set('visit', visit);

byId('photo').onclick = () => {
  memory.set('camera', String(Date.now()));
  byId('camera').click();
};
byId('files').onclick = () => byId('chooser').click();
byId('camera').onchange = (event) => add(event.target, true);
byId('chooser').onchange = (event) => add(event.target, false);
byId('camera').oncancel = () => {
  // Nobody is that fast. Android does this when the browser may not use the camera.
  if (Date.now() - Number(memory.get('camera')) < 700) note = 'Didn’t the camera open? Then take the photos with your camera app, and press “Choose files” here.';
  memory.set('camera', '');
  sumUp();
};

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) lookAgain();
});
addEventListener('online', lookAgain);

if (memory.get('camera')) note = 'Your phone had to load this page again. If a photo isn’t in the list, take it again.';
memory.set('camera', '');
sumUp();
void listen();

function add(input, isPhoto) {
  const files = [...input.files];
  // Otherwise choosing the same file again would do nothing.
  input.value = '';
  memory.set('camera', '');
  note = '';
  for (const file of files) {
    const paper = newPaper(newId(), isPhoto || /^image\.\w+$/.test(file.name) ? photoName(file) : file.name);
    paper.file = file;
    paper.row.querySelector('button').onclick = () => send(paper);
    send(paper);
    void drawSmall(paper);
  }
}

/** An iPhone calls every photo image.jpg, and Android gives it a long number. */
function photoName({ name }) {
  const photos = [...papers.values()].filter((paper) => paper.name.startsWith('Photo '));
  return `Photo ${photos.length + 1}${/\.\w+$/.exec(name)?.[0] ?? '.jpg'}`;
}

function newPaper(id, name) {
  const row = byId('paper').content.firstElementChild.cloneNode(true);
  row.querySelector('.soft').textContent = name.replace(/\.\w+$/, '');
  const paper = { id, name, row, state: 'waiting', file: null };
  papers.set(id, paper);
  // The last one comes first, where the owner looks for it.
  byId('papers').prepend(row);
  return paper;
}

function show(paper, state, text) {
  paper.state = state;
  paper.row.dataset.state = state;
  write(paper.row.querySelector('.text'), text);
  paper.row.querySelector('button').hidden = text !== REFUSED[500];
  sumUp();
}

function send(paper) {
  show(paper, 'waiting', 'Waiting');
  queue.push(paper);
  void sendAll();
}

/** One after the other, so that the pages of a receipt arrive in their order. */
async function sendAll() {
  if (isSending) return;
  isSending = true;
  for (let paper = queue.shift(); paper; paper = queue.shift()) await deliver(paper);
  isSending = false;
}

async function deliver(paper) {
  const { id, name, file, row } = paper;
  if (file.size > LARGEST) return show(paper, 'failed', REFUSED[413]);
  for (let tries = 0; !isClosed; tries += 1) {
    row.style.setProperty('--sent', '0');
    show(paper, 'sending', 'Sending');
    const { status } = await ask('POST', `papers/${visit}/${id}?name=${encodeURIComponent(name)}`, SILENCE, file, (share) => row.style.setProperty('--sent', share)).answer;
    // It can have arrived although the answer got lost.
    if (paper.state === 'arrived') return;
    if (status === 200) return show(paper, 'arrived', 'Arrived');
    if (REFUSED[status]) return show(paper, 'failed', REFUSED[status]);
    if (status === 410) break;
    if (!(await canRead(file))) return show(paper, 'failed', LOST);
    show(paper, 'waiting', 'The connection broke. This goes out again by itself.');
    // Then this one won't hear anything either.
    poll?.stop();
    await pause(1000 * Math.min(2 ** tries, 8));
    if (paper.state === 'arrived') return;
  }
  show(paper, 'failed', 'Not sent');
}

/** Hears what became of the photos, and whether the door is still open. */
async function listen() {
  for (let seen = '', failed = 0; !isClosed; ) {
    poll = ask('GET', `news/${visit}/${seen}`, seen === '' ? SOON : PATIENCE);
    const { status, text } = await poll.answer;
    if (status === 200) {
      const news = JSON.parse(text);
      seen = news.seen;
      failed = 0;
      for (const { id, name, text } of news.papers) show(papers.get(id) ?? newPaper(id, name), 'arrived', text ?? 'Arrived');
      if (isOutOfReach) wake();
      isOutOfReach = false;
      isClosed = news.isOver;
    } else if (status === 404) {
      isClosed = true;
    } else {
      // Without a number the computer doesn't wait for news, so that the page knows at once when it is back.
      seen = '';
      failed += 1;
      // Once is normal after the phone was asleep.
      isOutOfReach = failed > 1;
      sumUp();
      await pause(Math.min(500 * failed, 5000));
    }
    sumUp();
  }
  wake();
}

/** The connection of a phone that was asleep often looks alive and isn't. */
function lookAgain() {
  poll?.stop();
  wake();
}

/** One request to the computer. The status is 0 if no answer came. `silence` is how long nothing may move. */
function ask(method, address, silence, body = null, onProgress = () => {}) {
  const request = new XMLHttpRequest();
  const answer = new Promise((resolve) => {
    let timer = setTimeout(() => request.abort(), silence);
    request.upload.onprogress = ({ loaded }) => {
      clearTimeout(timer);
      timer = setTimeout(() => request.abort(), silence);
      onProgress(loaded / body.size);
    };
    request.onloadend = () => {
      clearTimeout(timer);
      resolve({ status: request.status, text: request.responseText });
    };
  });
  request.open(method, address);
  request.send(body);
  return { answer, stop: () => request.abort() };
}

const canRead = (file) => file.slice(0, 1).arrayBuffer().then(() => true, () => false);

function pause(time) {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      sleepers.delete(done);
      resolve();
    };
    const timer = setTimeout(done, time);
    sleepers.add(done);
  });
}

function wake() {
  for (const done of [...sleepers]) done();
}

/** Without it one photo looks like the next, because they have no real names. */
async function drawSmall({ file, row }) {
  const canvas = row.querySelector('canvas');
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const [width, height] = [image.naturalWidth * scale, image.naturalHeight * scale];
    canvas.getContext('2d').drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    canvas.hidden = false;
  } catch {
    // A PDF, or a picture this phone can't draw. It keeps the sheet of paper.
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

/** What the page says at the top. */
function sumUp() {
  const all = [...papers.values()];
  const arrived = all.filter(({ state }) => state === 'arrived').length;
  const isBusy = all.some(({ state }) => state === 'waiting' || state === 'sending');
  const [verdict, advice] = inShort(all.length, arrived, isBusy);
  write(byId('verdict'), verdict);
  write(byId('advice'), advice);
  byId('summary').classList.toggle('done', all.length > 0 && arrived === all.length && !isClosed && !isOutOfReach);
  byId('example').toggleAttribute('hidden', all.length > 0 || isClosed);
  byId('buttons').hidden = isClosed;
}

function inShort(all, arrived, isBusy) {
  const soFar = arrived > 0 ? `${arrived} of ${all} ${arrived === 1 ? 'has' : 'have'} arrived.` : all === 1 ? 'It hasn’t arrived.' : 'None of them have arrived.';
  if (isClosed) {
    if (all === 0) return [CLOSED, `To send receipts, ${NEW_CODE}`];
    return [CLOSED, arrived === all ? `Everything has arrived. To send more, ${NEW_CODE}` : `${soFar} To send the rest, ${NEW_CODE}`];
  }
  if (isOutOfReach) return ['Your phone can’t reach your computer. It keeps trying.', `Both have to be in the same Wi-Fi. If the code is gone, ${NEW_CODE}`];
  if (all === 0) return ['They go straight to Glovebox on your computer.', note || 'Lay each page flat, in good light, and get all of it in the picture. Leave the code open on your computer until you’re done.'];
  if (isBusy) return [arrived > 0 ? soFar : all === 1 ? 'On its way.' : 'On their way.', note || 'You can take the next photo already.'];
  if (arrived < all) return [soFar, note || `The list says what to do${all === 1 ? '' : ' about the others'}.`];
  return [`${all === 1 ? 'It’s' : all === 2 ? 'Both are' : `All ${all} are`} on your computer.`, note || 'Is there a second page? Take the next photo. When you’re done, just close this page.'];
}

/** Only what is new, because a screen reader reads out every change. A number stays with the word before it, as in 'March 14'. */
function write(element, text) {
  const shown = text.replace(/ (?=\d)/g, '\u00a0');
  if (element.textContent !== shown) element.textContent = shown;
}
