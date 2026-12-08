/**
 * Beam Gate pose math and the per-gate record.
 *
 * #10 spawns static tutorial gates. #14 places later gates at scheduler
 * distances via `planBeamAt` and still calls `applyBeamVariant`. #19 replaces
 * `pickBeamVariant` to drive slide/swing through the same pool.
 */

export const BEAM_HORIZONTAL = 0;
export const BEAM_VERTICAL = Math.PI / 2;
export const BEAM_DIAGONAL = Math.PI / 4;

export type BeamMotion = 'static' | 'slide' | 'swing';

export type BeamVariant = {
  motion: BeamMotion;
  phase: number;
};

/** Rest pose plus the pose the fixed step drives. Meshes and hit tests read `x/y/z/angle`. */
export type BeamGate = {
  active: boolean;
  chunkIndex: number;
  length: number;
  motion: BeamMotion;
  x0: number;
  y0: number;
  z0: number;
  angle0: number;
  x: number;
  y: number;
  z: number;
  angle: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  prevAngle: number;
  /** Seeded radians. Neighbouring gates do not share a phase. */
  phase: number;
  /** Seconds since spawn. The fixed step adds `dt` before `driveBeamGate`. */
  time: number;
};

export type RngState = { s: number };

export type BeamRoll = {
  x: number;
  y: number;
  angle: number;
  length: number;
};

export type PlannedBeam = {
  x: number;
  y: number;
  z: number;
  angle: number;
  length: number;
};

export type BeamPlanConfig = {
  chunkLength: number;
  floorY: number;
  ceilingY: number;
  lengthMin: number;
  lengthMax: number;
  hitboxScale: number;
  crossSection: number;
  fairGap: number;
  rollAttempts: number;
  tutorialA: { z: number; y: number; angle: number; length: number };
  tutorialB: { z: number; y: number; angle: number; length: number };
};

const AXIS_EPS = 1e-8;

export function createBeamGate(): BeamGate {
  return {
    active: false,
    chunkIndex: -1,
    length: 0,
    motion: 'static',
    x0: 0,
    y0: 0,
    z0: 0,
    angle0: 0,
    x: 0,
    y: 0,
    z: 0,
    angle: 0,
    prevX: 0,
    prevY: 0,
    prevZ: 0,
    prevAngle: 0,
    phase: 0,
    time: 0,
  };
}

