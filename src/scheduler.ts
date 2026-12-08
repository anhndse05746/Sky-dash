/**
 * Difficulty curve (#14).
 *
 * Groups start at `spinnerUnlock` and then step by `spacing` at that group's
 * own distance. One hazard per group. The tutorial stretch is not scheduled.
 *
 * Spinner and Seeker are registry kinds, but nothing registers them yet. An
 * unregistered kind drops out of the weighted roll (the rest are renormalized)
 * and its lone first spawn is skipped. Registering an implementation later
 * does not change this walk.
 *
 * #19 picks slide or swing in `pickHazardVariant` and checks the moving gap
 * in `validateScheduledGroup`.
 */

import {
  chunkSeed,
  pickBeamVariant,
  rngNext,
  type BeamMotion,
  type BeamVariant,
  type RngState,
} from './beam.ts';
import { tuning } from './config/tuning.ts';

export type HazardKind = 'beam' | 'spinner' | 'seeker';

export type HazardRegistry = Record<HazardKind, boolean>;

export type ScheduledGroup = {
  index: number;
  distance: number;
  kind: HazardKind;
  /** Beam motion. #19 writes `slide` or `swing`. */
  variant: BeamMotion;
  /** Seeded radians. Neighbouring groups do not share a phase. */
  phase: number;
};

export type ScheduleCursor = {
  index: number;
  distance: number;
  seekerDone: boolean;
  rng: RngState;
};

/** Kind roll. Does not move the variant or pose streams. */
export const STREAM_KIND = 0;
/** Variant and phase. #19 may draw extra values from this stream. */
export const STREAM_VARIANT = 1;
/** Beam length, height, and angle. */
export const STREAM_POSE = 2;

const KINDS: readonly HazardKind[] = ['beam', 'spinner', 'seeker'];

const registryState: HazardRegistry = {
  beam: false,
  spinner: false,
  seeker: false,
};

const variantScratch: BeamVariant = { motion: 'static', phase: 0 };

export function registerHazard(kind: HazardKind): void {
  registryState[kind] = true;
}

export function readRegistry(): HazardRegistry {
  return registryState;
}

export function createScheduledGroup(): ScheduledGroup {
  return {
    index: 0,
    distance: 0,
    kind: 'beam',
    variant: 'static',
    phase: 0,
  };
}

export function createScheduleCursor(): ScheduleCursor {
  return {
    index: 0,
    distance: tuning.spinnerUnlock,
    seekerDone: false,
    rng: { s: 1 },
  };
}

export function resetScheduleCursor(cursor: ScheduleCursor): void {
  cursor.index = 0;
  cursor.distance = tuning.spinnerUnlock;
  cursor.seekerDone = false;
}

/** spacing(d) = 25 - 13 * min(d, 2000) / 2000, from the tuning constants. */
export function spacing(distance: number): number {
  const end = tuning.spacingEndDistance;
  let d = distance;
  if (d < 0) {
    d = 0;
  }
  if (d > end) {
    d = end;
  }
  const t = d / end;
  return tuning.spacingStart + (tuning.spacingEnd - tuning.spacingStart) * t;
}

export function hazardStream(
  runSeed: number,
  index: number,
  stream: number,
): number {
  return chunkSeed(chunkSeed(runSeed, index + 1), stream + 1);
}

function kindWeight(kind: HazardKind, pre600: boolean): number {
  if (kind === 'beam') {
    return pre600 ? tuning.weightBeamPre600 : tuning.weightBeamAfter600;
  }
  if (kind === 'spinner') {
    return pre600 ? tuning.weightSpinnerPre600 : tuning.weightSpinnerAfter600;
  }
  return pre600 ? 0 : tuning.weightSeekerAfter600;
}

/**
 * Weighted pick. Kinds the registry has not implemented are left out and the
 * remaining weights are renormalized. `unit` is in [0, 1).
 */
