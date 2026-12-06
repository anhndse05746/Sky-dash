import {
  Mesh,
  box,
  loft,
  ring,
  rectRing,
  cyl,
  cone,
  ico,
  M,
  V,
  col,
} from './lib.mjs';
import { newDoc, prim, makeSkeleton, addAnim } from './gltfkit.mjs';
import { P } from './palette.mjs';

// Joint table (WORLD rest positions; Nova faces +Z, her left = +X)
const J = [
  ['root', -1, [0, 0, 0]],
  ['hips', 0, [0, -0.06, 0]],
  ['torso', 1, [0, 0, 0]],
  ['head', 2, [0, 0.46, 0]],
  ['arm_L', 2, [0.27, 0.38, 0]],
  ['forearm_L', 4, [0.27, 0.14, 0]],
  ['arm_R', 2, [-0.27, 0.38, 0]],
  ['forearm_R', 6, [-0.27, 0.14, 0]],
  ['thigh_L', 1, [0.11, -0.09, 0]],
  ['shin_L', 8, [0.11, -0.4, 0]],
  ['thigh_R', 1, [-0.11, -0.09, 0]],
  ['shin_R', 10, [-0.11, -0.4, 0]],
  ['flame_L', 2, [0.15, -0.2, -0.33]],
  ['flame_R', 2, [-0.15, -0.2, -0.33]],
].map(([name, parent, pos]) => ({ name, parent, pos }));
const jid = Object.fromEntries(J.map((j, i) => [j.name, i]));

function limb(x, y0, y1, w0, d0, w1, d1, color, joint, cz = 0) {
  return loft(
    [rectRing(w0, d0, y0, x, cz), rectRing(w1, d1, y1, x, cz)],
    color,
    { capA: true, capB: true, joint },
  );
}

