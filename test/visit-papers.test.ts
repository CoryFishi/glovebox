import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import type { JobId } from '../src/core/jobs.ts';
import type { About, Visit } from '../src/core/papers/paper.ts';
import { rowsOf } from '../src/core/papers/rows.ts';
import { visitsIn } from '../src/core/papers/visit.ts';
import type { Money } from '../src/core/records.ts';
import { inDev, load } from './in-dev.ts';
import { plain } from './visit-text.ts';

type Open = typeof import('../src/web/scan/open.ts');
type Reader = typeof import('../src/web/scan/recognize.ts');

/** What really is on a paper, from the file beside it. `arguable` jobs may be named or not. */
interface Truth {
  pages: number[];
  is: Visit['is'];
  on: string;
  odometer?: number;
  shop: string;
  cost: Money;
  number: string;
  vinEnd?: string;
  car: Record<'year' | 'make' | 'model', string>;
  jobs: JobId[];
  arguable?: JobId[];
  meant?: JobId[];
  others: string[];
  parts: string[];
  advice?: { job?: JobId }[];
}

const truthOf = async (name: string): Promise<{ about: About; visits: Truth[] }> => JSON.parse(await readFile(new URL(`papers/${name}.json`, import.meta.url), 'utf8'));

/** As `plain` has it, so everything has to be sure as well. */
const inShort = ({ pages, is, on, odometer, cost, shop, number, vinEnd, car, meant }: Truth) => ({
  pages, is, on, cost: cost.amount.toFixed(2), shop, number, car: `${car.year} ${car.make} ${car.model}`,
  ...(odometer && { miles: String(Math.round(odometer / 1.609344)) }), ...(vinEnd && { vinEnd }), ...(meant && { meant }),
});

/** What somebody asks for at the counter: '48-DLG', '5W-30'. */
const numbersIn = (parts: readonly string[]) => parts.flatMap((part) => part.match(/(?=[A-Z-]*\d)[A-Z\d-]{4,}/g) ?? []);

inDev('papers from the file to the log', (scenario) => {
  for (const file of ['dealer-civic.pdf', 'estimate-torrent.pdf', 'two-receipts.pdf', 'parts-store.jpg', 'quick-lube-torrent.jpg']) {
    scenario(`all that counts on ${file} is understood, and for sure`, async (page) => {
      const open = await load<Open>(page, 'src/web/scan/open.ts');
      const reader = await load<Reader>(page, 'src/web/scan/recognize.ts');
      const pieces = await page.evaluate(async ({ open, reader, file }) => {
        const { pages } = await open.openFile(new File([await (await fetch(`/test/papers/${file}`)).blob()], file));
        const read = await Promise.all(pages.map(async (page, index) => (await page.words()) ?? (await reader.recognize(await page.draw(4096), index)).pieces));
        return read.flat();
      }, { open, reader, file });
      const { about, visits } = await truthOf(file.replace(/\.\w+$/, ''));
      const found = visitsIn(rowsOf(pieces), about).map(plain);
      assert.equal(found.length, visits.length);
      for (const [index, truth] of visits.entries()) {
        const { jobs, others, parts, advice, ...rest } = found[index]!;
        assert.deepEqual(rest, inShort(truth));
        assert.deepEqual(jobs.filter((job) => !truth.arguable?.some((one) => one === job)).sort(), truth.jobs.sort());
        if (truth.is === 'work') assert.deepEqual(others, truth.others);
        assert.deepEqual(numbersIn(truth.parts).filter((number) => !numbersIn(parts).includes(number)), []);
        for (const { job } of truth.advice ?? []) assert.ok(!job || advice.some((text) => text.endsWith(`[${job}]`)), `${job} is not in ${JSON.stringify(advice)}`);
      }
    });
  }
});
