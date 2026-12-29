import { useEffect, useMemo, useState } from 'react';
import { isSpreadsheet } from '../../core/papers/file-type.ts';
import { mattersIn, meantFor, type Matter } from '../../core/papers/matters.ts';
import { readIn } from '../../core/papers/stack.ts';
import type { About } from '../../core/papers/paper.ts';
import type { Sheet } from '../../core/papers/workbook.ts';
import type { Paper } from '../../core/records.ts';
import type { OfCar } from '../actions.ts';
import { sheetsIn } from '../scan/open.ts';
import type { Shelf } from '../shelf.ts';

/** What these papers say, all of one stack. `isKnown` is false as long as nobody has looked into a spreadsheet, whose words aren't kept with it. */
export function useMatters(papers: readonly Paper[], about: About, { now, shelf }: Pick<OfCar, 'now' | 'shelf'>): { matters: readonly Matter[]; isKnown: boolean } {
  const table = papers.find(({ type }) => isSpreadsheet(type));
  const sheets = useSheets(table, shelf);
  const matters = useMemo(
    // A spreadsheet can be about all cars of its owner.
    () => (table && sheets ? meantFor(mattersIn([{ ...readIn(table), sheets }], about, [now]), now) : mattersIn(papers.map(readIn), about, [now])),
    [papers, table, sheets, about, now],
  );
  return { matters, isKnown: !table || sheets !== null };
}

function useSheets(paper: Paper | undefined, shelf: Shelf): readonly Sheet[] | null {
  const [found, setFound] = useState<{ in: string; sheets: readonly Sheet[] } | null>(null);
  const id = paper?.id;
  useEffect(() => {
    let isLeft = false;
    async function look() {
      const file = paper && (await shelf.file(paper));
      const sheets = file && (await sheetsIn(file, paper.type));
      if (sheets && !isLeft) setFound({ in: paper.id, sheets });
    }
    // Without the original the page only says less. The button that opens it tells what is wrong.
    look().catch(() => {});
    return () => {
      isLeft = true;
    };
  }, [id, shelf]);
  return found && found.in === id ? found.sheets : null;
}
