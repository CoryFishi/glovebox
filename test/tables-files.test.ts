import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellsOfCsv } from '../src/core/papers/csv.ts';
import { shownAs } from '../src/core/papers/table-format.ts';
import { sheetsOf } from '../src/core/papers/workbook.ts';
import { zip } from '../src/core/zip.ts';
import { xlsx } from './help.ts';

test('a CSV file is read whatever separates its cells', () => {
  const rows = [['Date', 'Miles', 'Cost'], ['3/14/2024', '84,207', '$45.10'], ['4/2/2024', '85,011', '']];
  assert.deepEqual(cellsOfCsv('Date,Miles,Cost\r\n3/14/2024,"84,207",$45.10\r\n4/2/2024,"85,011",\r\n'), rows);
  assert.deepEqual(cellsOfCsv('\ufeffDate;Miles;Cost\n3/14/2024;84,207;$45.10\n4/2/2024;85,011;'), rows);
  assert.deepEqual(cellsOfCsv('Date\tMiles\tCost\r3/14/2024\t84,207\t$45.10\r4/2/2024\t85,011\t'), rows);
  assert.deepEqual(cellsOfCsv('Date|Miles|Cost\n3/14/2024|84,207|$45.10\n4/2/2024|85,011|'), rows);
  assert.deepEqual(cellsOfCsv('sep=;\nDate;Miles\n3/14/2024;1,5'), [[], ['Date', 'Miles'], ['3/14/2024', '1,5']]);
  assert.deepEqual(cellsOfCsv('Datum;Liter;Preis\n08.01.2024;45,00;82,80\n05.01.2024;71,12;125,17'), [['Datum', 'Liter', 'Preis'], ['08.01.2024', '45,00', '82,80'], ['05.01.2024', '71,12', '125,17']]);
});

test('a CSV file may have separators, quotes and line breaks in its cells', () => {
  assert.deepEqual(cellsOfCsv('a,"oil, filter","He said ""new""","two\r\nlines"\nb,"","", "after a space"'), [['a', 'oil, filter', 'He said "new"', 'two\nlines'], ['b', '', '', 'after a space']]);
  assert.deepEqual(cellsOfCsv('tire,5" lug,"16" rim",x\na,b,c,d'), [['tire', '5" lug', '16" rim', 'x'], ['a', 'b', 'c', 'd']], 'inches');
  assert.deepEqual(cellsOfCsv('"never closed,1\nb,2'), [['"never closed', '1'], ['b', '2']]);
  assert.deepEqual(cellsOfCsv('3/1\t"\toil\t"\n3/2\t"\t"\twipers'), [['3/1', '"', 'oil', '"'], ['3/2', '"', '"', 'wipers']], '“the same as above”, copied out of Excel');
  assert.deepEqual(cellsOfCsv('a,b\n\n\nc,"\nd"\n'), [['a', 'b'], [], [], ['c', '\nd']], 'a line counts even if it’s empty');
});

test('a text without columns has one cell in a line', () => {
  assert.deepEqual(cellsOfCsv('3/14/24 84,207 oil\n4/2/24 85,011 wipers'), [['3/14/24 84,207 oil'], ['4/2/24 85,011 wipers']]);
  assert.deepEqual(cellsOfCsv(' \n'), []);
});

