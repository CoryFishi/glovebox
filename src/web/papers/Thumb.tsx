import type { Paper } from '../../core/records.ts';

/** How the paper looks from afar. Of a spreadsheet there is no picture, so it gets lines. */
export function Thumb({ preview }: Pick<Paper, 'preview'>) {
  return preview ? <img className="thumb" src={preview} alt="" draggable={false} /> : <span className="thumb lined" aria-hidden="true" />;
}
