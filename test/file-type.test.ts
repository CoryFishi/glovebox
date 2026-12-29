import assert from 'node:assert/strict';
import { test } from 'node:test';
import { textOf, typeOf, XLSX } from '../src/core/papers/file-type.ts';
import { zip } from '../src/core/zip.ts';

/** A letter stands for a byte. */
const bytes = (content: string) => Buffer.from(content, 'latin1');
const heic = (brand: string) => bytes(`\0\0\0\x18ftyp${brand}\0\0\0\0mif1${brand}`);

test('a file is what its content says, whatever its name is', () => {
  const kinds: Record<string, string> = {
    '\xff\xd8\xff\xe0': 'image/jpeg',
    '\x89PNG\r\n\x1a\n': 'image/png',
    'RIFF\x10\0\0\0WEBPVP8 ': 'image/webp',
    'RIFF\x10\0\0\0WAVEfmt ': 'unknown',
    '%PDF-1.7': 'application/pdf',
    'printed by a register\r\n%PDF-1.3': 'application/pdf',
    'PK\x03\x04 xl/workbook.xml': XLSX,
    'PK\x03\x04 word/document.xml': 'unknown',
    '\xd0\xcf\x11\xe0 an old Excel file': 'unknown',
    '{\\rtf1 Oil change}': 'unknown',
    '<svg xmlns="http://www.w3.org/2000/svg"/>': 'unknown',
  };
  for (const [content, type] of Object.entries(kinds)) assert.equal(typeOf(bytes(content), 'IMG_0412.txt'), type, content);
  assert.equal(typeOf(heic('heic')), 'image/heic');
  assert.equal(typeOf(heic('avif')), 'image/avif');
});

test('a ZIP file isn’t what lies in it', () => {
  const workbook = zip([['[Content_Types].xml', bytes('<Types/>')], ['xl/workbook.xml', bytes('<workbook/>')]]);
  assert.equal(typeOf(workbook), XLSX);
  assert.equal(typeOf(zip([['receipts/log.xlsx', workbook]])), 'unknown');
  assert.equal(typeOf(zip([['may.pdf', bytes('%PDF-1.7')], ['june.pdf', bytes('%PDF-1.7')]])), 'unknown', 'nor with a PDF');
});

test('texts are told apart by what they look like', () => {
  const kinds: Record<string, string> = {
    'Oil change, $49.99\nThanks, and see you soon': 'text/plain',
    'Date,Work,Cost\n3/14/2026,"Oil, filter",49.99\n9/2/2026,Tires,612.00': 'text/csv',
    'Date\tWork\n3/14/2026\tOil': 'text/csv',
    '\n<!DOCTYPE html><p>Oil</p>': 'text/html',
    '<div>Oil</div>': 'text/html',
    'From: Dusty\nTo: Dana\nSubject: Oil\nMIME-Version: 1.0\n\nThanks!': 'message/rfc822',
    // Somebody copied it out of a mail.
    'From: Dusty\nSubject: Oil\n\nThanks!': 'text/plain',
  };
  for (const [content, type] of Object.entries(kinds)) assert.equal(typeOf(bytes(content)), type, content);
  assert.equal(typeOf(bytes('Oil;49.99'), 'log.CSV'), 'text/csv', 'one line says too little, but its name says it');
});

test('a text is read in the letters it was written in', () => {
  const said = 'Dusty’s Lube – 5 Qt';
  assert.equal(textOf(Buffer.from(said)), said);
  assert.equal(textOf(Buffer.from(`\ufeff${said}`)), said);
  assert.equal(textOf(Buffer.from(`\ufeff${said}`, 'utf16le')), said);
  assert.equal(textOf(Buffer.from('Oil change', 'utf16le')), 'Oil change', 'without a mark that says so');
  assert.equal(textOf(Buffer.from(`\ufeff${said}`, 'utf16le').swap16()), said);
  assert.equal(textOf(bytes('Dusty\x92s Lube \x96 5 Qt')), said, 'from an old Windows program');
  assert.equal(textOf(bytes('\0\x01\x02\x03\x05\x06')), null);
});
