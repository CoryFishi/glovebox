import { papers as dealers } from '../dev/dealers.ts';
import { papers as first } from '../dev/first.ts';
import { papers as garages } from '../dev/garages.ts';
import { papers as histories } from '../dev/histories.ts';
import { papers as sheets } from '../dev/sheets.ts';
import { papers as stores } from '../dev/stores.ts';
import { stack, type PretendPaper, type Shot } from '../kit.ts';

/** The papers of `test/papers`. Those are in the repository, so their PDFs only have fonts that everybody may pass on. */

const OPEN: Record<string, string> = {
  'Arial Black': 'Rubik',
  'Arial Narrow': 'Liberation Sans Narrow',
  Arial: 'Liberation Sans',
  'Courier New': 'Liberation Mono',
  Verdana: 'DejaVu Sans',
  Constantia: 'Caladea',
  Rockwell: 'Caladea',
  'Monotype Corsiva': 'Caladea',
};
const CLOSED = new RegExp(Object.keys(OPEN).join('|'), 'g');
const open = (text: string): string => text.replace(CLOSED, (font) => OPEN[font]!);

const all = [...dealers, ...first, ...garages, ...histories, ...sheets, ...stores];

function from(name: string, more: Partial<PretendPaper> = {}): PretendPaper {
  const paper = all.find((one) => one.name === name);
  if (!paper) throw new Error(`No paper is called ${name}`);
  return { ...paper, css: open(paper.css), pages: paper.pages.map(open), photos: [], ...more };
}

/** Small enough for the repository. */
const small: Shot = { megapixels: 3, fill: 0.92, noise: 0.3, quality: 62, hand: '' };
const photographed = (shot: Shot): Partial<PretendPaper> => ({ photos: ['usual'], shots: { usual: { ...small, ...shot } } });

export const papers: PretendPaper[] = [
  from('honda-a1-civic', { name: 'dealer-civic' }),
  from('quick-lube-torrent', { name: 'quick-lube-torrent', ...photographed({ on: 'oak' }) }),
  from('parts-battery', { name: 'parts-store', ...photographed({ on: 'desk' }) }),
  stack('two-receipts', [from('garage-plugs-coolant-torrent'), from('parts-wipers-fitted-civic')]),
  from('history-dealer-torrent', { name: 'history-torrent' }),
  from('insurance-card-civic', { name: 'locked' }),
  from('estimate-struts-torrent', { name: 'estimate-torrent' }),
];
