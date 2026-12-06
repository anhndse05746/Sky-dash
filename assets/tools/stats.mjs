import { NodeIO } from '@gltf-transform/core';
import {
  KHRMaterialsUnlit,
  KHRMeshQuantization,
  EXTMeshoptCompression,
} from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions([
    KHRMaterialsUnlit,
    KHRMeshQuantization,
    EXTMeshoptCompression,
  ])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const order = [
  'nova',
  'conduit_chunk',
  'beam_gate',
  'spinner_rod',
  'seeker_drone',
  'coin',
  'pull_field_pickup',
];
const rows = [];
for (const n of order) {
  const doc = await io.read(`../models/${n}.glb`);
  const root = doc.getRoot();
  let tris = 0,
    prims = 0,
    verts = 0;
  for (const node of root.listNodes()) {
    const m = node.getMesh();
    if (!m) continue; /* count per node instance for draw calls */
  }
  for (const m of root.listMeshes())
    for (const p of m.listPrimitives()) {
      tris += p.getIndices().getCount() / 3;
      prims++;
      verts += p.getAttribute('POSITION').getCount();
    }
  // draw calls = mesh-node instances x primitives
  let dc = 0;
  for (const node of root.listNodes()) {
    const m = node.getMesh();
    if (m) dc += m.listPrimitives().length;
  }
  // world bbox (rest pose)
  rows.push({
    asset: n,
    tris,
    verts,
    drawCalls: dc,
    materials: root
      .listMaterials()
      .map((m) => m.getName())
      .join('+'),
    anims: root
      .listAnimations()
      .map((a) => a.getName())
      .join(','),
    skins: root.listSkins().length,
    kbShip: +(fs.statSync(`../models/${n}.glb`).size / 1024).toFixed(1),
    kbRaw: +(fs.statSync(`../glb-uncompressed/${n}.glb`).size / 1024).toFixed(
      1,
    ),
    ext: doc
      .getRoot()
      .listExtensionsUsed()
      .map((e) => e.extensionName)
      .join(','),
  });
}
console.table(rows);
fs.writeFileSync('stats.json', JSON.stringify(rows, null, 1));
console.log(
  'total KB ship',
  rows.reduce((a, r) => a + r.kbShip, 0).toFixed(1),
  'raw',
  rows.reduce((a, r) => a + r.kbRaw, 0).toFixed(1),
);
