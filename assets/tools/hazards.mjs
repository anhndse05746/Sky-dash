import {
  Mesh,
  box,
  loft,
  ring,
  rectRing,
  cyl,
  cone,
  ico,
  prismZ,
  M,
  V,
} from './lib.mjs';
import { newDoc, prim, addAnim } from './gltfkit.mjs';
import { P } from './palette.mjs';

const PI = Math.PI;
function single(name, parts, extras) {
  // parts: [{name, lit?:Mesh, neon?:Mesh, pos, rot, scale}]; returns doc
  const ctx = newDoc(name);
  const root = ctx.doc.createNode(name);
  ctx.scene.addChild(root);
  const nodes = {};
  for (const p of parts) {
    const n = ctx.doc.createNode(p.name);
    if (p.pos) n.setTranslation(p.pos);
    if (p.rot) n.setRotation(p.rot);
    if (p.scale) n.setScale(p.scale);
    if (p.lit || p.neon) {
      const mesh = p.meshRef ?? ctx.doc.createMesh(p.name + '_mesh');
      if (!p.meshRef) {
        if (p.lit) mesh.addPrimitive(prim(ctx, p.lit.jitter(0.03, 3), ctx.lit));
        if (p.neon) mesh.addPrimitive(prim(ctx, p.neon, ctx.neon));
        p.mesh = mesh;
      }
      n.setMesh(mesh);
    }
    (p.parent ? nodes[p.parent] : root).addChild(n);
    nodes[p.name] = n;
  }
  root.setExtras({
    skydash: {
      asset: name,
      root: 'identity',
      move: 'gltf.scene or this identity root; never a scaled mesh child',
      ...extras,
    },
  });
  return { ctx, root, nodes };
}
import { THREE } from './lib.mjs';
const quat = (rx, ry, rz) =>
  new THREE.Quaternion()
    .setFromEuler(
      new THREE.Euler((rx * PI) / 180, (ry * PI) / 180, (rz * PI) / 180),
    )
    .toArray();

// ---------------------------------------------------------------- COIN (single neon primitive, 96 tris)
function coin() {
  const N = 12,
    prof = [
      [0, 0.06, 'shine'],
      [0.2, 0.06, 'shine'],
      [0.35, 0.04, 'gold'],
      [0.35, -0.04, 'rim'],
      [0.2, -0.06, 'shine'],
      [0, -0.06, 'shine'],
    ];
  const C = { shine: P.coinShine, gold: P.coinGold, rim: P.coinRim };
  const m = new Mesh();
  // revolve around Z axis: profile (r, z)
  const at = (r, z, k) =>
    V(Math.sin((k / N) * 2 * PI) * r, Math.cos((k / N) * 2 * PI) * r, z);
  const away = V(0, 0, 0);
  for (let k = 0; k < N; k++) {
    // front cap (fan), front bevel, wall, back bevel, back cap
    m.tri(at(0, 0.06, 0), at(0.2, 0.06, k), at(0.2, 0.06, k + 1), P.coinShine, {
      toward: V(0, 0, 1),
    });
    m.quad(
      at(0.2, 0.06, k),
      at(0.35, 0.04, k),
      at(0.35, 0.04, k + 1),
      at(0.2, 0.06, k + 1),
      k % 2 ? P.coinGold : '#FFD95E',
      { toward: V(0, 0, 1) },
    );
    m.quad(
      at(0.35, 0.04, k),
      at(0.35, -0.04, k),
      at(0.35, -0.04, k + 1),
      at(0.35, 0.04, k + 1),
      P.coinRim,
      { away },
    );
    m.quad(
      at(0.2, -0.06, k),
      at(0.35, -0.04, k),
      at(0.35, -0.04, k + 1),
      at(0.2, -0.06, k + 1),
      k % 2 ? P.coinGold : '#FFD95E',
      { toward: V(0, 0, -1) },
    );
    m.tri(
      at(0, -0.06, 0),
      at(0.2, -0.06, k),
      at(0.2, -0.06, k + 1),
      P.coinShine,
      { toward: V(0, 0, -1) },
    );
  }
  const ctx = newDoc('coin');
  const root = ctx.doc.createNode('coin');
  ctx.scene.addChild(root);
  // Mesh lives on a child so quantize's decode scale stays off the named root.
  root.addChild(
    ctx.doc
      .createNode('disc')
      .setMesh(
        ctx.doc.createMesh('coin_mesh').addPrimitive(prim(ctx, m, ctx.neon)),
      ),
  );
  root.setExtras({
    skydash: {
      asset: 'coin',
      root: 'identity',
      move: 'gltf.scene or this identity root; never a scaled mesh child',
      pivot: 'centre of disc',
      radius: 0.35,
      thickness: 0.12,
      face: '+/-Z',
      note: 'Single neon (unlit) primitive on child "disc": ideal for one InstancedMesh. Spin the identity root about Y in code.',
    },
  });
  return ctx.doc;
}

