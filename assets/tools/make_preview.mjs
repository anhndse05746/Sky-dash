import { render } from './render.mjs';
import fs from 'node:fs';
import path from 'node:path';
const models = path.resolve('../models');
const st = Object.fromEntries(
  JSON.parse(fs.readFileSync('stats.json')).map((r) => [r.asset, r]),
);
const lab = (n, extra = '') =>
  `<b>${n}</b>\n${st[n].tris} tris · ${st[n].drawCalls} draw call${st[n].drawCalls > 1 ? 's' : ''} · ${st[n].kbShip} KB${extra}`;
const W = 480,
  H = 400;
const T = (i, o) => ({
  x: (i % 4) * W,
  y: Math.floor(i / 4) * H,
  w: W,
  h: H,
  look: [0, 0, 0],
  fov: 34,
  ...o,
});
const tiles = [
  T(0, {
    label: lab('nova', '\nanim: fly (rear 3/4)'),
    cam: [1.4, 0.9, -4.0],
    objs: [{ file: 'nova.glb', anim: 'fly', time: 0.2 }],
  }),
  T(1, {
    label: lab('nova', '\nanim: run (front 3/4)'),
    cam: [-2.2, 0.7, 3.8],
    objs: [{ file: 'nova.glb', anim: 'run', time: 0.1 }],
  }),
  T(2, {
    label: lab('conduit_chunk', '\n30 m, chase-cam view from inside'),
    cam: [0, 3.3, -0.5],
    look: [0, 3.2, 30],
    fov: 60,
    fog: [40, 110],
    objs: [
      { file: 'conduit_chunk.glb', pos: [0, 0, 0], rep: { n: 3, dz: 30 } },
    ],
  }),
  T(3, {
    label: lab('beam_gate', '\nmorph target length: 3 · 4 · 6 m shown'),
    cam: [5.4, 2.4, -11.5],
    look: [0, 0, 0],
    objs: [
      { file: 'beam_gate.glb', pos: [0, 1.0, 0], morph: -0.5 },
      { file: 'beam_gate.glb', pos: [0, 0, 0], morph: 0 },
      { file: 'beam_gate.glb', pos: [0, -1.1, 0], morph: 1 },
    ],
  }),
  T(4, {
    label: lab('spinner_rod', '\n4 m tip to tip, spins about Z'),
    cam: [1.8, 1.0, -7.6],
    look: [0, 0, 0],
    objs: [{ file: 'spinner_rod.glb', spin: { name: 'spinner', deg: 28 } }],
  }),
  T(5, {
    label: lab('seeker_drone', '\nfaces -Z (eye toward camera)'),
    cam: [1.3, 0.9, -2.5],
    objs: [{ file: 'seeker_drone.glb' }],
  }),
  T(6, {
    label: lab('coin', '\nr 0.35 m, instanced (x3 shown)'),
    cam: [0.3, 0.5, -4.6],
    objs: [
      { file: 'coin.glb', pos: [-0.9, 0, 0], rot: [0, 25, 0] },
      { file: 'coin.glb', pos: [0, 0, 0], rot: [0, 60, 0] },
      { file: 'coin.glb', pos: [0.9, 0, 0], rot: [0, 0, 0] },
    ],
  }),
  T(7, {
    label: lab('pull_field_pickup', '\nmagnet + halo, anim: spin'),
    cam: [0.7, 0.35, -3.2],
    look: [0, -0.1, 0],
    objs: [{ file: 'pull_field_pickup.glb', anim: 'spin', time: 0.3 }],
  }),
];
await render(
  { width: W * 4, height: H * 2, tiles },
  path.resolve('../previews/p0-sheet.png'),
  models,
);

// In-game composite: chase camera (GDD: 10 m back, +2.5 m up) + a 3/4 hero shot
const coins = Array.from({ length: 9 }, (_, k) => [
  0,
  3.6 + 0.9 * Math.sin(k * 0.7),
  20 + k * 1.5,
]);
const world = () => ({
  file: 'conduit_chunk.glb',
  pos: [0, 0, -2],
  rep: { n: 4, dz: 30 },
  extra: [
    { file: 'nova.glb', pos: [[0, 3.2, 8]], anim: 'fly', time: 0.2 },
    { file: 'beam_gate.glb', pos: [[0, 1.4, 44]], morph: 0.5 },
    { file: 'beam_gate.glb', pos: [[0, 5.6, 78]], rot: [0, 0, 90], morph: 0 },
    { file: 'spinner_rod.glb', pos: [[0, 4, 60]], rot: [0, 0, 28] },
    { file: 'seeker_drone.glb', pos: [[0.0, 5.8, 38]] },
    {
      file: 'pull_field_pickup.glb',
      pos: [[0, 5.4, 22]],
      anim: 'spin',
      time: 0.9,
    },
    { file: 'coin.glb', pos: coins, rot: [0, 30, 0] },
  ],
});
await render(
  {
    width: 1600,
    height: 760,
    tiles: [
      {
        x: 0,
        y: 0,
        w: 1100,
        h: 760,
        label:
          '<b>Chase-cam mock (10 m back, +2.5 m up, FOV 60) — static composite, no gameplay code</b>',
        cam: [0, 5.7, -2],
        look: [0, 3.2, 24],
        fov: 60,
        fog: [50, 130],
        objs: [world()],
      },
      {
        x: 1100,
        y: 0,
        w: 500,
        h: 760,
        label: '<b>Hero shot</b>',
        cam: [3.2, 3.6, -3.5],
        look: [0, 3.2, 14],
        fov: 50,
        fog: [50, 130],
        objs: [world()],
      },
    ],
  },
  path.resolve('../previews/p0-scene.png'),
  models,
);
