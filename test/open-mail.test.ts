import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attachedTo, textOfMail } from '../src/web/scan/open-mail.ts';

const HEAD = ['From: =?UTF-8?Q?Dusty=E2=80=99s_Lube?=', ' <hello@dustys.example>', 'Subject: =?utf-8?B?WW91ciByZWNlaXB0?= =?utf-8?B?IDQ3MTE=?=', 'Date: Sat, 14 Mar 2026 10:12:00 -0700', 'MIME-Version: 1.0'];
const mail = (...lines: string[]) => Buffer.from([...HEAD, ...lines].join('\r\n'), 'latin1');
const mixed = (...parts: string[][]) => mail('Content-Type: multipart/mixed; boundary="a b"', '', ...parts.flatMap((lines) => ['--a b', ...lines]), '--a b--', '');
const file = (name: string, content: string, type = 'application/octet-stream') => [`Content-Type: ${type}; name="${name}"`, 'Content-Transfer-Encoding: base64', 'Content-Disposition: attachment', '', Buffer.from(content, 'latin1').toString('base64')];

test('a mail says who sent it, when, and what is in it', () => {
  const said = textOfMail(mail('Content-Type: text/plain; charset=iso-8859-1', 'Content-Transfer-Encoding: quoted-printable', '', 'Oil change =96 $49.99, paid with your card, =', 'thanks!'));
  assert.equal(said, 'From: Dusty’s Lube <hello@dustys.example>\nDate: Mar 14, 2026\nSubject: Your receipt 4711\n\nOil change – $49.99, paid with your card, thanks!');
});

test('the invoice in a mail comes first, and a logo doesn’t count', async () => {
  const text = ['Content-Type: text/plain', '', 'Your invoice is attached.'];
  const logo = file('logo.png', '\x89PNG\r\n\x1a\n and a few dots', 'image/png');
  assert.equal(attachedTo(mixed(text, logo)), undefined);
  assert.equal(attachedTo(mixed(text, logo, file('Terms.pdf', '%PDF-1.7 terms'), file('Invoice 4711.pdf', '%PDF-1.7 invoice')))?.name, 'Invoice 4711.pdf');
  const forwarded = mixed(['Content-Type: message/rfc822', '', ...mixed(text, file('=?utf-8?Q?R=C3=A9paration.pdf?=', '%PDF-1.7 inside')).toString('latin1').split('\r\n')]);
  const inside = attachedTo(forwarded);
  assert.deepEqual([inside?.name, await inside?.text()], ['Réparation.pdf', '%PDF-1.7 inside']);
  const photo = file('IMG_1.jpg', `\xff\xd8\xff${'x'.repeat(100_000)}`, 'image/jpeg');
  assert.equal(attachedTo(mixed(text, photo))?.name, 'IMG_1.jpg');
  assert.equal(attachedTo(mixed(['', 'Oil change: $49.99'], photo)), undefined, 'the mail has the prices itself');
});
