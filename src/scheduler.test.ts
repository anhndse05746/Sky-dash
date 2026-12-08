import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acceptBeamPose, type BeamPlanConfig, type RngState } from './beam.ts';
import { tuning } from './config/tuning.ts';
import {
  bandsReachable,
  createScheduleCursor,
  createScheduledGroup,
  hazardStream,
  parseRunSeed,
  planSchedule,
  readRegistry,
  registerHazard,
  rollKind,
  spacing,
  speedAt,
  STREAM_POSE,
  takeGroups,
  validateScheduledGroup,
  verticalTime,
  writeCenterBand,
  writePoseBand,
  type HazardRegistry,
  type ScheduledGroup,
  type YBand,
} from './scheduler.ts';

const FULL: HazardRegistry = { beam: true, spinner: true, seeker: true };
const BEAM_ONLY: HazardRegistry = {
  beam: true,
  spinner: false,
  seeker: false,
};

function specSpacing(distance: number): number {
  const capped = Math.min(Math.max(distance, 0), 2000);
  return 25 - (13 * capped) / 2000;
}

function buffer(until: number): ScheduledGroup[] {
  const cap = Math.ceil(until / tuning.spacingEnd) + 4;
  const out: ScheduledGroup[] = [];
  for (let i = 0; i < cap; i++) {
    out.push(createScheduledGroup());
  }
  return out;
}

function fill(
  until: number,
  seed: number,
  registry: HazardRegistry,
): ScheduledGroup[] {
  const out = buffer(until);
  const count = planSchedule(until, seed, registry, out);
  return out.slice(0, count);
}

function loneSeekerIndex(groups: ScheduledGroup[]): number {
  for (let i = 0; i < groups.length; i++) {
    if (groups[i].distance >= tuning.seekerUnlock) {
      return i;
    }
  }
  return -1;
}

test('spacing(d) follows the curve and floors at 12 m', () => {
  assert.equal(tuning.spacingStart, 25);
  assert.equal(tuning.spacingEnd, 12);
  assert.equal(tuning.spacingEndDistance, 2000);
  assert.equal(tuning.spinnerUnlock, 150);
  assert.equal(tuning.seekerUnlock, 600);
  assert.equal(tuning.weightBeamPre600, 0.5);
  assert.equal(tuning.weightSpinnerPre600, 0.5);
  assert.equal(tuning.weightBeamAfter600, 0.4);
  assert.equal(tuning.weightSpinnerAfter600, 0.35);
  assert.equal(tuning.weightSeekerAfter600, 0.25);
  assert.equal(tuning.reachTimeMargin, 0.05);
  assert.equal(speedAt(0), tuning.startSpeed);
  assert.equal(speedAt(1680), tuning.maxSpeed);
  assert.equal(speedAt(2500), tuning.maxSpeed);
  assert.ok(
    Math.ceil(tuning.chunkLength / tuning.spacingEnd) <= tuning.gatesPerChunk,
  );
  for (const distance of [0, 150, 600, 1000, 1680, 2000, 2500, -10]) {
    assert.ok(
      Math.abs(spacing(distance) - specSpacing(distance)) < 1e-12,
      `d=${distance} spacing=${spacing(distance)}`,
    );
  }
  assert.ok(Math.abs(spacing(150) - 24.025) < 1e-9);
  assert.ok(Math.abs(spacing(600) - 21.1) < 1e-9);
  assert.ok(Math.abs(spacing(1000) - 18.5) < 1e-9);
  assert.ok(Math.abs(spacing(1680) - 14.08) < 1e-9);
  assert.equal(spacing(0), tuning.spacingStart);
  assert.equal(spacing(tuning.spacingEndDistance), tuning.spacingEnd);
  assert.equal(spacing(tuning.spacingEndDistance + 500), tuning.spacingEnd);
  let prev = spacing(0);
  for (let distance = 1; distance <= 2500; distance += 1) {
    const next = spacing(distance);
    assert.ok(next <= prev + 1e-9);
    prev = next;
  }
});

