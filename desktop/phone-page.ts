import condensed600 from '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2?inline';
import barlow400 from '@fontsource/barlow/files/barlow-latin-400-normal.woff2?inline';
import barlow500 from '@fontsource/barlow/files/barlow-latin-500-normal.woff2?inline';
import barlow600 from '@fontsource/barlow/files/barlow-latin-600-normal.woff2?inline';
import icon from '../public/icon.svg?raw';
import style from './phone/page.css?raw';
import page from './phone/page.html?raw';
import script from './phone/page.js?raw';

/** Vite packs a font as 'data:font/woff2;base64,…'. */
const font = (address: string) => ({ type: 'font/woff2', content: Buffer.from(address.slice(address.indexOf(',') + 1), 'base64') });
const text = (type: string, content: string) => ({ type: `${type}; charset=utf-8`, content: Buffer.from(content) });

/** The page on the phone and what belongs to it, by the name in its address. All of it is packed into the app's code. */
export const FILES: ReadonlyMap<string, { type: string; content: Buffer }> = new Map([
  ['', text('text/html', page)],
  ['page.css', text('text/css', style)],
  ['page.js', text('text/javascript', script)],
  ['icon.svg', text('image/svg+xml', icon)],
  ['barlow-400.woff2', font(barlow400)],
  ['barlow-500.woff2', font(barlow500)],
  ['barlow-600.woff2', font(barlow600)],
  ['condensed-600.woff2', font(condensed600)],
]);
