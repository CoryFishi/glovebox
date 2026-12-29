import { useMemo, type CSSProperties } from 'react';
import type { About } from '../../core/papers/paper.ts';
import type { Paper, Piece } from '../../core/records.ts';
import type { Shelf } from '../shelf.ts';
import { Picture, sourceOf, turnOf } from './Sheet.tsx';
import { boxOf, pageWith, sheetsOf } from './sheets.ts';

interface Props {
  papers: readonly Paper[];
  about: About;
  shelf: Shelf;
  from: readonly Piece[];
  name: string;
}

/** The place on the paper, large enough to compare it with what was read there. */
export function Print({ papers, about, shelf, from, name }: Props) {
  const pages = useMemo(() => sheetsOf(papers, about), [papers, about]);
  const page = pages[pageWith(pages, from)];
  if (!page) return null;
  const marked = from.filter((piece) => piece.page === page.number);
  const { left, top, right, bottom } = boxOf(marked);
  const place = {
    '--x': (left + right) / 2,
    '--y': (top + bottom) / 2,
    '--h': bottom - top,
    '--zoom': Math.min(3, Math.max(1.2, 0.86 / (right - left))),
  } as CSSProperties;
  return (
    <div className="print" style={place}>
      <Picture source={sourceOf(page.paper, shelf)} page={page.page} turned={turnOf(page.paper, page.page)} preview={page.page === 0 ? page.paper.preview : undefined} marked={marked} name={name} />
    </div>
  );
}