export function rollKind(
  distance: number,
  unit: number,
  registry: HazardRegistry,
): HazardKind | null {
  const pre600 = distance < tuning.seekerUnlock;
  let total = 0;
  for (let i = 0; i < KINDS.length; i++) {
    const kind = KINDS[i];
    if (registry[kind]) {
      total += kindWeight(kind, pre600);
    }
  }
  if (!(total > 0)) {
    return null;
  }
  let pick = unit * total;
  let last: HazardKind | null = null;
  for (let i = 0; i < KINDS.length; i++) {
    const kind = KINDS[i];
    if (!registry[kind]) {
      continue;
    }
    const weight = kindWeight(kind, pre600);
    if (!(weight > 0)) {
      continue;
    }
    last = kind;
    pick -= weight;
    if (pick < 0) {
      return kind;
    }
  }
  return last;
}

/**
 * #19 sets `group.variant` from distance. Beams go through `pickBeamVariant`.
 * Default motion is static.
 */
export function pickHazardVariant(group: ScheduledGroup, rng: RngState): void {
  if (group.kind === 'beam') {
    pickBeamVariant(group.distance, rng, variantScratch);
    group.variant = variantScratch.motion;
    group.phase = variantScratch.phase;
    return;
  }
  group.variant = 'static';
  group.phase = rngNext(rng) * Math.PI * 2;
}

/**
 * #19 checks the moving fair-gap here and may set `group.variant` back to
 * `static`. Return false to drop the group. Default keeps it.
 */
export function validateScheduledGroup(
  group: ScheduledGroup,
  rng: RngState,
): boolean {
  return Number.isFinite(group.distance) && Number.isFinite(rng.s);
}

function chooseKind(
  cursor: ScheduleCursor,
  runSeed: number,
  registry: HazardRegistry,
): HazardKind | null {
  if (cursor.index === 0) {
    return registry.spinner ? 'spinner' : null;
  }
  if (!cursor.seekerDone && cursor.distance >= tuning.seekerUnlock) {
    cursor.seekerDone = true;
    return registry.seeker ? 'seeker' : null;
  }
  cursor.rng.s = hazardStream(runSeed, cursor.index, STREAM_KIND);
  return rollKind(cursor.distance, rngNext(cursor.rng), registry);
}

/**
 * Groups whose centers lie in [chunkStart, chunkEnd). Advances `cursor` past
 * chunkEnd, including lone spawns the registry skipped.
 */
export function takeGroups(
  cursor: ScheduleCursor,
  chunkStart: number,
  chunkEnd: number,
  runSeed: number,
  registry: HazardRegistry,
  out: ScheduledGroup[],
): number {
  let written = 0;
  while (cursor.distance < chunkEnd) {
    const distance = cursor.distance;
    const index = cursor.index;
    const kind = chooseKind(cursor, runSeed, registry);
    if (kind !== null && distance >= chunkStart) {
      if (written >= out.length) {
        throw new Error('hazard group buffer short');
      }
      const group = out[written];
      group.index = index;
      group.distance = distance;
      group.kind = kind;
      cursor.rng.s = hazardStream(runSeed, index, STREAM_VARIANT);
      pickHazardVariant(group, cursor.rng);
      if (validateScheduledGroup(group, cursor.rng)) {
        written += 1;
      }
    }
    const step = spacing(distance);
    if (!(step > 0)) {
      throw new Error('spacing must be positive');
    }
    cursor.distance = distance + step;
    cursor.index = index + 1;
  }
  return written;
}

/** Every group before `untilDistance`. Tests and QA dumps. Allocates a cursor. */
export function planSchedule(
  untilDistance: number,
  runSeed: number,
  registry: HazardRegistry,
  out: ScheduledGroup[],
): number {
  const cursor = createScheduleCursor();
  return takeGroups(
    cursor,
    Number.NEGATIVE_INFINITY,
    untilDistance,
    runSeed,
    registry,
    out,
  );
}

/** `?seed=` when it parses, otherwise a mix of `randomUnit` in [0, 1). */
export function parseRunSeed(raw: string | null, randomUnit: number): number {
  if (raw !== null) {
    const text = raw.trim();
    if (text !== '') {
      const value = Number(text);
      if (Number.isFinite(value)) {
        return value | 0 || 1;
      }
    }
  }
  return (randomUnit * 0x7fffffff) | 0 || 1;
}
