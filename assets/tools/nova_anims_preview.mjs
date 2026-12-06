import { render } from './render.mjs';
import path from 'node:path';
const T = (i, label, anim, time, cam, rot = [0, 0, 0]) => ({
  x: (i % 4) * 400,
  y: Math.floor(i / 4) * 460,
  w: 400,
  h: 460,
  label,
  cam,
  look: [0, 0, 0],
  fov: 32,
  objs: [{ file: 'nova.glb', anim, time, rot }],
});
const rear = [1.2, 1.0, -4.2],
  side = [4.2, 0.8, 1.2],
  front = [-2.0, 0.8, 4.0];
await render(
  {
    width: 1600,
    height: 920,
    tiles: [
      T(0, '<b>nova.glb</b> fly (rear)', 'fly', 0.2, rear),
      T(1, 'fly (side)', 'fly', 0.2, side),
      T(2, 'run (side)', 'run', 0.1, side),
      T(3, 'run (rear)', 'run', 0.1, rear),
      T(4, 'fall (rear)', 'fall', 0.3, rear),
      T(5, 'idle (front, title)', 'idle', 0.4, front),
      T(6, 'tumble t=0.3', 'tumble', 0.3, side),
      T(7, 'tumble t=0.9', 'tumble', 0.9, side),
    ],
  },
  path.resolve('../previews/p0-nova-anims.png'),
  path.resolve('../models'),
);
