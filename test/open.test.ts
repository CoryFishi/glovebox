import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import type { JSHandle, Page } from 'playwright-core';
import { zip } from '../src/core/zip.ts';
import { inDev, load } from './in-dev.ts';

type Open = typeof import('../src/web/scan/open.ts');
const openIn = (page: Page) => load<Open>(page, 'src/web/scan/open.ts');

/** A PDF as short as pdf.js still opens it. Each page is 612 × 792 points and has a font called F. */
const pdf = (pages: string[], more = '') => {
  const drawn = pages.map((content, index) => `${3 + 2 * index} 0 obj <</Type /Page /Parent 2 0 R /Contents ${4 + 2 * index} 0 R>> endobj
${4 + 2 * index} 0 obj <</Length ${content.length}>> stream\n${content}\nendstream endobj`);
  return `%PDF-1.4
1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj
2 0 obj <</Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${3 + 2 * index} 0 R`).join(' ')}] /MediaBox [0 0 612 792] ${more}
  /Resources <</Font <</F <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>>>>>>>> endobj
${drawn.join('\n')}
trailer <</Root 1 0 R>>`;
};
const at = (x: number, y: number, text: string) => `BT /F 12 Tf ${x} ${y} Td (${text}) Tj ET`;
/** A gray picture on the whole page. */
const scan = 'q 612 0 0 792 0 0 cm BI /W 1 /H 1 /BPC 8 /CS /G ID \x7f EI Q';

/** A photo as an iPhone saves it, 96 × 64 dots: red on the left and blue on the right. */
const HEIC =
  'AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAUJtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAABZgABAAAAAAAAACUAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAA5waXRtAAAAAAABAAAAwmlwcnAAAACkaXBjbwAAAHhodmNDAQNwAAAAkAAAAAAAHvAA/P34' +
  '+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQArQgEBA3AAAAMAkAAAAwAAAwAeoDCBBZbqSSmubgIaDAgAAAMAyAAAAwAIQGIAAQAHRAHBcrAiQAAAABRpc3BlAAAAAAAAAGAAAABAAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAAAtbWRhdAAAACEoAa8EmPzM5vZ/+qTnze5bxsoAN7zcaLP9GSQ7vrMgD4A=';

const wordsIn = (open: JSHandle<Open>, content: string, name = 'paper.pdf') =>
  open.evaluate(async ({ openFile }, [content, name]) => {
    const opened = await openFile(new File([content], name));
    const words = await Promise.all(opened.pages.map((page) => page.words()));
    opened.close();
    return words;
  }, [content, name] as const);

/** Why it can't be opened. A letter of `content` stands for a byte. */
const whyNot = (open: JSHandle<Open>, content: string, name = '') =>
  open.evaluate(async ({ openFile }, [content, name]) => {
    const bytes = Uint8Array.from(content, (letter) => letter.charCodeAt(0));
    return openFile(new File([bytes], name)).then(({ type }) => type, (error) => error.why ?? String(error));
  }, [content, name] as const);

inDev('opening files', (scenario) => {
  scenario('a PDF gives its words with their places, and columns stay apart', async (page) => {
    const open = await openIn(page);
    const lines = [at(72, 700, 'Oil'), at(90, 700, 'filter'), at(400, 700, '$8.99'), at(72, 680, 'Total')].join('\n');
    const [first] = await wordsIn(open, pdf([lines]));
    assert.deepEqual(first?.map(({ text }) => text), ['Oil filter', '$8.99', 'Total']);
    const { x, y, width, height, page: number } = first![0]!;
    assert.deepEqual([x, y, height, number], [0.1176, 0.1043, 0.0152, 0]);
    assert.ok(Math.abs(width - 46 / 612) < 0.01, `${width}`);

    const [turned] = await wordsIn(open, pdf([`q 0 1 -1 0 612 0 cm ${at(72, 500, 'Lying on its side')} Q`], '/Rotate 90'));
    assert.deepEqual(turned?.map(({ text, x, y }) => [text, x, y]), [['Lying on its side', 0.0909, 0.1677]]);
  });

  scenario('a title that is set wide keeps its words', async (page) => {
    const open = await openIn(page);
    const widths: Record<string, number> = { A: 667, D: 722, E: 667, O: 778, R: 722, S: 667, T: 611, U: 722, ' ': 278 };
    // Programs write it in three ways: with a distance for all letters, with one after each, and letter by letter.
    const byLetter = [...'DESERT AUTO'].map((letter) => `(${letter}) Tj ${(widths[letter]! * 0.012 + 2.4).toFixed(2)} 0 Td`).join(' ');
    const lines = [
      'BT /F 12 Tf 3.6 Tc 72 700 Td (CANYON AUTO) Tj 0 Tc 0 -20 Td (Oil change) Tj ET',
      `BT /F 12 Tf 72 640 Td [${[...'BILL'].map((letter) => `(${letter})`).join('-150')}-500${[...'TO'].map((letter) => `(${letter})`).join('-150')}] TJ ET`,
      `BT /F 12 Tf 72 600 Td ${byLetter} ET`,
      at(72, 560, 'I N V O I C E   N O .'),
    ];
    const [words] = await wordsIn(open, pdf([lines.join('\n')]));
    assert.deepEqual(words?.map(({ text }) => text), ['CANYON AUTO', 'Oil change', 'BILL TO', 'DESERT AUTO', 'INVOICE NO.']);
  });

  scenario('a PDF that only shows a picture has to be read, whatever its scanner wrote under it', async (page) => {
    const open = await openIn(page);
    const read = `BT 3 Tr /F 12 Tf 72 700 Td (${'0il f1lter '.repeat(40)}) Tj ET`;
    assert.deepEqual(await wordsIn(open, pdf([scan, `${read}\n${scan}`, at(72, 700, 'Printed')])).then((pages) => pages.map((words) => words?.length ?? null)), [null, null, 1]);
  });

  scenario('a PDF that draws some of its words as shapes has to be read', async (page) => {
    const open = await openIn(page);
    // Like the letter L, side by side in one path.
    const letters = (many: number) => `${Array.from({ length: many }, (_, index) => `${72 + index * 7} 700 m 5 0 l 0 2 l -3 0 l 0 6 l -2 0 l h`.replace(/(-?\d+) (\d+) l/g, (_, x, y) => `${72 + index * 7 + Number(x)} ${700 + Number(y)} l`)).join(' ')} f`;
    const bars = `${Array.from({ length: 60 }, (_, index) => `${72 + index * 3} 600 2 30 re`).join(' ')} f`;
    const text = at(72, 680, 'Oil and filter changed');
    const isRead = (await wordsIn(open, pdf([`${letters(60)}\n${text}`, `${letters(12)}\n${text}`, `${bars}\n${text}`]))).map((words) => words === null);
    assert.deepEqual(isRead, [true, false, false], 'a shop’s sign has a few letters, and a barcode has none');
  });

  scenario('a photo is kept upright, and without what it says about where it was taken', async (page) => {
    const open = await openIn(page);
    // The camera was turned to the left, so the left side of the picture is its top.
    const tiff = 'II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\0\0\0\0Coyote Wells';
    const exif = `\xff\xe1\0${String.fromCharCode(8 + tiff.length)}Exif\0\0${tiff}`;
    const said = await open.evaluate(async ({ openFile }, exif) => {
      const canvas = new OffscreenCanvas(300, 200);
      const pen = canvas.getContext('2d')!;
      pen.fillStyle = 'red';
      pen.fillRect(0, 0, 150, 200);
      const jpeg = await canvas.convertToBlob({ type: 'image/jpeg' });
      const photo = new File([jpeg.slice(0, 2), Uint8Array.from(exif, (letter) => letter.charCodeAt(0)), jpeg.slice(2)], 'IMG_1.JPG');
      const opened = await openFile(photo);
      const look = async (blob: ImageBitmapSource) => {
        const picture = await createImageBitmap(blob);
        const pen = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
        pen.drawImage(picture, 0, 0);
        const isRed = (x: number, y: number) => pen.getImageData(x, y, 1, 1).data[0]! > 200 && pen.getImageData(x, y, 1, 1).data[1]! < 90;
        const [right, low] = [picture.width - 9, picture.height - 9];
        return { size: [picture.width, picture.height], red: [isRed(9, 9), isRed(right, 9), isRed(right, low), isRed(9, low)] };
      };
      const [upright, turned] = [await opened.keep(0), await opened.keep(90)];
      const had = (await photo.text()).includes('Coyote Wells');
      const has = /exif|coyote/i.test(await upright.file.text());
      return { drawn: await look(await opened.pages[0]!.draw(150)), upright: await look(upright.file), turned: await look(turned.file), type: upright.type, had, has, words: await opened.pages[0]!.words() };
    }, exif);
    assert.deepEqual(said, {
      drawn: { size: [100, 150], red: [true, true, false, false] },
      upright: { size: [200, 300], red: [true, true, false, false] },
      turned: { size: [300, 200], red: [false, true, true, false] },
      type: 'image/jpeg', had: true, has: false, words: null,
    });
  });

  if (existsSync('node_modules/libheif-js')) {
    scenario('a photo from an iPhone opens', async (page) => {
      const open = await openIn(page);
      const said = await open.evaluate(async ({ openFile }, photo) => {
        const opened = await openFile(new File([Uint8Array.from(atob(photo), (letter) => letter.charCodeAt(0))], 'IMG_0412.HEIC'));
        const { file, type } = await opened.keep(0);
        const picture = await createImageBitmap(file);
        const pen = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
        pen.drawImage(picture, 0, 0);
        const isRed = [8, 88].map((x) => pen.getImageData(x, 30, 1, 1).data).map(([red, , blue]) => red! > blue! + 90);
        return { type: opened.type, kept: type, size: [picture.width, picture.height], isRed };
      }, HEIC);
      assert.deepEqual(said, { type: 'image/heic', kept: 'image/jpeg', size: [96, 64], isRed: [true, false] });
    });
  }

  scenario('a photo from an iPhone isn’t called damaged when a part of Glovebox is missing', async (page) => {
    await page.route('**/scan/heic/*', (route) => route.fulfill({ contentType: 'text/javascript', body: 'throw new Error()' }));
    assert.match(await whyNot(await openIn(page), atob(HEIC)), /didn’t load/);
  });

  scenario('a receipt on a table is cut out and laid flat', async (page) => {
    const open = await openIn(page);
    const { kept, drawn, preview, letters, longest } = await open.evaluate(async ({ openFile }) => {
      const canvas = new OffscreenCanvas(1600, 1200);
      const pen = canvas.getContext('2d')!;
      pen.fillStyle = '#6b4a2f';
      pen.fillRect(0, 0, 1600, 1200);
      pen.fillStyle = '#f2f1ec';
      for (const [x, y] of [[420, 160], [1150, 110], [1230, 1080], [330, 1040]] as const) pen.lineTo(x, y);
      pen.fill();
      pen.fillStyle = '#222';
      pen.font = '32px sans-serif';
      for (let line = 0; line < 12; line++) pen.fillText('Oil filter, synthetic oil', 520, 300 + line * 50);
      pen.fillStyle = 'red';
      pen.fillRect(445, 185, 40, 40);
      pen.fillStyle = 'blue';
      pen.fillRect(1160, 1010, 40, 40);
      const opened = await openFile(new File([await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })], 'receipt.jpg'));
      const look = async (source: ImageBitmapSource) => {
        const picture = await createImageBitmap(source);
        const pen = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
        pen.drawImage(picture, 0, 0);
        const { data } = pen.getImageData(0, 0, picture.width, picture.height);
        /** The middle of all dots like that, in shares, and how many there are. */
        const middle = (is: (red: number, green: number, blue: number) => boolean) => {
          let [count, x, y] = [0, 0, 0];
          for (let at = 0; at < data.length / 4; at++) if (is(data[at * 4]!, data[at * 4 + 1]!, data[at * 4 + 2]!)) [count, x, y] = [count + 1, x + (at % picture.width), y + Math.floor(at / picture.width)];
          return { x: x / count / picture.width, y: y / count / picture.height, share: (count / data.length) * 4 };
        };
        return { slim: picture.height / picture.width, red: middle((r, g, b) => r > 180 && g < 90 && b < 90), blue: middle((r, g, b) => b > 180 && r < 90 && g < 90), table: middle((r, g, b) => r > 60 && r < 150 && r - b > 35 && g < 110).share };
      };
      const preview = new Image();
      preview.src = (await opened.preview(0))!;
      await preview.decode();
      return { kept: await look((await opened.keep(0)).file), drawn: await look(await opened.pages[0]!.draw(1000)), preview: await look(preview), letters: preview.src.length, longest: preview.height };
    });
    for (const seen of [kept, drawn, preview]) {
      assert.ok(seen.table < 0.06, `The table still takes ${seen.table}`);
      assert.ok(seen.red.x < 0.1 && seen.red.y < 0.1 && seen.blue.x > 0.9 && seen.blue.y > 0.9, JSON.stringify(seen));
      assert.ok(seen.slim > 1.15 && seen.slim < 1.35, `${seen.slim}`);
    }
    assert.ok(letters < 6200 && longest === 160, `${letters} ${longest}`);
  });

  scenario('a huge photo becomes small enough to keep', async (page) => {
    const open = await openIn(page);
    const said = await open.evaluate(async ({ openFile }) => {
      const canvas = new OffscreenCanvas(4200, 3000);
      const pen = canvas.getContext('2d')!;
      const pixels = pen.createImageData(canvas.width, canvas.height);
      // Gravel, the hardest there is to make small.
      new Uint32Array(pixels.data.buffer).forEach((_, at, all) => (all[at] = 0xff000000 | (Math.random() * 0xffffff)));
      pen.putImageData(pixels, 0, 0);
      const opened = await openFile(new File([await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })], 'gravel.jpg'));
      const { file, type } = await opened.keep(0);
      const picture = await createImageBitmap(file);
      return { type, size: file.size, longest: picture.width, preview: (await opened.preview(0))!.length };
    });
    assert.ok(said.type === 'image/jpeg' && said.longest < 3200 && said.size <= 700_000 && said.preview <= 6200, JSON.stringify(said));
  });

  scenario('a screenshot stays as it is, and what is transparent becomes white', async (page) => {
    const open = await openIn(page);
    const said = await open.evaluate(async ({ openFile }) => {
      const canvas = new OffscreenCanvas(400, 6000);
      const pen = canvas.getContext('2d')!;
      pen.fillStyle = '#334';
      pen.fillRect(0, 0, 400, 3000);
      pen.fillStyle = '#fff';
      pen.fillRect(40, 100, 320, 2800);
      const opened = await openFile(new File([await canvas.convertToBlob()], 'screen.png'));
      const picture = await createImageBitmap((await opened.keep(0)).file);
      const seen = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
      seen.drawImage(picture, 0, 0);
      return { width: picture.width, height: picture.height, below: [...seen.getImageData(200, 5000, 1, 1).data] };
    });
    assert.deepEqual(said, { width: 400, height: 6000, below: [255, 255, 255, 255] });
  });

  scenario('a text becomes lines, and they are drawn where they say', async (page) => {
    const open = await openIn(page);
    const said = await open.evaluate(async ({ openFile }) => {
      const opened = await openFile(new File(['DUSTY’S LUBE\r\n\r\nOil change          $49.99\r\nTotal\t$49.99\r\n'], 'pasted.txt'));
      const pieces = (await opened.pages[0]!.words())!;
      const picture = await opened.pages[0]!.draw(1200);
      const pen = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
      pen.drawImage(picture, 0, 0);
      const inks = pieces.map(({ x, y, width, height }) => {
        const { data } = pen.getImageData(x * picture.width, y * picture.height, width * picture.width, height * picture.height);
        return data.filter((value, at) => at % 4 === 0 && value < 128).length;
      });
      const { data } = pen.getImageData(0, 0, picture.width, picture.height);
      return { texts: pieces.map(({ text }) => text), inBoxes: inks.every((ink) => ink > 50), outside: data.filter((value, at) => at % 4 === 0 && value < 128).length - inks.reduce((a, b) => a + b), type: (await opened.keep(0)).type };
    });
    assert.deepEqual(said, { texts: ['DUSTY’S LUBE', 'Oil change', '$49.99', 'Total', '$49.99'], inBoxes: true, outside: 0, type: 'text/plain' });
  });

  scenario('a mail shows what it says, unless an invoice came with it', async (page) => {
    const open = await openIn(page);
    const head = 'From: Dusty’s Lube <hello@dustys.example>\r\nTo: Dana <dana@mail.example>\r\nSubject: Your receipt\r\nDate: Sat, 14 Mar 2026 10:12:00 -0700\r\nMIME-Version: 1.0\r\n';
    const html = '<style>p { color: red }</style><p>Oil change <b>$49.99</b></p><img src="https://dustys.example/seen.gif"><script>document.title = "ran"</script><p hidden>secret</p><p style="display:none">more of it</p>';
    const [said] = await wordsIn(open, `${head}Content-Type: text/html\r\n\r\n${html}`, 'receipt.eml');
    assert.deepEqual(said?.map(({ text }) => text), ['From: Dusty’s Lube <hello@dustys.example>', 'Date: Mar 14, 2026', 'Subject: Your receipt', 'Oil change $49.99']);
    assert.equal(await page.title(), 'Test');

    const twice = `${head}Content-Type: multipart/alternative; boundary=b\r\n\r\n--b\r\n\r\nPlease look at the page\r\n--b\r\nContent-Type: text/html\r\n\r\n<table><tr><td>Oil</td><td>$49.99</td></tr></table>\r\n--b--`;
    const [once] = await wordsIn(open, twice, 'receipt.eml');
    assert.deepEqual(once?.slice(3).map(({ text }) => text), ['Oil', '$49.99']);

    const invoice = Buffer.from(pdf([at(72, 700, 'Invoice 4711')])).toString('base64');
    const mail = `${head}Content-Type: multipart/mixed; boundary="x"\r\n\r\n--x\r\nContent-Type: text/html\r\n\r\n${html}\r\n--x\r\nContent-Type: application/octet-stream; name="invoice.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n${invoice}\r\n--x--`;
    const opened = await open.evaluate(async ({ openFile }, mail) => {
      const { name, type, pages } = await openFile(new File([mail], 'receipt.eml'));
      return { name, type, texts: (await pages[0]!.words())?.map(({ text }) => text) };
    }, mail);
    assert.deepEqual(opened, { name: 'invoice.pdf', type: 'application/pdf', texts: ['Invoice 4711'] });
  });

  scenario('a spreadsheet gives its cells', async (page) => {
    const open = await openIn(page);
    const link = (id: string, type: string, target: string) => `<Relationships><Relationship Id="${id}" Type="http://x/${type}" Target="${target}"/></Relationships>`;
    const parts = {
      '_rels/.rels': link('a', 'officeDocument', 'xl/workbook.xml'),
      'xl/workbook.xml': '<workbook xmlns:r="r"><sheets><sheet name="Log" sheetId="1" r:id="b"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': link('b', 'worksheet', 'worksheets/sheet1.xml'),
      'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row><c t="inlineStr"><is><t>Oil</t></is></c><c><v>49.99</v></c></row></sheetData></worksheet>',
    };
    const said = await open.evaluate(async ({ openFile }, xlsx) => {
      const all = [new File([new Uint8Array(xlsx)], 'log.xlsx'), new File(['Date,Work,Cost\n3/14/2026,Oil,49.99\n'], 'log.csv')];
      return Promise.all(all.map(async (file) => {
        const opened = await openFile(file);
        const { file: kept } = await opened.keep(0);
        return { sheets: opened.sheets, pages: opened.pages.length, preview: await opened.preview(0), same: kept.size === file.size };
      }));
    }, [...zip(Object.entries(parts).map(([path, xml]) => [path, new TextEncoder().encode(xml)]))]);
    assert.deepEqual(said, [
      { sheets: [{ name: 'Log', cells: [['Oil', '49.99']] }], pages: 0, preview: undefined, same: true },
      { sheets: [{ name: '', cells: [['Date', 'Work', 'Cost'], ['3/14/2026', 'Oil', '49.99']] }], pages: 0, preview: undefined, same: true },
    ]);
  });

  scenario('what can’t be opened says why', async (page) => {
    const open = await openIn(page);
    assert.equal(await whyNot(open, ''), 'empty');
    assert.equal(await whyNot(open, ' \n '), 'empty', 'only spaces');
    assert.equal(await whyNot(open, '%PDF-1.7\nnothing in it'), 'damaged');
    assert.equal(await whyNot(open, '\xff\xd8\xff\xe0 no photo'), 'damaged');
    assert.equal(await whyNot(open, 'PK\x03\x04 xl/workbook.xml, and then it ends'), 'damaged');
    assert.equal(await whyNot(open, 'PK\x03\x04 word/document.xml'), 'unknown');
    assert.equal(await whyNot(open, `\xd0\xcf\x11\xe0 ${[...'EncryptedPackage'].join('\0')}`), 'locked', 'Excel with a password');
    assert.equal(await whyNot(open, '\0\x01\x02\x03\x04\x05'.repeat(9)), 'unknown');
    const said = await open.evaluate(async ({ openFile }) => {
      const why = (file: File) => openFile(file).then(() => 'opened', (error) => error.why);
      return [await why(new File([new Uint8Array(50 * 1024 * 1024 + 1)], 'movie.mov')), await why(new File([await (await fetch('/test/papers/locked.pdf')).blob()], 'locked.pdf'))];
    });
    assert.deepEqual(said, ['too-large', 'locked']);
  });

  scenario('a kept paper is drawn page by page, and turned', async (page) => {
    const open = await openIn(page);
    const said = await open.evaluate(async ({ drawPaper }, content) => {
      const file = new Blob([content]);
      const look = async (page: number, longest: number, turned?: 90) => {
        const picture = await drawPaper(file, 'application/pdf', page, longest, turned);
        const pen = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
        pen.drawImage(picture, 0, 0);
        const dark = [...pen.getImageData(0, 0, picture.width, picture.height).data].flatMap((value, at) => (at % 4 === 0 && value < 128 ? [(at / 4) % picture.width / picture.width] : []));
        return [picture.width, picture.height, Math.round((dark.reduce((sum, x) => sum + x, 0) / dark.length) * 10)];
      };
      const canvas = new OffscreenCanvas(300, 200);
      canvas.getContext('2d')!.fillRect(0, 0, 9, 9);
      const photo = await drawPaper(await canvas.convertToBlob({ type: 'image/webp' }), 'image/webp', 0, 150, 90);
      return { pages: [await look(0, 792), await look(1, 792), await look(0, 396, 90)], beyond: await drawPaper(file, 'application/pdf', 7, 100).catch((error) => error.why), photo: [photo.width, photo.height] };
    }, pdf([at(72, 700, 'First'), at(540, 700, 'Second')]));
    assert.deepEqual(said, { pages: [[612, 792, 1], [612, 792, 9], [396, 306, 9]], beyond: 'damaged', photo: [100, 150] });
  });
});