test('weighted rolls use tuning weights and drop unregistered kinds', () => {
  assert.equal(rollKind(200, 0, FULL), 'beam');
  assert.equal(rollKind(200, 0.49, FULL), 'beam');
  assert.equal(rollKind(200, 0.51, FULL), 'spinner');
  assert.equal(rollKind(200, 0.99, FULL), 'spinner');
  assert.equal(rollKind(800, 0, FULL), 'beam');
  assert.equal(rollKind(800, 0.2, FULL), 'beam');
  assert.equal(rollKind(800, 0.5, FULL), 'spinner');
  assert.equal(rollKind(800, 0.9, FULL), 'seeker');
  for (let unit = 0; unit < 1; unit += 0.01) {
    const kind = rollKind(599, unit, FULL);
    assert.ok(kind === 'beam' || kind === 'spinner');
  }
  assert.equal(rollKind(200, 0.99, BEAM_ONLY), 'beam');
  assert.equal(rollKind(800, 0.99, BEAM_ONLY), 'beam');
  assert.equal(
    rollKind(800, 0.1, { beam: false, spinner: false, seeker: false }),
    null,
  );
  const spinnerOnly: HazardRegistry = {
    beam: false,
    spinner: true,
    seeker: false,
  };
  assert.equal(rollKind(200, 0.2, spinnerOnly), 'spinner');
  assert.equal(rollKind(800, 0.9, spinnerOnly), 'spinner');
  const seekerOnly: HazardRegistry = {
    beam: false,
    spinner: false,
    seeker: true,
  };
  assert.equal(rollKind(200, 0.5, seekerOnly), null);
  assert.equal(rollKind(800, 0.1, seekerOnly), 'seeker');
});

test('unlock order is a lone spinner at 150 m, then a lone seeker at 600 m', () => {
  assert.equal(fill(tuning.spinnerUnlock, 1, FULL).length, 0);
  const groups = fill(2300, 1, FULL);
  assert.ok(groups.length > 8);
  assert.equal(groups[0].kind, 'spinner');
  assert.equal(groups[0].distance, tuning.spinnerUnlock);
  assert.equal(groups[0].variant, 'static');
  const seekerAt = loneSeekerIndex(groups);
  assert.ok(seekerAt > 0);
  assert.equal(groups[seekerAt].kind, 'seeker');
  assert.ok(groups[seekerAt].distance >= tuning.seekerUnlock);
  let preBeam = 0;
  let preSpinner = 0;
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    assert.equal(group.index, i);
    assert.equal(group.variant, 'static');
    assert.ok(group.phase >= 0 && group.phase < Math.PI * 2);
    assert.ok(group.distance >= tuning.spinnerUnlock);
    if (group.kind === 'spinner') {
      assert.ok(group.distance >= tuning.spinnerUnlock);
    }
    if (group.kind === 'seeker') {
      assert.ok(group.distance >= tuning.seekerUnlock);
    }
    if (i < seekerAt) {
      assert.ok(group.kind !== 'seeker');
    }
    if (i > 0) {
      const prev = groups[i - 1];
      const step = spacing(prev.distance);
      assert.ok(Math.abs(group.distance - (prev.distance + step)) < 1e-6);
      if (prev.distance >= tuning.spacingEndDistance) {
        assert.ok(Math.abs(step - tuning.spacingEnd) < 1e-9);
      }
    }
    if (i > 0 && i < seekerAt) {
      if (group.kind === 'beam') {
        preBeam += 1;
      } else if (group.kind === 'spinner') {
        preSpinner += 1;
      } else {
        assert.fail(`unexpected kind ${group.kind} before the seeker`);
      }
    }
  }
  assert.ok(preBeam > 0);
  assert.ok(preSpinner > 0);
  let beam = 0;
  let spinner = 0;
  let seeker = 0;
  for (let i = seekerAt + 1; i < groups.length; i++) {
    if (groups[i].kind === 'beam') {
      beam += 1;
    } else if (groups[i].kind === 'spinner') {
      spinner += 1;
    } else {
      seeker += 1;
    }
  }
  assert.ok(beam > 0 && spinner > 0 && seeker > 0);
  let floored = 0;
  for (let i = 1; i < groups.length; i++) {
    if (groups[i - 1].distance >= tuning.spacingEndDistance) {
      floored += 1;
    }
  }
  assert.ok(floored > 0);
});

test('unregistered spinner and seeker are skipped and rolls become beam gates', () => {
  const full = fill(2300, 1, FULL);
  const beams = fill(2300, 1, BEAM_ONLY);
  const seekerAt = loneSeekerIndex(full);
  assert.equal(full[0].kind, 'spinner');
  assert.equal(full[seekerAt].kind, 'seeker');
  assert.equal(beams.length, full.length - 2);
  assert.ok(beams[0].distance > tuning.spinnerUnlock);
  let cursor = 0;
  for (let i = 0; i < full.length; i++) {
    if (i === 0 || i === seekerAt) {
      for (let j = 0; j < beams.length; j++) {
        if (beams[j].distance === full[i].distance) {
          assert.fail(`spawned a skipped kind at ${full[i].distance}`);
        }
      }
      continue;
    }
    assert.equal(beams[cursor].distance, full[i].distance);
    assert.equal(beams[cursor].kind, 'beam');
    assert.equal(beams[cursor].index, full[i].index);
    assert.equal(beams[cursor].variant, 'static');
    cursor += 1;
  }
  assert.equal(cursor, beams.length);
  assert.equal(fill(tuning.spinnerUnlock, 3, BEAM_ONLY).length, 0);
});