export function rngNext(state: RngState): number {
  state.s = (state.s + 0x6d2b79f5) | 0;
  let t = Math.imul(state.s ^ (state.s >>> 15), 1 | state.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function chunkSeed(runSeed: number, chunkIndex: number): number {
  let h = Math.imul((runSeed | 0) ^ chunkIndex, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return h ^ (h >>> 16) || 1;
}

/** dy * coeff stays inside [min, max]. A zero coeff is either all dy or none. */
function coeffRange(
  coeff: number,
  min: number,
  max: number,
): [number, number] | null {
  if (coeff < AXIS_EPS && coeff > -AXIS_EPS) {
    return min <= 0 && max >= 0 ? [-Infinity, Infinity] : null;
  }
  const a = min / coeff;
  const b = max / coeff;
  return a <= b ? [a, b] : [b, a];
}

/**
 * Y span the hitbox covers at x = 0. Null when the bar misses the centerline.
 * Length and thickness are the hitbox, not the mesh.
 */
export function blockedYAtCenterline(
  centerX: number,
  centerY: number,
  hitLength: number,
  hitThickness: number,
  angle: number,
): { y0: number; y1: number } | null {
  const halfL = hitLength * 0.5;
  const halfT = hitThickness * 0.5;
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const along = coeffRange(s, -halfL + centerX * c, halfL + centerX * c);
  const across = coeffRange(c, -halfT - centerX * s, halfT - centerX * s);
  if (!along || !across) {
    return null;
  }
  const dy0 = along[0] > across[0] ? along[0] : across[0];
  const dy1 = along[1] < across[1] ? along[1] : across[1];
  if (dy0 > dy1) {
    return null;
  }
  return { y0: centerY + dy0, y1: centerY + dy1 };
}

const openScratch = { y0: 0, y1: 0 };

/** Largest open Y interval inside [floorY, ceilingY] at x = 0. A miss is the full corridor. */
export function writeLargestOpenInterval(
  centerX: number,
  centerY: number,
  hitLength: number,
  hitThickness: number,
  angle: number,
  floorY: number,
  ceilingY: number,
  out: { y0: number; y1: number },
): void {
  const blocked = blockedYAtCenterline(
    centerX,
    centerY,
    hitLength,
    hitThickness,
    angle,
  );
  if (!blocked) {
    out.y0 = floorY;
    out.y1 = ceilingY;
    return;
  }
  const lo = blocked.y0 > floorY ? blocked.y0 : floorY;
  const hi = blocked.y1 < ceilingY ? blocked.y1 : ceilingY;
  if (lo >= hi) {
    out.y0 = floorY;
    out.y1 = ceilingY;
    return;
  }
  const below = lo - floorY;
  const above = ceilingY - hi;
  if (below > above) {
    out.y0 = floorY;
    out.y1 = lo;
    return;
  }
  out.y0 = hi;
  out.y1 = ceilingY;
}

/** Largest open Y interval inside [floorY, ceilingY] at x = 0. A miss is the full corridor. */
export function largestOpenGap(
  centerX: number,
  centerY: number,
  hitLength: number,
  hitThickness: number,
  angle: number,
  floorY: number,
  ceilingY: number,
): number {
  writeLargestOpenInterval(
    centerX,
    centerY,
    hitLength,
    hitThickness,
    angle,
    floorY,
    ceilingY,
    openScratch,
  );
  return openScratch.y1 - openScratch.y0;
}

/** Crosses x = 0 inside the corridor and leaves a gap of at least `fairGap`. */
export function acceptBeamPose(
  centerX: number,
  centerY: number,
  hitLength: number,
  hitThickness: number,
  angle: number,
  floorY: number,
  ceilingY: number,
  fairGap: number,
): boolean {
  const blocked = blockedYAtCenterline(
    centerX,
    centerY,
    hitLength,
    hitThickness,
    angle,
  );
  if (!blocked) {
    return false;
  }
  const lo = blocked.y0 > floorY ? blocked.y0 : floorY;
  const hi = blocked.y1 < ceilingY ? blocked.y1 : ceilingY;
  if (lo >= hi) {
    return false;
  }
  const below = lo - floorY;
  const above = ceilingY - hi;
  const gap = below > above ? below : above;
  return gap >= fairGap;
}

/**
 * Writes a legal pose into `out`, or returns false if every attempt fails.
 * `forced`: 0 horizontal, 1 vertical, 2 diagonal, null to roll.
 * Illegal poses are discarded here and never returned.
 */
export function rollBeamPose(
  next: () => number,
  forced: 0 | 1 | 2 | null,
  floorY: number,
  ceilingY: number,
  lengthMin: number,
  lengthMax: number,
  hitboxScale: number,
  crossSection: number,
  fairGap: number,
  attempts: number,
  out: BeamRoll,
): boolean {
  const span = ceilingY - floorY;
  const lengthSpan = lengthMax - lengthMin;
  const hitThickness = crossSection * hitboxScale;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const length = lengthMin + next() * lengthSpan;
    const y = floorY + next() * span;
    let angle: number;
    if (forced === 0) {
      angle = BEAM_HORIZONTAL;
    } else if (forced === 1) {
      angle = BEAM_VERTICAL;
    } else if (forced === 2) {
      angle = next() < 0.5 ? BEAM_DIAGONAL : -BEAM_DIAGONAL;
    } else {
      const which = next();
      if (which < 1 / 3) {
        angle = BEAM_HORIZONTAL;
      } else if (which < 2 / 3) {
        angle = BEAM_VERTICAL;
      } else {
        angle = next() < 0.5 ? BEAM_DIAGONAL : -BEAM_DIAGONAL;
      }
    }
    if (
      acceptBeamPose(
        0,
        y,
        length * hitboxScale,
        hitThickness,
        angle,
        floorY,
        ceilingY,
        fairGap,
      )
    ) {
      out.x = 0;
      out.y = y;
      out.angle = angle;
      out.length = length;
      return true;
    }
  }
  return false;
}

/**
 * Hand-placed tutorial gates whose centers lie in this chunk. Absolute Z.
 * The scheduler owns every group from `spinnerUnlock` upward.
 */
export function planChunkBeams(
  chunkIndex: number,
  config: BeamPlanConfig,
  out: PlannedBeam[],
): number {
  if (chunkIndex < 0 || out.length === 0) {
    return 0;
  }
  const start = chunkIndex * config.chunkLength;
  const end = start + config.chunkLength;
  let count = 0;
  count = writeHandPlaced(config.tutorialA, start, end, out, count);
  count = writeHandPlaced(config.tutorialB, start, end, out, count);
  return count;
}

/**
 * One rolled gate centered at absolute `z`. Illegal poses are discarded.
 * `rng` is the pose stream for that group, not the kind roll.
 */
export function planBeamAt(
  z: number,
  rng: RngState,
  config: BeamPlanConfig,
  out: PlannedBeam,
): boolean {
  boundRng = rng;
  if (
    !rollBeamPose(
      boundNext,
      null,
      config.floorY,
      config.ceilingY,
      config.lengthMin,
      config.lengthMax,
      config.hitboxScale,
      config.crossSection,
      config.fairGap,
      config.rollAttempts,
      rolledScratch,
    )
  ) {
    return false;
  }
  out.x = rolledScratch.x;
  out.y = rolledScratch.y;
  out.z = z;
  out.angle = rolledScratch.angle;
  out.length = rolledScratch.length;
  return true;
}

const rolledScratch: BeamRoll = { x: 0, y: 0, angle: 0, length: 0 };
let boundRng: RngState = { s: 1 };

function boundNext(): number {
  return rngNext(boundRng);
}

function writeHandPlaced(
  gate: { z: number; y: number; angle: number; length: number },
  start: number,
  end: number,
  out: PlannedBeam[],
  count: number,
): number {
  if (gate.z < start || gate.z >= end || count >= out.length) {
    return count;
  }
  const slot = out[count];
  slot.x = 0;
  slot.y = gate.y;
  slot.z = gate.z;
  slot.angle = gate.angle;
  slot.length = gate.length;
  return count + 1;
}

const variantScratch: BeamVariant = { motion: 'static', phase: 0 };

/**
 * Variant hook. Default is static. #19 adds `distance` here when slide and
 * swing scale with it. Phase comes from `rng`.
 */
export function pickBeamVariant(rng: RngState, out: BeamVariant): void {
  out.motion = 'static';
  out.phase = rngNext(rng) * Math.PI * 2;
}

/**
 * Spawn hook. A scheduled group passes the motion and phase it already picked.
 * Tutorial gates omit both and roll a static phase here.
 */
export function applyBeamVariant(
  gate: BeamGate,
  rng: RngState,
  motion?: BeamMotion,
  phase?: number,
): void {
  if (motion !== undefined && phase !== undefined) {
    gate.motion = motion;
    gate.phase = phase;
    gate.time = 0;
    return;
  }
  pickBeamVariant(rng, variantScratch);
  gate.motion = variantScratch.motion;
  gate.phase = variantScratch.phase;
  gate.time = 0;
}

export function placeBeamGate(
  gate: BeamGate,
  chunkIndex: number,
  x: number,
  y: number,
  z: number,
  angle: number,
  length: number,
): void {
  gate.active = true;
  gate.chunkIndex = chunkIndex;
  gate.length = length;
  gate.motion = 'static';
  gate.x0 = x;
  gate.y0 = y;
  gate.z0 = z;
  gate.angle0 = angle;
  gate.x = x;
  gate.y = y;
  gate.z = z;
  gate.angle = angle;
  gate.prevX = x;
  gate.prevY = y;
  gate.prevZ = z;
  gate.prevAngle = angle;
  gate.phase = 0;
  gate.time = 0;
}

/**
 * Fixed-step motion. Copies the rest pose and reports no movement.
 * #19 replaces this body and returns true when the driven pose changes.
 */
export function driveBeamGate(gate: BeamGate): boolean {
  gate.x = gate.x0;
  gate.y = gate.y0;
  gate.z = gate.z0;
  gate.angle = gate.angle0;
  return false;
}

/** Boot check: the spec's centered 6 m vertical bar fails, a horizontal bar passes. */
export function assertBeamFairGapSpec(
  hitThickness: number,
  fairGap: number,
  floorY: number,
  ceilingY: number,
): void {
  const centerY = (floorY + ceilingY) * 0.5;
  const hitLength = 6 * 0.8;
  const vertical = largestOpenGap(
    0,
    centerY,
    hitLength,
    hitThickness,
    BEAM_VERTICAL,
    floorY,
    ceilingY,
  );
  if (vertical >= fairGap) {
    throw new Error('centered 6 m vertical gate must fail the fair-gap rule');
  }
  const horizontal = largestOpenGap(
    0,
    centerY,
    hitLength,
    hitThickness,
    BEAM_HORIZONTAL,
    floorY,
    ceilingY,
  );
  if (horizontal < fairGap) {
    throw new Error('horizontal gate must pass the fair-gap rule');
  }
}