export function buildNovaMeshes() {
  const lit = new Mesh(),
    neon = new Mesh();
  const add = (m, j, target = lit) => target.merge(m.setJoint(j));

  // --- hips / pelvis
  add(box([0, -0.08, 0], [0.4, 0.14, 0.24], P.pants), jid.hips);
  add(box([0, -0.005, 0], [0.43, 0.05, 0.27], P.belt), jid.hips);
  add(box([0.245, -0.05, 0.02], [0.08, 0.1, 0.1], P.copper), jid.hips); // parcel pouch
  add(box([0.245, -0.02, 0.02], [0.085, 0.025, 0.105], P.copperDark), jid.hips);

  // --- torso (hoodie)
  add(
    loft(
      [rectRing(0.43, 0.27, 0.0), rectRing(0.43, 0.27, 0.05)],
      P.hoodieDeep,
      { capA: true },
    ),
    jid.torso,
  );
  add(
    loft([rectRing(0.42, 0.26, 0.05), rectRing(0.46, 0.27, 0.4)], P.hoodie, {
      capA: false,
      capB: true,
    }),
    jid.torso,
  );
  add(box([0, 0.405, -0.1], [0.3, 0.12, 0.12], P.hoodieShade), jid.torso); // bunched hood at back
  add(
    loft([ring(8, 0.13, 0.13, 0.4), ring(8, 0.1, 0.1, 0.48)], P.hoodieShade, {
      capA: false,
      capB: false,
    }),
    jid.torso,
  ); // collar
  add(box([0, 0.12, 0.138], [0.26, 0.1, 0.02], P.hoodieShade), jid.torso); // kangaroo pocket
  add(
    box([0, 0.24, 0.142], [0.055, 0.54, 0.025], P.strap).transform(
      M([0, 0.0, 0], [0, 0, 36]),
    ),
    jid.torso,
  ); // courier strap
  // --- jetpack (what the chase camera sees most)
  add(box([0, 0.2, -0.215], [0.34, 0.46, 0.17], P.packTeal), jid.torso);
  add(box([0, 0.455, -0.215], [0.37, 0.05, 0.2], P.packTealDark), jid.torso);
  add(box([0, 0.2, -0.305], [0.22, 0.3, 0.012], P.packTealDark), jid.torso);
  add(box([0, 0.02, -0.215], [0.36, 0.05, 0.19], P.packTealDark), jid.torso);
  for (const sx of [1, -1]) {
    add(
      cyl(6, 0.062, 0.062, -0.13, 0.43, P.copper, { capB: true }).transform(
        M([sx * 0.15, 0, -0.34]),
      ),
      jid.torso,
    );
    for (const y of [0.0, 0.3])
      add(
        cyl(6, 0.075, 0.075, y, y + 0.05, P.copperDark).transform(
          M([sx * 0.15, 0, -0.34]),
        ),
        jid.torso,
      );
    add(
      cyl(6, 0.06, 0.1, -0.2, -0.13, P.nozzle, { capA: true }).transform(
        M([sx * 0.15, 0, -0.34]),
      ),
      jid.torso,
    );
    add(
      box([sx * 0.19, 0.3, -0.27], [0.03, 0.4, 0.05], P.packTealDark),
      jid.torso,
    ); // side rails
  }
  // neon status lights on pack back
  for (let i = 0; i < 3; i++)
    add(
      box(
        [0, 0.12 + i * 0.1, -0.318],
        [0.14 - i * 0.03, 0.04, 0.012],
        i === 2 ? P.novaFlameCore : P.novaCyan,
      ),
      jid.torso,
      neon,
    );

  // --- head
  const prof = [
    [0.45, 0.085],
    [0.5, 0.15],
    [0.62, 0.175],
    [0.73, 0.16],
    [0.765, 0.085],
  ];
  const headRings = prof.map(([y, r]) =>
    ring(8, r, r, y, { rot: Math.PI / 8 }),
  );
  add(loft(headRings, P.skin, { capA: true, capB: true }), jid.head);
  const rAt = (y) => {
    for (let i = 0; i < prof.length - 1; i++)
      if (y <= prof[i + 1][0]) {
        const t = (y - prof[i][0]) / (prof[i + 1][0] - prof[i][0]);
        return prof[i][1] + t * (prof[i + 1][1] - prof[i][1]);
      }
    return prof.at(-1)[1];
  };
  const face = 0.9239 * rAt(0.62);
  for (const sx of [1, -1]) {
    add(
      box([sx * 0.06, 0.615, face + 0.004], [0.04, 0.055, 0.014], P.hair),
      jid.head,
    ); // eyes
    add(
      box([sx * 0.062, 0.665, face + 0.003], [0.06, 0.012, 0.012], P.hair),
      jid.head,
    ); // brows
    add(box([sx * 0.18, 0.59, 0], [0.03, 0.065, 0.055], P.skinShade), jid.head); // ears
  }
  add(
    box([0, 0.575, face + 0.012], [0.035, 0.045, 0.03], P.skinShade),
    jid.head,
  ); // nose
  add(
    box(
      [0, 0.515, face + 0.002],
      [0.06, 0.012, 0.012],
      P.hoodieDeep.replace('#B89600', '#6E3B2C'),
    ),
    jid.head,
  );
  // hair cap: lower at the back, high fringe at the front
  const hairRing = (y0, k, r) =>
    Array.from({ length: 8 }, (_, i) => {
      const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
      const c = Math.cos(a); // c>0 -> front(+z)
      const y = c > 0.2 ? y0 + 0.02 : c < -0.2 ? y0 - 0.12 : y0 - 0.04;
      return V(Math.sin(a) * r * k, y, Math.cos(a) * r * k);
    });
  const hr = [
    hairRing(0.705, 1, 0.19),
    hairRing(0.75, 1, 0.19),
    ring(8, 0.15, 0.15, 0.785, { rot: Math.PI / 8 }),
    ring(8, 0.07, 0.07, 0.805, { rot: Math.PI / 8 }),
  ];
  hr[0] = hr[0].map((p) => V(p.x, p.y, p.z));
  hr[1] = hr[1].map((p) => V(p.x * 0.99, Math.max(p.y, 0.74), p.z * 0.99));
  add(loft(hr, P.hair, { capB: true }), jid.head);
  const spikes = [
    [0.07, 0.77, -0.03, -50, 15],
    [-0.07, 0.77, -0.03, -50, -15],
    [0, 0.775, -0.1, -70, 0],
    [0.11, 0.75, -0.08, -60, 25],
    [-0.11, 0.75, -0.08, -60, -25],
    [0, 0.785, 0.03, -20, 0],
  ];
  for (const [x, y, z, rx, rz] of spikes)
    add(
      cone(4, 0.05, 0.1, P.hair).transform(M([x, y, z], [rx, 0, rz])),
      jid.head,
    );
  // goggles pushed up on forehead (neon lenses)
  add(
    loft(
      [
        ring(8, rAt(0.65) / 0.9239 + 0.016, rAt(0.65) / 0.9239 + 0.016, 0.645, {
          rot: Math.PI / 8,
        }),
        ring(8, rAt(0.69) / 0.9239 + 0.016, rAt(0.69) / 0.9239 + 0.016, 0.685, {
          rot: Math.PI / 8,
        }),
      ],
      P.goggle,
    ),
    jid.head,
  );
  for (const sx of [1, -1]) {
    add(
      cyl(6, 0.062, 0.062, 0, 0.05, P.goggle, { capB: true }).transform(
        M([sx * 0.075, 0.667, face + 0.005], [90, 0, 0]),
      ),
      jid.head,
    );
    add(
      cyl(6, 0.042, 0.042, 0.05, 0.062, P.novaCyan, { capB: true }).transform(
        M([sx * 0.075, 0.667, face + 0.005], [90, 0, 0]),
      ),
      jid.head,
      neon,
    );
  }

  // --- arms / legs (L = +X, R = -X)
  for (const [s, side] of [
    [1, 'L'],
    [-1, 'R'],
  ]) {
    const x = s * 0.285;
    add(
      limb(x, 0.4, 0.14, 0.11, 0.11, 0.09, 0.09, P.hoodie, jid[`arm_${side}`]),
      jid[`arm_${side}`],
    );
    add(
      limb(
        x,
        0.14,
        -0.02,
        0.09,
        0.09,
        0.08,
        0.08,
        P.hoodie,
        jid[`forearm_${side}`],
      ),
      jid[`forearm_${side}`],
    );
    add(
      limb(
        x,
        -0.02,
        -0.07,
        0.095,
        0.095,
        0.095,
        0.095,
        P.pantsDark,
        jid[`forearm_${side}`],
      ),
      jid[`forearm_${side}`],
    );
    add(
      ico(0.06, 0, P.skin, [1, 1.1, 1]).transform(M([x, -0.12, 0])),
      jid[`forearm_${side}`],
    );
    const lx = s * 0.11;
    add(
      limb(
        lx,
        -0.09,
        -0.4,
        0.15,
        0.16,
        0.13,
        0.14,
        P.pants,
        jid[`thigh_${side}`],
      ),
      jid[`thigh_${side}`],
    );
    add(
      limb(
        lx,
        -0.4,
        -0.62,
        0.13,
        0.14,
        0.115,
        0.125,
        P.pants,
        jid[`shin_${side}`],
      ),
      jid[`shin_${side}`],
    );
    add(
      limb(
        lx,
        -0.62,
        -0.68,
        0.125,
        0.135,
        0.125,
        0.135,
        P.pantsDark,
        jid[`shin_${side}`],
      ),
      jid[`shin_${side}`],
    );
    add(
      box([lx, -0.78, 0.08], [0.125, 0.04, 0.36], P.sole),
      jid[`shin_${side}`],
    );
    add(
      loft(
        [
          rectRing(0.125, 0.36, -0.76, lx, 0.08),
          rectRing(0.11, 0.2, -0.66, lx, -0.02),
        ],
        P.sneaker,
        { capB: true },
      ),
      jid[`shin_${side}`],
    );
    add(
      box([lx, -0.735, 0.2], [0.13, 0.04, 0.1], P.goggle),
      jid[`shin_${side}`],
    ); // orange toe cap accent
  }
  // --- flames (neon)
  for (const [s, side] of [
    [1, 'L'],
    [-1, 'R'],
  ]) {
    const j = jid[`flame_${side}`];
    add(
      cone(6, 0.1, 0.55, P.novaFlame).transform(
        M([s * 0.15, -0.2, -0.34], [180, 0, 0]),
      ),
      j,
      neon,
    );
    add(
      cone(6, 0.055, 0.36, P.novaFlameCore).transform(
        M([s * 0.15, -0.2, -0.34], [180, 0, 0]),
      ),
      j,
      neon,
    );
  }
  lit.jitter(0.035, 7);
  return { lit, neon };
}

