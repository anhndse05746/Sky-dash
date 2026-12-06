import validator from 'gltf-validator';
import fs from 'node:fs';
for (const dir of ['../glb-uncompressed', '../models']) {
  if (!fs.existsSync(dir)) {
    console.log('skip', dir, '(not generated)');
    continue;
  }
  for (const f of fs.readdirSync(dir).filter((name) => name.endsWith('.glb'))) {
    const r = await validator.validateBytes(
      new Uint8Array(fs.readFileSync(`${dir}/${f}`)),
      { uri: f },
    );
    const i = r.issues;
    console.log(
      dir.split('/').pop(),
      f,
      `errors=${i.numErrors} warnings=${i.numWarnings} infos=${i.numInfos}`,
      i.messages
        .filter((m) => m.severity < 2)
        .slice(0, 3)
        .map((m) => m.code + ' ' + m.pointer)
        .join(' | '),
    );
  }
}
