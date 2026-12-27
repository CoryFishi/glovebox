/** Lets the page open without reception, because cars are often parked where there is none. */

// Both are filled in by the build, so every version brings its own files.
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];

const absolute = (file) => new URL(file, location.href).href;
const page = absolute('./');
const files = new Set(FILES.map(absolute));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      // The page itself has no version in its name, so it must not come from the browser's own cache.
      .then((cache) => cache.addAll([new Request(page, { cache: 'reload' }), ...files]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== VERSION).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { url, mode } = event.request;
  const plain = url.split(/[?#]/)[0];
  if (mode === 'navigate' && plain === page) event.respondWith(newestPage(event.request));
  else if (files.has(plain)) event.respondWith(caches.match(plain).then((copy) => copy ?? fetch(event.request)));
});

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
