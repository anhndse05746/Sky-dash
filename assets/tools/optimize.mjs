import { NodeIO } from '@gltf-transform/core';
import {
  KHRMaterialsUnlit,
  KHRMeshQuantization,
  EXTMeshoptCompression,
} from '@gltf-transform/extensions';
import {
  dedup,
  weld,
  prune,
  quantize,
  meshopt,
  reorder,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const ext = [KHRMaterialsUnlit, KHRMeshQuantization, EXTMeshoptCompression];
const io = new NodeIO().registerExtensions(ext).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
});
fs.mkdirSync('../models', { recursive: true });
fs.mkdirSync('../glb-uncompressed', { recursive: true });
for (const f of fs.readdirSync('raw').filter((f) => f.endsWith('.glb'))) {
  // 1) uncompressed, welded (debug / fallback loader)
  let doc = await io.read(`raw/${f}`);
  await doc.transform(dedup(), weld({ tolerance: 0 }), prune());
  await io.write(`../glb-uncompressed/${f}`, doc);
  // 2) shipping: quantize (16-bit colours: dark linear values would band at 8 bit) + meshopt
  await doc.transform(
    quantize({
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeColor: 16,
      quantizeTexcoord: 12,
      quantizeWeight: 8,
    }),
    reorder({ encoder: MeshoptEncoder }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );
  await io.write(`../models/${f}`, doc);
  console.log(
    f,
    fs.statSync(`../glb-uncompressed/${f}`).size,
    fs.statSync(`../models/${f}`).size,
  );
}
