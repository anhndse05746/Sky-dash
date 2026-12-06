/**
 * Beam Gate pose math and the per-gate record.
 *
 * #10 spawns static gates. The fixed step still calls `driveBeamGate` so #19
 * can swap in slide/swing without a new pool, and #14 can keep calling
 * `planChunkBeams` + `applyBeamVariant` when it owns the schedule.
 */

export const BEAM_HORIZONTAL = 0;
export const BEAM_VERTICAL = Math.PI / 2;
export const BEAM_DIAGONAL = Math.PI / 4;

export type BeamMotion = 'static' | 'slide' | 'swing';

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
  tutorialEnd: number;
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
  const span = ceilingY - floorY;
  const blocked = blockedYAtCenterline(
    centerX,
    centerY,
    hitLength,
    hitThickness,
    angle,
  );
  if (!blocked) {
    return span;
  }
  const lo = blocked.y0 > floorY ? blocked.y0 : floorY;
  const hi = blocked.y1 < ceilingY ? blocked.y1 : ceilingY;
  if (lo >= hi) {
    return span;
  }
  const below = lo - floorY;
  const above = ceilingY - hi;
  return below > above ? below : above;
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
 * Gates whose centers lie in this chunk. Absolute Z. Caller reseeds `rng`.
 * Tutorial chunks get only the hand-placed gate. Later chunks get one rolled gate.
 */
export function planChunkBeams(
  chunkIndex: number,
  rng: RngState,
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
  if (count > 0 || start < config.tutorialEnd) {
    return count;
  }

  const first = Math.ceil(config.tutorialEnd / config.chunkLength);
  const proc = chunkIndex - first;
  let forced: 0 | 1 | 2 | null = null;
  if (proc === 0) {
    forced = 0;
  } else if (proc === 1) {
    forced = 1;
  } else if (proc === 2) {
    forced = 2;
  }
  // One shared sampler so a chunk fill does not allocate inside the fixed step.
  boundRng = rng;
  if (
    !rollBeamPose(
      boundNext,
      forced,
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
    return 0;
  }
  const margin = 1;
  const room = config.chunkLength - margin * 2;
  const slot = out[0];
  slot.x = rolledScratch.x;
  slot.y = rolledScratch.y;
  slot.z = start + margin + rngNext(rng) * room;
  slot.angle = rolledScratch.angle;
  slot.length = rolledScratch.length;
  return 1;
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

/** Spawn hook. #19 picks slide or swing here; #10 stays static and stores a phase. */
export function applyBeamVariant(gate: BeamGate, rng: RngState): void {
  gate.motion = 'static';
  gate.phase = rngNext(rng) * Math.PI * 2;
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
