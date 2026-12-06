import { tuning } from './tuning';

/**
 * Visual placement for the P0 GLBs. Colliders, speeds and spawns stay in
 * `tuning`. These numbers only scale and offset meshes.
 *
 * The beam is authored at 4 m plus 2 m per morph weight, with a 0.5 m
 * cross-section (see assets/STYLE.md). The greybox bar is wider and thicker,
 * so the morph and the Y/Z scale stretch that bar onto `tuning.bar*`.
 */
const BEAM_REST_LENGTH = 4;
const BEAM_LENGTH_PER_WEIGHT = 2;
const BEAM_SECTION = 0.5;

export const assets = {
  nova: {
    file: 'models/nova.glb',
    scale: 1,
    offsetY: 0,
    offsetZ: 0,
  },
  chunk: {
    file: 'models/conduit_chunk.glb',
    // Identity root: floor centre at the near end. The mesh is already 30 m.
    scale: 1,
    offsetY: 0,
  },
  gate: {
    file: 'models/beam_gate.glb',
    morph: (tuning.barWidth - BEAM_REST_LENGTH) / BEAM_LENGTH_PER_WEIGHT,
    scaleX: 1,
    scaleY: tuning.barHeight / BEAM_SECTION,
    scaleZ: tuning.barDepth / BEAM_SECTION,
  },
} as const;
