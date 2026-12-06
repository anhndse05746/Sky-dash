import { Document, Accessor } from '@gltf-transform/core';
import { KHRMaterialsUnlit } from '@gltf-transform/extensions';
import { THREE } from './lib.mjs';

export function newDoc(name) {
  const doc = new Document();
  doc.createBuffer('buf');
  doc.getRoot().getAsset().generator =
    'Sky Dash Art (procedural, tools/build_assets.mjs)';
  doc.getRoot().getAsset().copyright =
    'Original, made for Sky Dash — project-owned';
  const unlit = doc.createExtension(KHRMaterialsUnlit);
  const lit = doc
    .createMaterial('sd_lit')
    .setBaseColorFactor([1, 1, 1, 1])
    .setMetallicFactor(0)
    .setRoughnessFactor(1)
    .setDoubleSided(false);
  const neon = doc
    .createMaterial('sd_neon')
    .setBaseColorFactor([1, 1, 1, 1])
    .setDoubleSided(false)
    .setExtension('KHR_materials_unlit', unlit.createUnlit());
  const scene = doc.createScene(name);
  return { doc, lit, neon, scene, buf: doc.getRoot().listBuffers()[0] };
}

// Mesh -> primitive (non-indexed, flat normals; weld happens later)
export function prim(
  ctx,
  mesh,
  material,
  { skinned = false, morph = null } = {},
) {
  const { doc, buf } = ctx;
  const n = mesh.tris.length * 3;
  const pos = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    colr = new Float32Array(n * 4);
  const joints = skinned ? new Uint8Array(n * 4) : null,
    weights = skinned ? new Float32Array(n * 4) : null;
  let i = 0;
  const e1 = new THREE.Vector3(),
    e2 = new THREE.Vector3();
  for (const t of mesh.tris) {
    e1.subVectors(t.p[1], t.p[0]);
    e2.subVectors(t.p[2], t.p[0]);
    const nn = e1.cross(e2).normalize();
    for (let k = 0; k < 3; k++, i++) {
      pos.set([t.p[k].x, t.p[k].y, t.p[k].z], i * 3);
      nor.set([nn.x, nn.y, nn.z], i * 3);
      colr.set([t.c[0], t.c[1], t.c[2], 1], i * 4);
      if (skinned) {
        joints[i * 4] = t.j;
        weights[i * 4] = 1;
      }
    }
  }
  const acc = (arr, type) =>
    doc.createAccessor().setArray(arr).setType(type).setBuffer(buf);
  const p = doc
    .createPrimitive()
    .setMaterial(material)
    .setAttribute('POSITION', acc(pos, 'VEC3'))
    .setAttribute('NORMAL', acc(nor, 'VEC3'))
    .setAttribute('COLOR_0', acc(colr, 'VEC4'));
  if (skinned)
    p.setAttribute('JOINTS_0', acc(joints, 'VEC4')).setAttribute(
      'WEIGHTS_0',
      acc(weights, 'VEC4'),
    );
  if (morph) {
    const d = new Float32Array(n * 3);
    for (let k = 0; k < n; k++)
      d.set(morph(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]), k * 3);
    p.addTarget(
      doc
        .createPrimitiveTarget(morph.targetName ?? 'target0')
        .setAttribute('POSITION', acc(d, 'VEC3')),
    );
  }
  return p;
}

// joints: [{name,parent(index|-1),pos:[x,y,z] WORLD rest}] -> creates nodes (local = world - parentWorld), skin
export function makeSkeleton(ctx, defs, rootParent) {
  const { doc, buf } = ctx;
  const nodes = defs.map((d) => doc.createNode(d.name));
  defs.forEach((d, i) => {
    const pw = d.parent >= 0 ? defs[d.parent].pos : [0, 0, 0];
    nodes[i].setTranslation([
      d.pos[0] - pw[0],
      d.pos[1] - pw[1],
      d.pos[2] - pw[2],
    ]);
    if (d.parent >= 0) nodes[d.parent].addChild(nodes[i]);
    else rootParent.addChild(nodes[i]);
  });
  const ibm = new Float32Array(defs.length * 16);
  defs.forEach((d, i) =>
    ibm.set(
      [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -d.pos[0], -d.pos[1], -d.pos[2], 1],
      i * 16,
    ),
  );
  const skin = doc
    .createSkin('nova_skin')
    .setInverseBindMatrices(
      doc.createAccessor().setArray(ibm).setType('MAT4').setBuffer(buf),
    );
  nodes.forEach((n) => skin.addJoint(n));
  skin.setSkeleton(nodes[0]);
  return { nodes, skin };
}

// tracks: {nodeIndex: {rotation:(t)=>[ex,ey,ez deg], translation:(t)=>[x,y,z], scale:(t)=>[x,y,z]}}
export function addAnim(
  ctx,
  name,
  nodes,
  duration,
  fps,
  tracks,
  { loop = true } = {},
) {
  const { doc, buf } = ctx;
  const frames = Math.round(duration * fps) + 1;
  const times = Float32Array.from({ length: frames }, (_, i) => i / fps);
  const anim = doc.createAnimation(name);
  const mk = (arr, type) =>
    doc.createAccessor().setArray(arr).setType(type).setBuffer(buf);
  const input = mk(times, 'SCALAR');
  const addCh = (node, path, out, type) => {
    const s = doc
      .createAnimationSampler()
      .setInput(input)
      .setOutput(mk(out, type))
      .setInterpolation('LINEAR');
    anim.addSampler(s);
    anim.addChannel(
      doc
        .createAnimationChannel()
        .setTargetNode(node)
        .setTargetPath(path)
        .setSampler(s),
    );
  };
  for (const [ni, tr] of Object.entries(tracks)) {
    const node = nodes[+ni];
    if (tr.rotation) {
      const out = new Float32Array(frames * 4);
      const q = new THREE.Quaternion(),
        e = new THREE.Euler(0, 0, 0, 'XYZ');
      let prev = null;
      times.forEach((t, i) => {
        const r = tr.rotation(t / duration, t).map((d) => (d * Math.PI) / 180);
        q.setFromEuler(e.set(r[0], r[1], r[2]));
        if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        prev = q.clone();
        out.set([q.x, q.y, q.z, q.w], i * 4);
      });
      addCh(node, 'rotation', out, 'VEC4');
    }
    for (const path of ['translation', 'scale'])
      if (tr[path]) {
        const out = new Float32Array(frames * 3);
        times.forEach((t, i) => out.set(tr[path](t / duration, t), i * 3));
        addCh(node, path, out, 'VEC3');
      }
  }
  return anim;
}
