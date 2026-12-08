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
 * #19 picks slide or swing in `pickHazardVariant`. `validateScheduledGroup`
 * rerolls a pose the player cannot reach from the previous gate.
 */

import {
  acceptBeamPose,
  BEAM_HORIZONTAL,
  chunkSeed,
  pickBeamVariant,
  planBeamAt,
  rngNext,
  writeLargestOpenInterval,
  type BeamMotion,
  type BeamPlanConfig,
  type BeamVariant,
  type PlannedBeam,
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

export type YBand = { y0: number; y1: number };

const openScratch = { y0: 0, y1: 0 };
const bandScratch: YBand = { y0: 0, y1: 0 };

/**
 * Variant hook. Beams go through `pickBeamVariant`. Default motion is static.
 * #19 writes slide or swing there.
 */
export function pickHazardVariant(group: ScheduledGroup, rng: RngState): void {
  if (group.kind === 'beam') {
    pickBeamVariant(rng, variantScratch);
    group.variant = variantScratch.motion;
    group.phase = variantScratch.phase;
    return;
  }
  group.variant = 'static';
  group.phase = rngNext(rng) * Math.PI * 2;
}

/** Forward speed after travelling `distance` metres from the run start. */
export function speedAt(distance: number): number {
  const accel = tuning.speedRamp;
  const start = tuning.startSpeed;
  if (!(accel > 0)) {
    return start;
  }
  const capTime = (tuning.maxSpeed - start) / accel;
  const capDistance = start * capTime + 0.5 * accel * capTime * capTime;
  if (distance >= capDistance) {
    return tuning.maxSpeed;
  }
  const travelled = distance > 0 ? distance : 0;
  const time =
    (-start + Math.sqrt(start * start + 2 * accel * travelled)) / accel;
  return start + accel * time;
}

/** Seconds to cover `distance` metres vertically from rest, thrust or fall. */
export function verticalTime(distance: number, rising: boolean): number {
  if (!(distance > 0)) {
    return 0;
  }
  const accel = rising ? tuning.thrust - tuning.gravity : tuning.gravity;
  const limit = rising ? tuning.maxRiseSpeed : tuning.maxFallSpeed;
  if (!(accel > 0) || !(limit > 0)) {
    return Number.POSITIVE_INFINITY;
  }
  const capTime = limit / accel;
  const capDistance = 0.5 * accel * capTime * capTime;
  if (distance <= capDistance) {
    return Math.sqrt((2 * distance) / accel);
  }
  return capTime + (distance - capDistance) / limit;
}

/**
 * Capsule-center Y that fits inside an open corridor interval.
 * Returns false when the gap is shorter than the capsule.
 */
export function writeCenterBand(
  openY0: number,
  openY1: number,
  out: YBand,
): boolean {
  const half = tuning.playerHeight * 0.5;
  const yMin = tuning.floorY + half;
  const yMax = tuning.ceilingY - half;
  const y0 = openY0 + half > yMin ? openY0 + half : yMin;
  const y1 = openY1 - half < yMax ? openY1 - half : yMax;
  if (y0 > y1) {
    return false;
  }
  out.y0 = y0;
  out.y1 = y1;
  return true;
}

/** True when the player can move from `prev` to `next` before the bars meet. */
export function bandsReachable(
  prev: YBand,
  next: YBand,
  prevZ: number,
  nextZ: number,
  distance: number,
): boolean {
  if (prev.y0 <= next.y1 && next.y0 <= prev.y1) {
    return true;
  }
  const rising = next.y0 > prev.y1;
  const delta = rising ? next.y0 - prev.y1 : prev.y0 - next.y1;
  const needed = verticalTime(delta, rising);
  const speed = speedAt(distance);
  if (!(speed > 0)) {
    return false;
  }
  const available =
    (nextZ - prevZ - tuning.barCrossSection) / speed - tuning.reachTimeMargin;
  return needed <= available;
}

export function writePoseBand(
  x: number,
  y: number,
  angle: number,
  length: number,
  config: BeamPlanConfig,
  out: YBand,
): boolean {
  writeLargestOpenInterval(
    x,
    y,
    length * config.hitboxScale,
    config.crossSection * config.hitboxScale,
    angle,
    config.floorY,
    config.ceilingY,
    openScratch,
  );
  return writeCenterBand(openScratch.y0, openScratch.y1, out);
}

function poseLegal(
  pose: PlannedBeam,
  config: BeamPlanConfig,
  previous: YBand | null,
  previousZ: number,
  distance: number,
): boolean {
  if (
    !acceptBeamPose(
      pose.x,
      pose.y,
      pose.length * config.hitboxScale,
      config.crossSection * config.hitboxScale,
      pose.angle,
      config.floorY,
      config.ceilingY,
      config.fairGap,
    )
  ) {
    return false;
  }
  if (
    !writePoseBand(pose.x, pose.y, pose.angle, pose.length, config, bandScratch)
  ) {
    return false;
  }
  if (!previous) {
    return true;
  }
  return bandsReachable(previous, bandScratch, previousZ, pose.z, distance);
}

function writeFallback(
  z: number,
  config: BeamPlanConfig,
  previous: YBand | null,
  previousZ: number,
  out: PlannedBeam,
): void {
  const mid = (config.floorY + config.ceilingY) * 0.5;
  const low = config.floorY + config.crossSection;
  const high = config.ceilingY - config.crossSection;
  let first = mid;
  let second = high;
  if (previous) {
    const center = (previous.y0 + previous.y1) * 0.5;
    first = center < mid ? high : low;
    second = center < mid ? low : high;
  }
  out.x = 0;
  out.z = z;
  out.angle = BEAM_HORIZONTAL;
  out.length = config.lengthMin;
  out.y = first;
  if (poseLegal(out, config, previous, previousZ, z)) {
    return;
  }
  out.y = second;
  if (poseLegal(out, config, previous, previousZ, z)) {
    return;
  }
  out.y = mid;
}

/**
 * Rolls a fair pose on `rng` (the group's pose stream). Rerolls while the
 * open band cannot be reached from `previous`, then falls back to a
 * horizontal bar. Writes the chosen center band into `bandOut`.
 */
export function validateScheduledGroup(
  group: ScheduledGroup,
  rng: RngState,
  config: BeamPlanConfig,
  previous: YBand | null,
  previousZ: number,
  out: PlannedBeam,
  bandOut: YBand,
): void {
  const attempts = config.rollAttempts > 0 ? config.rollAttempts : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (!planBeamAt(group.distance, rng, config, out)) {
      continue;
    }
    if (poseLegal(out, config, previous, previousZ, group.distance)) {
      bandOut.y0 = bandScratch.y0;
      bandOut.y1 = bandScratch.y1;
      return;
    }
  }
  writeFallback(group.distance, config, previous, previousZ, out);
  if (!writePoseBand(out.x, out.y, out.angle, out.length, config, bandOut)) {
    const half = tuning.playerHeight * 0.5;
    bandOut.y0 = tuning.floorY + half;
    bandOut.y1 = tuning.ceilingY - half;
  }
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
    if (kind !== null && distance >= chunkStart && written < out.length) {
      const group = out[written];
      group.index = index;
      group.distance = distance;
      group.kind = kind;
      cursor.rng.s = hazardStream(runSeed, index, STREAM_VARIANT);
      pickHazardVariant(group, cursor.rng);
      written += 1;
    }
    const step = spacing(distance);
    cursor.distance = distance + (step > 0 ? step : tuning.spacingEnd);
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
