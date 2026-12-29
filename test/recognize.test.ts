import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { inDev, load } from './in-dev.ts';

type Reader = typeof import('../src/web/scan/recognize.ts');
const readerIn = (page: Page) => load<Reader>(page, 'src/web/scan/recognize.ts');

const PHOTO = '/test/papers/parts-store.jpg';

inDev('reading the print in photos', (scenario) => {
  scenario('a receipt is read upright and on its side, one photo after the other', async (page) => {
    const reader = await readerIn(page);
    const [upright, onItsSide] = await reader.evaluate(async ({ recognize }, address) => {
      const photo = await createImageBitmap(await (await fetch(address)).blob());
      const canvas = new OffscreenCanvas(photo.height, photo.width);
      const pen = canvas.getContext('2d')!;
      pen.rotate(Math.PI / 2);
      pen.drawImage(photo, 0, -photo.height);
      return Promise.all([recognize(photo, 0), recognize(canvas.transferToImageBitmap(), 1)]);
    }, PHOTO);
    assert.deepEqual([upright!.turned, onItsSide!.turned], [0, 270]);
    for (const [number, { pieces }] of [upright!, onItsSide!].entries()) {
      const pieceOf = (text: string) => pieces.find((piece) => piece.text === text) ?? assert.fail(`${text} is not in ${JSON.stringify(pieces.map((piece) => piece.text))}`);
      // Where they are in the photo, in shares of its width and height.
      for (const [text, x, y] of [['REG 02 TRN 118204', 0.318, 0.27], ['02/07/2026', 0.289, 0.292], ['TOTAL', 0.313, 0.56], ['$217.82', 0.653, 0.532], ['240.00', 0.679, 0.554]] as const) {
        const piece = pieceOf(text);
        assert.ok(piece.sure! > 0.9 && piece.page === number, JSON.stringify(piece));
        assert.ok(Math.abs(piece.x + piece.width / 2 - x) < 0.01 && Math.abs(piece.y + piece.height / 2 - y) < 0.01, JSON.stringify(piece));
      }
    }
  });

  scenario('whoever stops waiting for a photo doesn’t hold up the next one', async (page) => {
    const reader = await readerIn(page);
    const said = await reader.evaluate(async ({ recognize }, address) => {
      const photo = await createImageBitmap(await (await fetch(address)).blob());
      const [now, later] = [new AbortController(), new AbortController()];
      const reading = recognize(photo, 0, now.signal).catch((error) => error.name);
      const waiting = recognize(photo, 0, later.signal).catch((error) => error.name);
      const next = recognize(photo, 0);
      setTimeout(() => (now.abort(), later.abort()), 500);
      return [await reading, await waiting, (await next).pieces.length > 30];
    }, PHOTO);
    assert.deepEqual(said, ['AbortError', 'AbortError', true]);
  });

  scenario('without a connection it says so, and reads as soon as there is one', async (page) => {
    const reader = await readerIn(page);
    const read = () =>
      reader.evaluate(async ({ recognize }) => {
        const empty = new OffscreenCanvas(200, 100);
        empty.getContext('2d');
        return recognize(empty.transferToImageBitmap(), 0).catch((error) => error.why);
      });
    await page.route('**/scan/ocr/read-*', (route) => route.fulfill({ body: 'Sign in to use this Wi-Fi' }));
    assert.equal(await read(), 'loading');
    await page.unroute('**/scan/ocr/read-*');
    assert.deepEqual(await read(), { pieces: [], turned: 0 });
  });

  scenario('after a minute without photos it gives its memory back', async (page) => {
    await page.clock.install();
    const reader = await readerIn(page);
    const awake = page.waitForEvent('worker');
    await reader.evaluate(({ wakeReader }) => wakeReader());
    const worker = await awake;
    await page.clock.runFor(59_000);
    assert.equal(page.workers().length, 1);
    const gone = worker.waitForEvent('close', { timeout: 10_000 });
    await page.clock.runFor(2_000);
    await gone;
    assert.equal(page.workers().length, 0);
  });
});