test('an XLSX file is read as Excel shows it', async () => {
  const strings = '<si><t>Oil &amp; filter</t></si><si><r><t xml:space="preserve">Two </t></r><r><rPr><b/></rPr><t>styles</t></r><rPh sb="0" eb="1"><t>aside</t></rPh></si>';
  const styles = `<numFmts><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts><cellStyleXfs><xf numFmtId="9"/></cellStyleXfs>
    <cellXfs><xf numFmtId="0"/><xf numFmtId="14" fontId="0"/><xf numFmtId="164"><alignment/></xf><xf numFmtId="3"/></cellXfs>`;
  const log = `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>
    <row r="3"><c r="A3" s="1"><v>45365</v></c><c r="B3" s="3"><v>84207</v></c><c r="C3" s="2"><f>B3*2</f><v>45.1</v></c><c r="D3" s="2"/></row>
    <row><c t="inlineStr"><is><t>typed_x000D_
here</t></is></c><c t="str"><f>A1</f><v>result</v></c><c t="b"><v>1</v></c><c t="e"><v>#REF!</v></c><c t="d"><v>2024-03-10T00:00:00</v></c></row>`;
  assert.deepEqual(await sheetsOf(xlsx({ 'Car &amp; log': log, Hidden: log, Empty: '<row r="1"><c r="A1" s="1"/></row>' }, { strings, styles })), [{
    name: 'Car & log',
    cells: [['Oil & filter', '', 'Two styles'], [], ['2024-03-14', '84,207', '$45.10'], ['typed\nhere', 'result', 'TRUE', '#REF!', '2024-03-10']],
  }]);
  const [old] = await sheetsOf(xlsx({ Log: '<x:row><x:c s="1"><x:v>43903</x:v></x:c></x:row>'.replaceAll('x:', '') }, { styles, book: '<workbookPr date1904="1"/>' }));
  assert.deepEqual(old?.cells, [['2024-03-14']], 'from an old Mac');
  await assert.rejects(sheetsOf(zip([['word/document.xml', new Uint8Array()]])), /Not an XLSX/);
});

test('names in an XLSX file can have a prefix', async () => {
  const files = [['xl/workbook.xml', '<x:workbook xmlns:r="r"><x:sheets><x:sheet name="A" r:id="one"/></x:sheets></x:workbook>'], ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="one" Type="t/worksheet" Target="/xl/A.xml"/></Relationships>'], ['xl/a.xml', "<x:worksheet><x:sheetData><x:row r='2'><x:c r='AB2'><x:v>7</x:v></x:c></x:row></x:sheetData></x:worksheet>"]] as const;
  const [sheet] = await sheetsOf(zip(files.map(([path, xml]) => [path, new TextEncoder().encode(xml)])));
  assert.deepEqual([sheet?.cells.length, sheet?.cells[1]?.length, sheet?.cells[1]?.[27]], [2, 28, '7']);
});

test('numbers look as their format shows them', () => {
  const accounting = '_($* #,##0.00_);_($* \\(#,##0.00\\);_($* "-"??_);_(@_)';
  const wanted: [format: string, value: number, text: string][] = [
    ['General', 84207, '84207'], ['General', 12.3456789012345, '12.345678901'], ['General', 0.1 + 0.2, '0.3'],
    ['#,##0" mi"', 84207, '84,207 mi'], ['0.00', 1.005, '1.01'], ['0.##', 2, '2'], ['0.0%', 0.085, '8.5%'], ['00000', 1234, '01234'],
    [accounting, 1234.5, '$1,234.50'], [accounting, -12.5, '$(12.50)'], [accounting, 0, '$-'],
    ['#,##0.00\\ [$€-407]', 45.1, '45.10 €'], ['[<=9999999]###\\-####;\\(###\\)\\ ###\\-####', 5555550123, '(555) 555-0123'],
    ['# ?/?', 7.5, '7.5'], ['0;;', -5, ''],
  ];
  for (const [format, value, text] of wanted) assert.equal(shownAs(format, value), text, format);
});

test('a day keeps only what its format shows', () => {
  const wanted: [format: string, value: number, text: string][] = [
    ['m/d/yyyy', 45365, '2024-03-14'], ['d-mmm', 45365, '2024-03-14'], ['m/d/yyyy h:mm', 45365.604166667, '2024-03-14 14:30'], ['m/d/yyyy', 45365.6, '2024-03-14'],
    ['mmm-yy', 45352, '2024-03'], ['mmm-yy', 45365, '2024-03-14'], ['yyyy', 43466, '2019'], ['h:mm AM/PM', 0.25, '06:00'], ['[h]:mm', 1.5, '36:00'], ['m/d/yyyy', 5, '1900-01-05'],
  ];
  for (const [format, value, text] of wanted) assert.equal(shownAs(format, value), text, `${format} ${value}`);
});