// ---------------------------------------------------------------- BEAM GATE
function beamGate() {
  // beam: 1 m long unit mesh along X, 0.5 x 0.5 section; scale.x = bar length (3..6 m)
  const beam = new Mesh();
  const S = 0.25,
    W = 0.1;
  const faceCols = {
    py: [P.magenta, P.magentaCore, P.magenta],
    ny: [P.magentaDark, P.magenta, P.magentaDark],
    pz: [P.magenta, P.magentaCore, P.magenta],
    nz: [P.magenta, P.magentaCore, P.magenta],
  };
  const zs = [-S, -W, W, S];
  for (let i = 0; i < 3; i++) {
    const a = zs[i],
      b = zs[i + 1];
    beam.quad(
      V(-0.5, S, a),
      V(-0.5, S, b),
      V(0.5, S, b),
      V(0.5, S, a),
      faceCols.py[i],
      { away: V() },
    ); // top
    beam.quad(
      V(-0.5, -S, a),
      V(0.5, -S, a),
      V(0.5, -S, b),
      V(-0.5, -S, b),
      faceCols.ny[i],
      { away: V() },
    ); // bottom
    beam.quad(
      V(-0.5, a, S),
      V(0.5, a, S),
      V(0.5, b, S),
      V(-0.5, b, S),
      faceCols.pz[i],
      { away: V() },
    ); // +z
    beam.quad(
      V(-0.5, a, -S),
      V(-0.5, b, -S),
      V(0.5, b, -S),
      V(0.5, a, -S),
      faceCols.nz[i],
      { away: V() },
    ); // -z
  }
  beam.quad(
    V(-0.5, -S, -S),
    V(-0.5, -S, S),
    V(-0.5, S, S),
    V(-0.5, S, -S),
    P.magentaDark,
    { away: V() },
  );
  beam.quad(
    V(0.5, -S, -S),
    V(0.5, S, -S),
    V(0.5, S, S),
    V(0.5, -S, S),
    P.magentaDark,
    { away: V() },
  );
  // emitter: authored at x=0, faces +X (beam side). Inner face at x=+0.25 relative to node? -> node sits at +-(L/2+0.25)
  const lit = new Mesh(),
    neon = new Mesh();
  const body = loft(
    [
      ring(8, 0.5, 0.5, -0.25, { rot: PI / 8 }),
      ring(8, 0.5, 0.5, 0.2, { rot: PI / 8 }),
    ],
    P.gunmetal,
    { capA: true },
  );
  const bodyX = M([0, 0, 0], [0, 0, -90]);
  lit.merge(body, bodyX);
  const neck = loft(
    [
      ring(8, 0.4, 0.4, 0.2, { rot: PI / 8 }),
      ring(8, 0.34, 0.34, 0.24, { rot: PI / 8 }),
    ],
    P.gunmetalLight,
    { capB: false },
  );
  lit.merge(neck, bodyX);
  for (const [sy, sz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    lit.merge(
      box(
        [-0.12, sy * 0.5, sz * 0.5],
        [0.34, sz ? 0.16 : 0.1, sz ? 0.1 : 0.16],
        P.gunmetalLight,
      ),
    ); // fins
  neon.merge(
    loft(
      [
        ring(8, 0.525, 0.525, 0.0, { rot: PI / 8 }),
        ring(8, 0.525, 0.525, 0.06, { rot: PI / 8 }),
      ],
      P.magenta,
    ),
    bodyX,
  );
  neon.merge(
    loft(
      [
        ring(8, 0.34, 0.34, 0.24, { rot: PI / 8 }),
        ring(8, 0.28, 0.28, 0.255, { rot: PI / 8 }),
      ],
      P.magentaCore,
      { capB: true },
    ),
    bodyX,
  );
  // Both emitters baked in (x = -2.25 faces +X, x = +2.25 mirrored). One morph target "length" moves every vertex
  // outward by 1 m * sign(x): bar length L = 4 + 2*w  (w = -0.5 -> 3 m, 0 -> 4 m, 1 -> 6 m).
  const litAll = new Mesh(),
    neonAll = new Mesh();
  litAll.merge(lit, M([-2.25, 0, 0])).merge(lit, M([2.25, 0, 0], [0, 180, 0]));
  neonAll
    .merge(neon, M([-2.25, 0, 0]))
    .merge(neon, M([2.25, 0, 0], [0, 180, 0]))
    .merge(beam, M([0, 0, 0], [0, 0, 0], [4, 1, 1]));
  const morph = (x, y, z) => [Math.sign(x) * 1, 0, 0];
  morph.targetName = 'length';
  const ctx = newDoc('beam_gate');
  const root = ctx.doc.createNode('beam_gate');
  ctx.scene.addChild(root);
  // Quantize decode scale stays on "bar". Rotate/translate the identity root.
  root.addChild(
    ctx.doc.createNode('bar').setMesh(
      ctx.doc
        .createMesh('beam_gate_mesh')
        .addPrimitive(prim(ctx, litAll.jitter(0.03, 3), ctx.lit, { morph }))
        .addPrimitive(prim(ctx, neonAll, ctx.neon, { morph }))
        .setWeights([0])
        .setExtras({ targetNames: ['length'] }),
    ),
  );
  root.setExtras({
    skydash: {
      asset: 'beam_gate',
      root: 'identity',
      move: 'gltf.scene or this identity root; never a scaled mesh child',
      pivot: 'centre of bar; bar along X',
      defaultLength: 4,
      length:
        'child "bar" mesh.morphTargetInfluences[0] = w ; L = 4 + 2w  (w=-0.5 -> 3 m, 1 -> 6 m); morph name "length"',
      usage:
        'Rotate the identity root about Z for vertical (90) / diagonal (+-45). Visual bar section 0.5 m; hitbox is 0.8x (in code). Bar is the 0.5 m magenta box; emitters sit beyond its ends.',
    },
  });
  return ctx.doc;
}

// ---------------------------------------------------------------- SPINNER ROD (4 m tip to tip, pivot at centre, spins about Z)
function spinnerRod() {
  const lit = new Mesh(),
    neon = new Mesh();
  const seg = 0.45,
    nseg = 8,
    L = nseg * seg; // 3.6 m neon core
  for (let i = 0; i < nseg; i++) {
    const x0 = -L / 2 + i * seg,
      x1 = x0 + seg,
      c = i % 2 ? P.amberCore : P.amber,
      d = i % 2 ? P.amber : P.amberDark;
    const S = 0.25;
    neon.quad(V(x0, S, -S), V(x0, S, S), V(x1, S, S), V(x1, S, -S), c, {
      away: V(0, 0, 0),
    });
    neon.quad(V(x0, -S, -S), V(x1, -S, -S), V(x1, -S, S), V(x0, -S, S), d, {
      away: V(),
    });
    neon.quad(V(x0, -S, S), V(x1, -S, S), V(x1, S, S), V(x0, S, S), c, {
      away: V(),
    });
    neon.quad(V(x0, -S, -S), V(x0, S, -S), V(x1, S, -S), V(x1, -S, -S), c, {
      away: V(),
    });
  }
  // dark tip caps (0.2 m) so total = 4.0 m
  for (const s of [1, -1]) {
    const cap = box([s * (L / 2 + 0.1), 0, 0], [0.2, 0.56, 0.56], P.gunmetal);
    lit.merge(cap);
  }
  // hub on the Z axis
  lit.merge(
    loft(
      [
        ring(8, 0.34, 0.34, -0.3, { rot: PI / 8 }),
        ring(8, 0.34, 0.34, 0.3, { rot: PI / 8 }),
      ],
      P.gunmetal,
      { capA: true, capB: true },
    ),
    M([0, 0, 0], [90, 0, 0]),
  );
  neon.merge(
    loft(
      [
        ring(8, 0.37, 0.37, -0.1, { rot: PI / 8 }),
        ring(8, 0.37, 0.37, 0.1, { rot: PI / 8 }),
      ],
      P.amberCore,
    ),
    M([0, 0, 0], [90, 0, 0]),
  );
  const p = single('spinner_rod', [{ name: 'spinner', lit, neon }], {
    pivot: 'centre of bar = spin axis (rotate node about Z)',
    length: 4,
    crossSection: 0.5,
    note: 'rotation in code, no baked animation',
  });
  return p.ctx.doc;
}

// ---------------------------------------------------------------- SEEKER DRONE (faces -Z toward Nova/camera), radius <= 0.5
function seekerDrone() {
  const lit = new Mesh(),
    neon = new Mesh();
  lit.merge(ico(0.3, 1, P.droneBody, [1, 0.85, 1.15]));
  // swept wings (triangle prisms in XZ plane, extruded in Y)
  for (const s of [1, -1]) {
    const tri = [
      [s * 0.2, -0.17],
      [s * 0.2, 0.28],
      [s * 0.5, 0.18],
    ];
    const wing = new Mesh();
    // extrude in Y: build via prism on XZ by swapping axes
    const A = tri.map(([x, z]) => V(x, -0.03, z)),
      B = tri.map(([x, z]) => V(x, 0.03, z)),
      mid = V(s * 0.3, 0, 0.1);
    for (let k = 0; k < 3; k++)
      wing.quad(A[k], A[(k + 1) % 3], B[(k + 1) % 3], B[k], P.dronePlate, {
        away: mid,
      });
    wing.poly(A, P.dronePlate, { away: mid });
    wing.poly(B, P.droneBody, { away: mid });
    lit.merge(wing, M([0, 0, 0], [0, 0, s * -12]));
    // tip lamp (neon)
    neon.merge(box([s * 0.47, -0.02, 0.17], [0.07, 0.07, 0.1], P.crimson));
  }
  // dorsal fin
  const fin = new Mesh();
  {
    const pts = [V(0, 0.22, 0.28), V(0, 0.22, -0.12), V(0, 0.42, 0.22)];
    const a = pts.map((p) => p.clone().setX(-0.025)),
      b = pts.map((p) => p.clone().setX(0.025));
    const mid = V(0, 0.3, 0.12);
    for (let k = 0; k < 3; k++)
      fin.quad(a[k], a[(k + 1) % 3], b[(k + 1) % 3], b[k], P.dronePlate, {
        away: mid,
      });
    fin.poly(a, P.dronePlate, { away: mid });
    fin.poly(b, P.dronePlate, { away: mid });
  }
  lit.merge(fin);
  // forward spikes (towards -Z)
  for (const s of [1, -1])
    lit.merge(
      cone(4, 0.045, 0.2, P.dronePlate).transform(
        M([s * 0.12, 0.02, -0.28], [-90, 0, 0]),
      ),
    );
  // eye (neon) facing -Z
  neon.merge(
    cyl(8, 0.15, 0.15, 0, 0.05, P.crimson, { capB: true, rot: PI / 8 }),
    M([0, 0.0, -0.3], [-90, 0, 0]),
  );
  neon.merge(
    cyl(8, 0.08, 0.08, 0.05, 0.065, P.crimsonCore, { capB: true, rot: PI / 8 }),
    M([0, 0.0, -0.3], [-90, 0, 0]),
  );
  // thruster cone at rear (+Z)
  neon.merge(
    cone(6, 0.1, 0.22, P.crimson).transform(M([0, 0, 0.3], [90, 0, 0])),
  );
  lit.merge(
    cyl(6, 0.12, 0.12, 0, 0.06, P.gunmetal, { capA: true }),
    M([0, 0, 0.27], [90, 0, 0]),
  );
  // equator ring light
  neon.merge(
    loft(
      [
        ring(8, 0.305, 0.305, -0.015, { rot: PI / 8 }),
        ring(8, 0.305, 0.305, 0.015, { rot: PI / 8 }),
      ],
      P.crimsonDark,
    ).transform(M([0, 0, 0.02])),
  );
  const p = single('seeker_drone', [{ name: 'drone', lit, neon }], {
    pivot: 'centre of body',
    facing: '-Z (eye faces Nova/camera — NOT +Z)',
    visualRadius: 0.5,
    note: 'no baked animation; bank/roll in code',
  });
  return p.ctx.doc;
}

// ---------------------------------------------------------------- PULL FIELD pickup: horseshoe magnet + halo ring
function pullField() {
  const T = 0.07,
    R = 0.26,
    H = 0.3;
  const path = [];
  path.push([-R, H], [-R, 0.12], [-R, 0]);
  for (let i = 1; i <= 5; i++) {
    const a = PI + (i / 6) * PI;
    path.push([Math.cos(a) * R, Math.sin(a) * R]);
  }
  path.push([R, 0], [R, 0.12], [R, H]);
  // tangent-based rect rings in XY plane, thickness T radial (2T), depth 2T along Z
  const rings = path.map(([x, y], i) => {
    const prev = path[Math.max(0, i - 1)],
      next = path[Math.min(path.length - 1, i + 1)];
    let tx = next[0] - prev[0],
      ty = next[1] - prev[1];
    const l = Math.hypot(tx, ty);
    tx /= l;
    ty /= l;
    const nx = -ty,
      ny = tx; // in-plane normal
    return [
      V(x + nx * T, y + ny * T, -T),
      V(x + nx * T, y + ny * T, T),
      V(x - nx * T, y - ny * T, T),
      V(x - nx * T, y - ny * T, -T),
    ];
  });
  const cf = (i, k) => {
    const tip = i < 1 || i >= rings.length - 2;
    const base = [P.mintDark, P.mint, P.mintDark, P.mint][k < 0 ? 1 : k % 4];
    return tip
      ? [P.mintBright, P.mintBright, '#B8F5D8', P.mintBright][k < 0 ? 0 : k % 4]
      : base;
  };
  const neonMag = loft(rings, cf, { capA: true, capB: true });
  // halo: hex ring (12 segs) tube
  const halo = new Mesh();
  const HR = 0.58,
    HT = 0.035,
    n = 12;
  const hr = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * PI;
    const c = V(Math.cos(a) * HR, Math.sin(a) * HR, 0);
    const r = V(Math.cos(a), Math.sin(a), 0);
    return [
      c.clone().addScaledVector(r, HT).setZ(-HT),
      c.clone().addScaledVector(r, HT).setZ(HT),
      c.clone().addScaledVector(r, -HT).setZ(HT),
      c.clone().addScaledVector(r, -HT).setZ(-HT),
    ];
  });
  hr.push(hr[0]);
  halo.merge(loft(hr, (i, k) => (i % 2 ? P.mint : P.mintDark)));
  const p = single(
    'pull_field_pickup',
    [
      { name: 'magnet', neon: neonMag },
      { name: 'halo', neon: halo },
    ],
    {
      pivot: 'centre of pickup',
      visualRadius: 0.6,
      pickupRadius: 1.0,
      animations: ['spin'],
      note: 'mint = beneficial pickup colour',
    },
  );
  const ctx = p.ctx;
  addAnim(ctx, 'spin', Object.values(p.nodes), 2.4, 30, {
    0: { rotation: (u) => [0, u * 360, 0] },
    1: { rotation: (u) => [0, 0, -u * 180] },
  });
  return ctx.doc;
}

export const jobs = {
  coin,
  beam_gate: beamGate,
  spinner_rod: spinnerRod,
  seeker_drone: seekerDrone,
  pull_field_pickup: pullField,
};
