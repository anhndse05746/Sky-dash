import { NodeIO } from '@gltf-transform/core';
import { KHRMaterialsUnlit } from '@gltf-transform/extensions';
import { buildNova } from './nova.mjs';
import fs from 'node:fs';
const io = new NodeIO().registerExtensions([KHRMaterialsUnlit]);
fs.mkdirSync('raw', { recursive: true });
const only = process.argv[2];
const jobs = { nova: buildNova };
for (const mod of ['hazards', 'chunk']) {
  try {
    Object.assign(jobs, (await import(`./${mod}.mjs`)).jobs);
  } catch (e) {
    if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
  }
}
for (const [name, fn] of Object.entries(jobs)) {
  if (only && only !== name) continue;
  await io.write(`raw/${name}.glb`, fn());
  console.log('built', name);
}
