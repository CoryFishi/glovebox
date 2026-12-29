import type { Link } from '../src/core/elm.ts';
import type { PretendCar } from '../src/core/pretend.ts';
import { zip } from '../src/core/zip.ts';

/** A healthy, warm, idling car to change as a test needs. */
export function someCar(changes: Partial<PretendCar> = {}): PretendCar {
  return {
    protocol: '6',
    standard: 'classic',
    vin: 'PRETENDCAR0001234',
    software: ['PRETEND-ENGINE-1'],
    light: false,
    codes: { stored: [], pending: [], permanent: [] },
    tests: [0x07, 0x65, 0x00],
    volts: 14,
    ...changes,
    values: { 0x05: 90, 0x06: 0, 0x07: 2, 0x0c: 700, 0x0d: 0, 0x10: 4, 0x30: 40, 0x31: 900, 0x42: 14.1, ...changes.values },
  };
}

/** Changes what the adapter replies on its way back. `null` swallows the reply. */
export function tamper(link: Link, change: (reply: string, command: string) => string | null): Link {
  let command = '';
  return {
    ...link,
    write(text) {
      command = text.trim();
      return link.write(text);
    },
    onText(listener) {
      let reply = '';
      link.onText((piece) => {
        reply += piece;
        if (!reply.includes('>')) return;
        const changed = change(reply, command);
        reply = '';
        if (changed !== null) listener(changed);
      });
    },
  };
}

/** An XLSX file with these parts in it, as short as Excel still opens it. */
export const xlsx = (sheets: Record<string, string>, { strings = '', styles = '', book = '' } = {}) => {
  const names = Object.keys(sheets);
  const link = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="http://x/relationships/${type}" Target="${target}"/>`;
  const parts: Record<string, string> = {
    '_rels/.rels': `<Relationships>${link('rId1', 'officeDocument', 'xl/workbook.xml')}</Relationships>`,
    'xl/workbook.xml': `<workbook xmlns:r="r">${book}<sheets>${names.map((name, index) => `<sheet name="${name}" sheetId="${index + 1}" r:id="s${index}"${name.startsWith('Hidden') ? ' state="hidden"' : ''}/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${names.map((_, index) => link(`s${index}`, 'worksheet', `worksheets/sheet${index + 1}.xml`)).join('')}${link('a', 'sharedStrings', '/xl/sharedStrings.xml')}${link('b', 'styles', 'styles.xml')}</Relationships>`,
    'xl/sharedStrings.xml': `<sst>${strings}</sst>`,
    'xl/styles.xml': `<styleSheet>${styles}</styleSheet>`,
    ...Object.fromEntries(names.map((name, index) => [`xl/worksheets/sheet${index + 1}.xml`, `<worksheet><sheetData>${sheets[name]}</sheetData></worksheet>`])),
  };
  return zip(Object.entries(parts).map(([path, xml]) => [path, new TextEncoder().encode(`<?xml version="1.0"?>\n${xml}`)]));
};

/** The same from rows of plain text. */
export const workbook = (sheets: Record<string, string[][]>) =>
  xlsx(Object.fromEntries(Object.entries(sheets).map(([name, rows]) => [name, rows.map((cells) => `<row>${cells.map((cell) => `<c t="inlineStr"><is><t>${cell}</t></is></c>`).join('')}</row>`).join('')])));
