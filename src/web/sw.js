/** Lets the page open without reception, because cars are often parked where there is none. */

// All of these are filled in by the build, so every version brings its own files.
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
/**
 * Folders with large files that not everybody needs: the 3D cars, and what reads papers. Only what was used before is
 * kept, and each folder has a cache whose name changes with its content.
 */
const KEPT = { '__KEPT__': '' };
/** The files in these folders that have their version in their name. */
const NAMED = ['__NAMED__'];

const absolute = (file) => new URL(file, location.href).href;
const page = absolute('./');
const files = new Set(FILES.map(absolute));
const kept = Object.entries(KEPT).map(([folder, cache]) => ({ folder: absolute(folder), cache }));
const named = NAMED.map(absolute);
/** 'scan/pdf-CKdSeODh.js' becomes 'scan/pdf.js'. */
const withoutVersion = (address) => address.replace(/-[\w-]{8}(\.\w+)$/, '$1');

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      // The page itself has no version in its name, so it must not come from the browser's own cache.
      .then((cache) => cache.addAll([new Request(page, { cache: 'reload' }), ...files]))
      .then(renewKept)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  const current = [VERSION, ...kept.map(({ cache }) => cache)];
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => !current.includes(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { url, mode } = event.request;
  const plain = url.split(/[?#]/)[0];
  const place = kept.find(({ folder }) => plain.startsWith(folder));
  if (mode === 'navigate' && plain === page) event.respondWith(newestPage(event.request));
  else if (files.has(plain)) event.respondWith(caches.match(plain).then((copy) => copy ?? fetch(event.request)));
  else if (place) event.respondWith(keptFile(event, place.cache));
});

async function keptFile(event, name) {
  const cache = await caches.open(name);
  const copy = await cache.match(event.request);
  if (copy) return copy;
  const answer = await fetch(event.request);
  // On the side, because somebody is waiting for the file. It also has to get there if the disk is full.
  if (answer.ok) event.waitUntil(cache.put(event.request, answer.clone()).catch(() => {}));
  return answer;
}

/** Brings what was kept up to date, so an update doesn't lose it. */
async function renewKept() {
  const names = await caches.keys();
  for (const { cache } of kept) {
    const kind = cache.replace(/[^-]*$/, '');
    for (const name of names) if (name.startsWith(kind) && name !== cache) await renew(await caches.open(name), await caches.open(cache));
  }
}

async function renew(older, cache) {
  // A file that is gone or doesn't get through must not hold up the update.
  await Promise.allSettled(
    (await older.keys()).map(async ({ url }) => {
      if (named.includes(url)) return cache.put(url, await older.match(url));
      const address = named.find((file) => withoutVersion(file) === withoutVersion(url)) ?? url;
      return cache.add(new Request(address, { cache: 'reload' }));
    }),
  );
}

/** The current version where there is reception, the saved one if that takes too long. */
async function newestPage(request) {
  try {
    const answer = await fetch(request, { signal: AbortSignal.timeout(3000) });
    // Reads all of it, so a connection that breaks halfway counts as none.
    return new Response(await answer.blob(), answer);
  } catch (error) {
    const copy = await caches.match(page);
    if (copy) return copy;
    throw error;
  }
}
