// Makes the networks in public/scan/ocr, which read the print in photos: node tools/reading/fetch.mjs
// They are those of PaddleOCR, https://huggingface.co/PaddlePaddle, at a third of their size: without the letters of other
// languages, and with half as many digits in each weight. They are kept in the repository, so this only has to run after a
// change here or of the letters. It prints their names, which src/web/scan/recognize.ts asks for. The start of a file's SHA-256
// is part of its name, so an update can't mix two versions.
import { createHash } from 'node:crypto';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LETTERS } from '../../src/web/scan/recognize-letters.ts';
import { halved, noted, onlyColumns } from './onnx.mjs';

const NETWORKS = [
  {
    does: 'glance',
    name: 'PP-OCRv6_tiny_det_onnx',
    commit: '2ba1506c0380b8f0b03dd142459aac66d4421f6c',
    files: { 'inference.onnx': '193bab7a04fca699a6c82e6abb5b81bdb28177f0abd4062552b04908dafb19f8' },
  },
  {
    does: 'find',
    name: 'PP-OCRv6_small_det_onnx',
    commit: '28fe5895c24fd108c19eb3e8479f4ab385fbfc62',
    files: { 'inference.onnx': 'd73e0058b7a8086bbd57f3d10b8bcd4ff95363f67e06e2762b5e814fe9c9410e' },
  },
  {
    does: 'read',
    name: 'PP-OCRv6_tiny_rec_onnx',
    commit: '2612ab37152ae0a677521bae4e1e3d4fb4cf7c30',
    files: {
      'inference.onnx': '9ef676d6ed3c88256a2d92c640c44f25b0c40947e111b14b8be8f594091563e6',
      'inference.yml': '66170210bad538e83fff3c4a3867e547d6bf20b50d64b20347c4b913f3034ea1',
    },
  },
  {
    does: 'read-again',
    name: 'PP-OCRv6_small_rec_onnx',
    commit: 'b8f84f0b80c529de40b4fbb3544b84fa7233a513',
    files: {
      'inference.onnx': '5435fd747c9e0efe15a96d0b378d5bd157e9492ed8fd80edf08f30d02fa24634',
      'inference.yml': 'ab078671bb49f06228eadccd34f1bb501e157f7a047095ffb943ba81512c77d1',
    },
  },
];

const hashOf = (content) => createHash('sha256').update(content).digest('hex');

async function fetched({ name, commit, files }) {
  const contents = await Promise.all(
    Object.entries(files).map(async ([file, hash]) => {
      const answer = await fetch(`https://huggingface.co/PaddlePaddle/${name}/resolve/${commit}/${file}`);
      if (!answer.ok) throw new Error(`${name}/${file}: ${answer.status} ${answer.statusText}`);
      const content = Buffer.from(await answer.arrayBuffer());
      if (hashOf(content) !== hash) throw new Error(`${name}/${file} is not the file it was: its SHA-256 is ${hashOf(content)}`);
      return content;
    }),
  );
  return { model: contents[0], settings: contents[1]?.toString() };
}

/** The first column stands for 'nothing new', the last for a space, and those in between for the letters in the settings. */
function onlyOurLetters(model, settings) {
  const known = [...settings.split('character_dict:\n')[1].matchAll(/^ +- (.+)$/gm)].map(([, letter]) => (letter.startsWith("'") ? letter.slice(1, -1).replace("''", "'") : letter));
  const columns = Array.from(LETTERS, (letter) => {
    if (!known.includes(letter)) throw new Error(`The network doesn't know ${letter}`);
    return known.indexOf(letter) + 1;
  });
  return onlyColumns(model, [0, ...columns, known.length + 1], known.length + 2);
}

const networks = await Promise.all(
  NETWORKS.map(async (network) => {
    const { model, settings } = await fetched(network);
    const small = halved(settings ? onlyOurLetters(model, settings) : model);
    const content = noted(small, `${network.name} by the authors of PaddleOCR, Apache-2.0. Changed: ${settings ? 'only some of the letters are left, and ' : ''}the weights have half as many digits.`);
    return { name: `${network.does}-${hashOf(content).slice(0, 8)}.onnx`, content };
  }),
);

const folder = join(import.meta.dirname, '../../public/scan/ocr');
await mkdir(folder, { recursive: true });
for (const file of await readdir(folder)) if (!networks.some(({ name }) => name === file)) await rm(join(folder, file));
for (const { name, content } of networks) {
  await writeFile(join(folder, name), content);
  console.log(`${name}  ${(content.length / 1e6).toFixed(2)} MB`);
}