test('the same seed repeats the run and another seed changes the rolls', () => {
  const a = fill(2200, 42, FULL);
  const b = fill(2200, 42, FULL);
  const c = fill(2200, 99, FULL);
  assert.equal(a.length, b.length);
  assert.equal(a.length, c.length);
  assert.ok(a.length > 10);
  let kindDiffers = false;
  let phaseDiffers = false;
  for (let i = 0; i < a.length; i++) {
    assert.equal(a[i].kind, b[i].kind);
    assert.equal(a[i].distance, b[i].distance);
    assert.equal(a[i].phase, b[i].phase);
    assert.equal(a[i].variant, b[i].variant);
    assert.equal(a[i].index, b[i].index);
    assert.equal(a[i].distance, c[i].distance);
    if (a[i].kind !== c[i].kind) {
      kindDiffers = true;
    }
    if (a[i].phase !== c[i].phase) {
      phaseDiffers = true;
    }
  }
  assert.ok(kindDiffers);
  assert.ok(phaseDiffers);
  const beamsA = fill(2200, 42, BEAM_ONLY);
  const beamsB = fill(2200, 42, BEAM_ONLY);
  assert.equal(beamsA.length, beamsB.length);
  for (let i = 0; i < beamsA.length; i++) {
    assert.equal(beamsA[i].kind, 'beam');
    assert.equal(beamsA[i].distance, beamsB[i].distance);
    assert.equal(beamsA[i].phase, beamsB[i].phase);
  }
});

test('chunk fills walk the same schedule and stay inside the pool', () => {
  const chunks = 100;
  const until = chunks * tuning.chunkLength;
  const seed = 7;
  const planned = fill(until, seed, FULL);
  const cursor = createScheduleCursor();
  const chunkBuf: ScheduledGroup[] = [];
  for (let i = 0; i < tuning.gatesPerChunk; i++) {
    chunkBuf.push(createScheduledGroup());
  }
  let seen = 0;
  for (let chunk = 0; chunk < chunks; chunk++) {
    const start = chunk * tuning.chunkLength;
    const end = start + tuning.chunkLength;
    const count = takeGroups(cursor, start, end, seed, FULL, chunkBuf);
    assert.ok(count <= tuning.gatesPerChunk);
    for (let i = 0; i < count; i++) {
      assert.ok(seen < planned.length);
      assert.equal(chunkBuf[i].distance, planned[seen].distance);
      assert.equal(chunkBuf[i].kind, planned[seen].kind);
      assert.equal(chunkBuf[i].phase, planned[seen].phase);
      assert.equal(chunkBuf[i].index, planned[seen].index);
      assert.ok(chunkBuf[i].distance >= start);
      assert.ok(chunkBuf[i].distance < end);
      seen += 1;
    }
  }
  assert.equal(seen, planned.length);
});

test('parseRunSeed reads ?seed= and falls back to the random unit', () => {
  assert.equal(parseRunSeed('42', 0.1), 42);
  assert.equal(parseRunSeed(' 7 ', 0.1), 7);
  assert.equal(parseRunSeed('0', 0.1), 1);
  assert.equal(parseRunSeed(null, 0), 1);
  assert.equal(parseRunSeed('nope', 0), 1);
  assert.equal(parseRunSeed('', 0.25), parseRunSeed(null, 0.25));
  const rolled = parseRunSeed(null, 0.25);
  assert.equal(rolled, parseRunSeed(null, 0.25));
  assert.ok(rolled !== 0);
});

test('spinner and seeker stay unregistered until something registers them', () => {
  assert.equal(readRegistry().spinner, false);
  assert.equal(readRegistry().seeker, false);
  registerHazard('beam');
  assert.equal(readRegistry().beam, true);
  assert.equal(readRegistry().spinner, false);
  assert.equal(readRegistry().seeker, false);
});

test('tutorial gates end before the scheduler and spawn ahead of the camera', () => {
  assert.ok(tuning.tutorialGateA < tuning.spinnerUnlock);
  assert.ok(tuning.tutorialGateB < tuning.spinnerUnlock);
  assert.ok(tuning.tutorialGateA >= tuning.minSpawnAhead);
  assert.ok(tuning.chunksAhead * tuning.chunkLength >= tuning.minSpawnAhead);
});

