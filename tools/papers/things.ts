import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { drawHands } from './hands.ts';

const texture = (name: string, size: '2k' | '4k', kind = 'diff') => `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/${size}/${name}/${name}_${kind}_${size}.jpg`;

/**
 * What lies under and around a paper in its photos, about 90 MB. The pictures of tables, floors and cloth are from
 * Poly Haven (CC0), the hand is the generic one of the WebXR input profiles (MIT, Copyright 2019 Amazon).
 */
const THINGS: Record<string, [url: string, sha256: string]> = {
  'wood_table_001.jpg': [texture('wood_table_001', '4k'), '5da68c7ebe8732f029ecbd602cb0d86d2a271e32539df953a0f10efa052b9516'],
  'marble_01.jpg': [texture('marble_01', '4k'), '3c7805a8988323b46d45d747530b659b4aa46e5bfa0b57c3d21083a403de229d'],
  'walnut_veneer.jpg': [texture('walnut_veneer', '4k'), '10e83615504c2d2a8f5a8665ab0d36f550b0ab2a60c6188dc9a317a65e7362ec'],
  'white_planks_clean.jpg': [texture('white_planks_clean', '4k'), '98e10efc3c531983f863439cfb1ecf36b224c913255611248ce6c2af725b1f72'],
  'concrete_floor_02.jpg': [texture('concrete_floor_02', '4k'), 'a583f2b42e921e9e85be823cc5fd59e32ab4a94a7866e196287e6651d12187d5'],
  'granite_tile.jpg': [texture('granite_tile', '4k'), '0df360cb6cf83605dce43fab7250dc1e75a59165ebe5e623d7a61e9afb5ae4db'],
  'fine_grained_wood.jpg': [texture('fine_grained_wood', '2k', 'col'), 'd97b1ab2c5206ac43bc0c42f21878da14f4d02497fd21396399406c03f3755a9'],
  'kitchen_wood.jpg': [texture('kitchen_wood', '2k'), 'da11d51f48e4a85959b6c45ac6a6f50e78bc0aac73f094ddbe1040d71633c4e6'],
  'plywood.jpg': [texture('plywood', '2k'), '050a15a796413b91c9cd5ca026dd3c4df83746bb1103ae14ae91503577dead8c'],
  'wood_table_worn.jpg': [texture('wood_table_worn', '2k'), '165cdba449d56ea8e9675116622b95d7af372b7d7c47b8a98a03fcc630f1d51c'],
  'lacquered_cherry_wood.jpg': [texture('lacquered_cherry_wood', '2k'), '15728956eae2ae99a4d23e69f94f9690a063477e253c92d04c7109b7702332b8'],
  'wood_table.jpg': [texture('wood_table', '2k'), 'abf40084777a3abdb8136ea8b643de40ec9bae4b36c865a0206badb1cacd07a7'],
  'fabric_leather_01.jpg': [texture('fabric_leather_01', '2k'), 'ca8123e6c031365fd782323bee05ce9da8bf05cc2ed57a83a66f0874923648d8'],
  'fabric_leather_02.jpg': [texture('fabric_leather_02', '2k'), 'd2cd2e14face20b152dffd1d59a48d91bbef7b516242bc39c401c09d018e7eb8'],
  'denim_fabric_03.jpg': [texture('denim_fabric_03', '2k'), 'f7456ece0e77f29ac3594e6965ee61f69998f17311bd5f0e0774092c573ef520'],
  'rough_linen.jpg': [texture('rough_linen', '2k'), 'e71016e08dfebea1dd4e8a2a675e3b617a889a782af782f1abb795906f4db1b4'],
  'jogging_melange.jpg': [texture('jogging_melange', '2k'), 'cb84b8a621003c11eede17c349b1a21bc43abe6d9bbb79928cb82b8aa4c69c3c'],
  'dirty_carpet.jpg': [texture('dirty_carpet', '2k'), '6337d3ef1a11ca8bea2d31b86da15a65f10ae92c7f3345fae62924bae194f6c0'],
  'metal_plate.jpg': [texture('metal_plate', '2k'), '864c9a653acd1f5034c9bbe7f955b18cc9687a81bbdfa805e7a2319939676910'],
  'hand.glb': [
    'https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0.19/dist/profiles/generic-hand/right.glb',
    '291790c14f7f88a7f9bd35330c47392ed8e8d395ae6728f4bb7089f1bc1f2b96',
  ],
};

/** Fetches what is missing. Every file has to be exactly the one that was looked at before. */
export async function bringThings(browser: Browser, folder: string): Promise<void> {
  mkdirSync(folder, { recursive: true });
  await Promise.all(
    Object.entries(THINGS).map(async ([name, [url, sha256]]) => {
      const place = join(folder, name);
      if (existsSync(place) && hashOf(readFileSync(place)) === sha256) return;
      const answer = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
      if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
      const file = Buffer.from(await answer.arrayBuffer());
      if (hashOf(file) !== sha256) throw new Error(`${url} has changed`);
      writeFileSync(place, file);
    }),
  );
  await drawHands(browser, folder);
}

const hashOf = (file: Buffer): string => createHash('sha256').update(file).digest('hex');