const d2 = (x) => x;
const sin = Math.sin,
  cos = Math.cos,
  PI = Math.PI;
const ease = (t) => 1 - Math.pow(1 - t, 3);
const FLAME_OFF = [0.001, 0.001, 0.001];

function animTracks() {
  const A = {};
  // ---------- RUN (0.6 s loop)
  const run = (u) => {
    const p = u * 2 * PI,
      s = sin(p);
    const leg = (ph) => ({
      th: -38 * sin(p + ph),
      sh: 12 + 52 * Math.max(0, cos(p + ph + 0.4)),
    });
    const L = leg(0),
      R = leg(PI);
    return {
      hips: { r: [8, 0, 3 * s], t: [0, -0.06 - 0.03 * Math.abs(cos(p)), 0] },
      torso: { r: [4, 7 * s, -2 * s] },
      head: { r: [-8, -5 * s, 0] },
      arm_L: { r: [40 * s, 0, 8] },
      forearm_L: { r: [-70 + 12 * s, 0, 0] },
      arm_R: { r: [-40 * s, 0, -8] },
      forearm_R: { r: [-70 - 12 * s, 0, 0] },
      thigh_L: { r: [L.th, 0, 0] },
      shin_L: { r: [L.sh, 0, 0] },
      thigh_R: { r: [R.th, 0, 0] },
      shin_R: { r: [R.sh, 0, 0] },
      flame_L: { s: FLAME_OFF },
      flame_R: { s: FLAME_OFF },
    };
  };
  // ---------- FLY (0.8 s loop) leaning into the dash
  const fly = (u) => {
    const p = u * 2 * PI,
      s = sin(p),
      f = 1 + 0.28 * sin(p * 4) + 0.08 * sin(p * 7);
    return {
      hips: { r: [26 + 2 * s, 0, 2 * s], t: [0, -0.06 + 0.02 * s, 0] },
      torso: { r: [5, 3 * s, 0] },
      head: { r: [-22, 0, 0] },
      arm_L: { r: [-140 + 4 * s, 0, 4] },
      forearm_L: { r: [-12, 0, 0] },
      arm_R: { r: [22 + 6 * s, 0, -10] },
      forearm_R: { r: [-30 - 8 * s, 0, 0] },
      thigh_L: { r: [22 + 5 * s, 0, 2] },
      shin_L: { r: [38 + 8 * s, 0, 0] },
      thigh_R: { r: [10 - 5 * s, 0, -2] },
      shin_R: { r: [24 - 6 * s, 0, 0] },
      flame_L: { s: [1 + 0.08 * s, f, 1 + 0.08 * s] },
      flame_R: { s: [1 - 0.08 * s, 1 + 0.28 * sin(p * 4 + 1.7), 1 - 0.08 * s] },
    };
  };
  // ---------- FALL (1.0 s loop) flailing, no thrust
  const fall = (u) => {
    const p = u * 2 * PI,
      s = sin(p),
      c = cos(p);
    return {
      hips: { r: [-6 + 3 * s, 0, 3 * c], t: [0, -0.06, 0] },
      torso: { r: [-4, 0, 0] },
      head: { r: [8, 0, 0] },
      arm_L: { r: [-10, 0, 145 + 10 * s] },
      forearm_L: { r: [-20, 0, 0] },
      arm_R: { r: [-10, 0, -145 - 10 * c] },
      forearm_R: { r: [-20, 0, 0] },
      thigh_L: { r: [10 + 6 * s, 0, 4] },
      shin_L: { r: [24 + 8 * c, 0, 0] },
      thigh_R: { r: [6 - 6 * s, 0, -4] },
      shin_R: { r: [18 - 8 * c, 0, 0] },
      flame_L: { s: [0.001, 0.001, 0.001] },
      flame_R: { s: FLAME_OFF },
    };
  };
  // ---------- IDLE / hover (1.6 s loop) title screen
  const idle = (u) => {
    const p = u * 2 * PI,
      s = sin(p);
    return {
      hips: { r: [10, 0, 0], t: [0, -0.06 + 0.025 * s, 0] },
      torso: { r: [2, 0, 0] },
      head: { r: [-6 + 2 * s, 0, 0] },
      arm_L: { r: [-10 + 4 * s, 0, 14] },
      forearm_L: { r: [-30, 0, 0] },
      arm_R: { r: [-10 - 4 * s, 0, -14] },
      forearm_R: { r: [-30, 0, 0] },
      thigh_L: { r: [8, 0, 2] },
      shin_L: { r: [12 + 4 * s, 0, 0] },
      thigh_R: { r: [4, 0, -2] },
      shin_R: { r: [10 - 4 * s, 0, 0] },
      flame_L: { s: [0.6, 0.45 + 0.1 * sin(p * 5), 0.6] },
      flame_R: { s: [0.6, 0.45 + 0.1 * sin(p * 5 + 1), 0.6] },
    };
  };
  // ---------- TUMBLE (1.0 s one-shot) death: flips forward then lies flat, limbs go limp
  const tumble = (u) => {
    const e = ease(u),
      decay = 1 - u,
      w = sin(u * 2 * PI * 3) * decay;
    return {
      root: { r: [450 * e, 0, 0] },
      hips: { r: [10, 0, 0], t: [0, -0.06, 0] },
      torso: { r: [8, 0, 0] },
      head: { r: [20 * w, 0, 0] },
      arm_L: { r: [-60 + 50 * w, 0, 40 + 20 * w] },
      forearm_L: { r: [-30, 0, 0] },
      arm_R: { r: [-40 - 50 * w, 0, -40 - 20 * w] },
      forearm_R: { r: [-20, 0, 0] },
      thigh_L: { r: [20 + 30 * w, 0, 8] },
      shin_L: { r: [40, 0, 0] },
      thigh_R: { r: [10 - 30 * w, 0, -8] },
      shin_R: { r: [30, 0, 0] },
      flame_L: { s: FLAME_OFF },
      flame_R: { s: FLAME_OFF },
    };
  };
  return {
    run: [0.6, 30, true, run],
    fly: [0.8, 30, true, fly],
    fall: [1.0, 30, true, fall],
    idle: [1.6, 30, true, idle],
    tumble: [1.0, 30, false, tumble],
  };
}