test('a split pair at the spacing floor is not reachable from rest', () => {
  const climb = verticalTime(2.98, true);
  assert.ok(Math.abs(climb - 0.581111) < 1e-4);
  const low: YBand = { y0: 0, y1: 0 };
  const high: YBand = { y0: 0, y1: 0 };
  assert.equal(writeCenterBand(0, 4.1, low), true);
  assert.equal(writeCenterBand(5.48, 8, high), true);
  assert.ok(Math.abs(low.y0 - 0.8) < 1e-9);
  assert.ok(Math.abs(low.y1 - 3.3) < 1e-9);
  assert.ok(Math.abs(high.y0 - 6.28) < 1e-6);
  assert.ok(Math.abs(high.y1 - 7.2) < 1e-9);
  assert.equal(bandsReachable(low, high, 2000, 2012, 2012), false);
  assert.equal(bandsReachable(low, high, 0, 40, 200), true);
});

function beamConfig(): BeamPlanConfig {
  return {
    chunkLength: tuning.chunkLength,
    floorY: tuning.floorY,
    ceilingY: tuning.ceilingY,
    lengthMin: tuning.beamLengthMin,
    lengthMax: tuning.beamLengthMax,
    hitboxScale: tuning.hazardHitboxScale,
    crossSection: tuning.barCrossSection,
    fairGap: tuning.fairGap,
    rollAttempts: tuning.beamRollAttempts,
    tutorialA: {
      z: tuning.tutorialGateA,
      y: tuning.tutorialGateAY,
      angle: tuning.tutorialGateAAngle,
      length: tuning.tutorialGateALength,
    },
    tutorialB: {
      z: tuning.tutorialGateB,
      y: tuning.tutorialGateBY,
      angle: tuning.tutorialGateBAngle,
      length: tuning.tutorialGateBLength,
    },
  };
}

test('200 seeds through 2520 m keep a 12 m floor and a reachable band', () => {
  const config = beamConfig();
  const chunks = 84;
  const seeds = 200;
  const slot: ScheduledGroup[] = [];
  for (let i = 0; i < tuning.gatesPerChunk; i++) {
    slot.push(createScheduledGroup());
  }
  const pose = { x: 0, y: 0, z: 0, angle: 0, length: 0 };
  const rng: RngState = { s: 1 };
  const prev: YBand = { y0: 0, y1: 0 };
  const next: YBand = { y0: 0, y1: 0 };
  const tutorialA: YBand = { y0: 0, y1: 0 };
  assert.equal(
    writePoseBand(
      0,
      tuning.tutorialGateAY,
      tuning.tutorialGateAAngle,
      tuning.tutorialGateALength,
      config,
      tutorialA,
    ),
    true,
  );
  assert.equal(
    writePoseBand(
      0,
      tuning.tutorialGateBY,
      tuning.tutorialGateBAngle,
      tuning.tutorialGateBLength,
      config,
      next,
    ),
    true,
  );
  assert.equal(
    bandsReachable(
      tutorialA,
      next,
      tuning.tutorialGateA,
      tuning.tutorialGateB,
      tuning.tutorialGateB,
    ),
    true,
  );
  const tutorialB0 = next.y0;
  const tutorialB1 = next.y1;
  let minGap = Number.POSITIVE_INFINITY;
  let pairs = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const cursor = createScheduleCursor();
    let prevZ = tuning.tutorialGateB;
    prev.y0 = tutorialB0;
    prev.y1 = tutorialB1;
    for (let chunk = 0; chunk < chunks; chunk++) {
      const start = chunk * tuning.chunkLength;
      const end = start + tuning.chunkLength;
      const count = takeGroups(cursor, start, end, seed, BEAM_ONLY, slot);
      for (let i = 0; i < count; i++) {
        const group = slot[i];
        rng.s = hazardStream(seed, group.index, STREAM_POSE);
        validateScheduledGroup(group, rng, config, prev, prevZ, pose, next);
        assert.equal(
          acceptBeamPose(
            pose.x,
            pose.y,
            pose.length * tuning.hazardHitboxScale,
            tuning.barCrossSection * tuning.hazardHitboxScale,
            pose.angle,
            tuning.floorY,
            tuning.ceilingY,
            tuning.fairGap,
          ),
          true,
          `illegal pose seed ${seed} at ${pose.z}`,
        );
        const gap = pose.z - prevZ;
        if (gap < minGap) {
          minGap = gap;
        }
        assert.equal(
          bandsReachable(prev, next, prevZ, pose.z, group.distance),
          true,
          `unreachable seed ${seed} ${prevZ} -> ${pose.z}`,
        );
        prev.y0 = next.y0;
        prev.y1 = next.y1;
        prevZ = pose.z;
        pairs += 1;
      }
    }
  }
  assert.ok(pairs > 1000);
  assert.ok(minGap >= tuning.spacingEnd - 1e-6, `min gap ${minGap}`);
});
