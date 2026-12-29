import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser } from 'playwright-core';

/** Pixels for each inch of a hand. */
export const HAND_FINENESS = 220;
const MODULES = resolve(import.meta.dirname, '../../node_modules/three');

/** How far each joint is bent, in degrees: from the knuckle to the tip. */
export interface Pose {
  name: string;
  palm: 'up' | 'down';
  thumb: { across: number; over: number; bend: [number, number] };
  fingers: [index: number[], middle: number[], ring: number[], little: number[]];
  spread: number;
}

const POSES: Pose[] = [
  { name: 'hold', palm: 'up', thumb: { across: 14, over: 6, bend: [4, 10] }, fingers: [[4, 10, 6], [4, 12, 6], [6, 14, 8], [8, 16, 8]], spread: 2 },
  { name: 'grip', palm: 'up', thumb: { across: 34, over: -6, bend: [10, 20] }, fingers: [[4, 10, 6], [4, 12, 6], [6, 14, 8], [8, 16, 8]], spread: 1 },
  { name: 'press', palm: 'down', thumb: { across: 12, over: 4, bend: [4, 6] }, fingers: [[10, 14, 6], [12, 16, 8], [34, 44, 20], [44, 50, 24]], spread: 3 },
];
const TONES = { light: ['#e2ae91', '#d18a72'], tan: ['#c68a63', '#a9664a'], brown: ['#7d4e37', '#5f3527'] };
const SLEEVES = { light: '#33415c', tan: '#8a8d91', brown: '#5b2f33' };

/** Draws the hands that hold a sheet: `under` is what lies behind it, `over` what lies on it. */
export async function drawHands(browser: Browser, folder: string): Promise<void> {
  const wanted = POSES.flatMap((pose) => (['light', 'tan', 'brown'] as const).map((tone) => ({ pose, tone, name: `${pose.name}-${tone}` })));
  const missing = wanted.filter(({ name }) => !existsSync(join(folder, `hand-${name}-over.png`)));
  if (missing.length === 0) return;
  const page = await browser.newPage({ viewport: { width: 1400, height: 2200 } });
  await page.route('http://hands.example/**', (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: readFileSync(join(import.meta.dirname, 'hands.html')) });
    if (path === '/hand.glb') return route.fulfill({ contentType: 'model/gltf-binary', body: readFileSync(join(folder, 'hand.glb')) });
    return route.fulfill({ contentType: 'text/javascript', body: readFileSync(join(MODULES, path.replace('/three/', ''))) });
  });
  await page.goto('http://hands.example/');
  await page.waitForFunction(() => 'draw' in window, null, { timeout: 8000 });
  for (const { pose, tone, name } of missing) {
    const [under, over] = await page.evaluate((asked) => (window as unknown as { draw(asked: object): Promise<string[]> }).draw(asked), { pose, skin: TONES[tone], sleeve: SLEEVES[tone], fine: HAND_FINENESS });
    for (const [layer, url] of [['under', under], ['over', over]] as const) writeFileSync(join(folder, `hand-${name}-${layer}.png`), Buffer.from(url!.split(',')[1]!, 'base64'));
  }
  await page.close();
}