export function buildNova() {
  const ctx = newDoc('nova');
  const { doc, scene, lit, neon } = ctx;
  // One identity root for the whole asset. Skeleton joint "root" stays a child.
  const holder = doc.createNode('nova');
  scene.addChild(holder);
  const { nodes, skin } = makeSkeleton(ctx, J, holder);
  const { lit: mLit, neon: mNeon } = buildNovaMeshes();
  const mesh = doc
    .createMesh('nova_mesh')
    .addPrimitive(prim(ctx, mLit, lit, { skinned: true }))
    .addPrimitive(prim(ctx, mNeon, neon, { skinned: true }));
  // Skinned mesh stays a scene root (validator NODE_SKINNED_MESH_NON_ROOT).
  // No quantize transform is baked onto Nova, so this node is the identity root.
  holder.setMesh(mesh).setSkin(skin);
  const anims = animTracks();
  const names = J.map((j) => j.name);
  for (const [name, [dur, fps, loop, fn]] of Object.entries(anims)) {
    const probe = fn(0);
    const tracks = {};
    for (const jn of Object.keys(probe)) {
      const ji = names.indexOf(jn);
      tracks[ji] = {};
      if (probe[jn].r) tracks[ji].rotation = (u) => fn(Math.min(u, 1))[jn].r;
      if (probe[jn].t) {
        const rest =
          J[ji].parent >= 0
            ? J[ji].pos.map((v, k) => v - J[J[ji].parent].pos[k])
            : J[ji].pos;
        tracks[ji].translation = (u) => {
          const t = fn(Math.min(u, 1))[jn].t;
          return [
            t[0] - (J[J[ji].parent]?.pos[0] ?? 0),
            t[1] - (J[J[ji].parent]?.pos[1] ?? 0),
            t[2] - (J[J[ji].parent]?.pos[2] ?? 0),
          ];
        };
      }
      if (probe[jn].s) tracks[ji].scale = (u) => fn(Math.min(u, 1))[jn].s;
    }
    addAnim(ctx, name, nodes, dur, fps, tracks, { loop });
  }
  holder.setExtras({
    skydash: {
      asset: 'nova',
      root: 'identity',
      move: 'gltf.scene or this identity root; never a scaled mesh child',
      pivot: 'capsule centre (soles y=-0.8, head top ~+0.77, hair tips ~+0.88)',
      facing: '+Z',
      animations: Object.keys(anims),
      loop: { run: true, fly: true, fall: true, idle: true, tumble: false },
      joints: names,
    },
  });
  return ctx.doc;
}
