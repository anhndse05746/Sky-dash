import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  acceptBeamPose,
  applyBeamVariant,
  BEAM_DIAGONAL,
  BEAM_HORIZONTAL,
  BEAM_VERTICAL,
  blockedYAtCenterline,
  chunkSeed,
  createBeamGate,
  driveBeamGate,
  largestOpenGap,
  placeBeamGate,
  planBeamAt,
  planChunkBeams,
  rollBeamPose,
  type BeamPlanConfig,
  type BeamRoll,
  type PlannedBeam,
  type RngState,
} from './beam.ts';
import {
  verticalCapsuleHitsAabb,
  verticalCapsuleHitsOrientedBox,
} from './collision.ts';
import { tuning } from './config/tuning.ts';

const HIT = 0.4;
const FLOOR = 0;
const CEILING = 8;
const FAIR = 2.5;

function planConfig(): BeamPlanConfig {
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

test('centered 6 m vertical gate is rejected', () => {
  const blocked = blockedYAtCenterline(0, 4, 4.8, HIT, BEAM_VERTICAL);
  assert.ok(blocked);
  assert.ok(Math.abs(blocked.y0 - 1.6) < 1e-9);
  assert.ok(Math.abs(blocked.y1 - 6.4) < 1e-9);
  const gap = largestOpenGap(0, 4, 4.8, HIT, BEAM_VERTICAL, FLOOR, CEILING);
  assert.ok(Math.abs(gap - 1.6) < 1e-9);
  assert.equal(
    acceptBeamPose(0, 4, 4.8, HIT, BEAM_VERTICAL, FLOOR, CEILING, FAIR),
    false,
  );
});

test('a horizontal gate always leaves a fair gap', () => {
  for (let y = -1; y <= 9; y += 0.25) {
    for (const x of [0, -2, 2]) {
      const gap = largestOpenGap(
        x,
        y,
        4.8,
        HIT,
        BEAM_HORIZONTAL,
        FLOOR,
        CEILING,
      );
      assert.ok(gap >= FAIR, `x=${x} y=${y} gap=${gap}`);
    }
  }
  assert.equal(
    acceptBeamPose(0, 4, 4.8, HIT, BEAM_HORIZONTAL, FLOOR, CEILING, FAIR),
    true,
  );
  const blocked = blockedYAtCenterline(0, 4, 4.8, HIT, BEAM_HORIZONTAL);
  assert.ok(blocked);
  assert.ok(Math.abs(blocked.y0 - 3.8) < 1e-9);
  assert.ok(Math.abs(blocked.y1 - 4.2) < 1e-9);
});

test('a high 6 m vertical gate passes and a miss does not cross x=0', () => {
  assert.equal(
    acceptBeamPose(0, 6.4, 4.8, HIT, BEAM_VERTICAL, FLOOR, CEILING, FAIR),
    true,
  );
  assert.equal(blockedYAtCenterline(5, 4, 4.8, HIT, BEAM_HORIZONTAL), null);
  assert.equal(blockedYAtCenterline(1, 4, 4.8, HIT, BEAM_VERTICAL), null);
  const diagonal = blockedYAtCenterline(0, 4, 4.8, HIT, BEAM_DIAGONAL);
  assert.ok(diagonal);
  assert.ok(Math.abs(diagonal.y1 - diagonal.y0 - HIT * Math.SQRT2) < 1e-9);
  assert.equal(
    acceptBeamPose(0, 4, 4.8, HIT, BEAM_DIAGONAL, FLOOR, CEILING, FAIR),
    true,
  );
});

test('a centered 6 m vertical sample is dropped and the reroll is legal', () => {
  const samples = [1, 0.5, 0, 0];
  let i = 0;
  const out: BeamRoll = { x: 0, y: 0, angle: 0, length: 0 };
  const rejected = rollBeamPose(
    () => samples[i++],
    1,
    FLOOR,
    CEILING,
    3,
    6,
    0.8,
    0.5,
    FAIR,
    1,
    out,
  );
  assert.equal(rejected, false);

  i = 0;
  const accepted = rollBeamPose(
    () => samples[i++],
    1,
    FLOOR,
    CEILING,
    3,
    6,
    0.8,
    0.5,
    FAIR,
    2,
    out,
  );
  assert.equal(accepted, true);
  assert.equal(out.angle, BEAM_VERTICAL);
  assert.equal(out.length, 3);
  assert.equal(out.y, 0);
  assert.equal(
    acceptBeamPose(
      out.x,
      out.y,
      out.length * 0.8,
      HIT,
      out.angle,
      FLOOR,
      CEILING,
      FAIR,
    ),
    true,
  );

  i = 0;
  const horizontal = rollBeamPose(
    () => samples[i++],
    0,
    FLOOR,
    CEILING,
    3,
    6,
    0.8,
    0.5,
    FAIR,
    1,
    out,
  );
  assert.equal(horizontal, true);
  assert.equal(out.angle, BEAM_HORIZONTAL);
  assert.equal(out.length, 6);
});

test('planChunkBeams places only the two tutorial gates', () => {
  const config = planConfig();
  const scratch: PlannedBeam[] = [
    { x: 0, y: 0, z: 0, angle: 0, length: 0 },
    { x: 0, y: 0, z: 0, angle: 0, length: 0 },
    { x: 0, y: 0, z: 0, angle: 0, length: 0 },
  ];
  let at55 = 0;
  let at120 = 0;
  for (let chunk = -1; chunk < 20; chunk++) {
    const count = planChunkBeams(chunk, config, scratch);
    for (let i = 0; i < count; i++) {
      const pose = scratch[i];
      assert.ok(pose.z < tuning.spinnerUnlock);
      assert.ok(
        pose.z === tuning.tutorialGateA || pose.z === tuning.tutorialGateB,
      );
      if (pose.z === tuning.tutorialGateA) {
        at55 += 1;
        assert.equal(pose.angle, BEAM_HORIZONTAL);
      }
      if (pose.z === tuning.tutorialGateB) {
        at120 += 1;
        assert.equal(pose.angle, BEAM_VERTICAL);
      }
    }
    if (chunk * tuning.chunkLength >= tuning.spinnerUnlock) {
      assert.equal(count, 0);
    }
  }
  assert.equal(at55, 1);
  assert.equal(at120, 1);
});

test('planBeamAt rolls a legal pose in every orientation', () => {
  const config = planConfig();
  const out: PlannedBeam = { x: 0, y: 0, z: 0, angle: 0, length: 0 };
  const rng: RngState = { s: 1 };
  let horizontal = 0;
  let vertical = 0;
  let diagonal = 0;
  for (let seed = 1; seed <= 80; seed++) {
    rng.s = chunkSeed(seed, 3);
    assert.equal(planBeamAt(180, rng, config, out), true);
    assert.equal(out.z, 180);
    assert.equal(out.x, 0);
    const hitLength = out.length * tuning.hazardHitboxScale;
    const hitCross = tuning.barCrossSection * tuning.hazardHitboxScale;
    assert.equal(
      acceptBeamPose(
        out.x,
        out.y,
        hitLength,
        hitCross,
        out.angle,
        tuning.floorY,
        tuning.ceilingY,
        tuning.fairGap,
      ),
      true,
      `illegal pose for seed ${seed}`,
    );
    if (out.angle === BEAM_HORIZONTAL) {
      horizontal += 1;
    } else if (out.angle === BEAM_VERTICAL) {
      vertical += 1;
    } else if (out.angle === BEAM_DIAGONAL || out.angle === -BEAM_DIAGONAL) {
      diagonal += 1;
    } else {
      assert.fail(`unexpected angle ${out.angle}`);
    }
  }
  assert.ok(horizontal > 0);
  assert.ok(vertical > 0);
  assert.ok(diagonal > 0);
});

test('driveBeamGate keeps the rest pose so a later motion function can replace it', () => {
  const gate = createBeamGate();
  placeBeamGate(gate, 3, 0, 4, 55, BEAM_HORIZONTAL, 5);
  const rng: RngState = { s: 99 };
  applyBeamVariant(gate, rng);
  assert.equal(gate.motion, 'static');
  assert.ok(gate.phase >= 0 && gate.phase < Math.PI * 2);
  gate.time = 1.5;
  gate.y0 = 2;
  const moved = driveBeamGate(gate);
  assert.equal(moved, false);
  assert.equal(gate.y, 2);
  assert.equal(gate.z, 55);
  assert.equal(gate.angle, BEAM_HORIZONTAL);
  assert.equal(gate.time, 1.5);
});

test('oriented hit matches the AABB hit for axis-aligned bars', () => {
  const radius = 0.4;
  const height = 1.6;
  const box = { x: 0, y: 4, z: 10, halfL: 2, halfC: 0.2 };
  for (const angle of [BEAM_HORIZONTAL, BEAM_VERTICAL]) {
    for (const x of [0, 0.3, 1.5, 2.5]) {
      for (const y of [0.8, 2, 3.7, 4, 4.3, 6, 7.2]) {
        for (const z of [9.5, 9.8, 10, 10.2, 10.7, 12]) {
          const oriented = verticalCapsuleHitsOrientedBox(
            x,
            y,
            z,
            radius,
            height,
            box.x,
            box.y,
            box.z,
            angle,
            box.halfL,
            box.halfC,
          );
          const aabb = verticalCapsuleHitsAabb(
            x,
            y,
            z,
            radius,
            height,
            ...aabbOf(box, angle),
          );
          assert.equal(oriented, aabb, `angle=${angle} at ${x},${y},${z}`);
        }
      }
    }
  }
});

test('a diagonal bar hits on its centerline and misses a high capsule', () => {
  const hit = (y: number) =>
    verticalCapsuleHitsOrientedBox(
      0,
      y,
      20,
      0.4,
      1.6,
      0,
      4,
      20,
      BEAM_DIAGONAL,
      2.4,
      0.2,
    );
  assert.equal(hit(4), true);
  assert.equal(hit(7.2), false);
});

function aabbOf(
  box: { x: number; y: number; z: number; halfL: number; halfC: number },
  angle: number,
): [number, number, number, number, number, number] {
  if (angle === BEAM_VERTICAL) {
    return [
      box.x - box.halfC,
      box.y - box.halfL,
      box.z - box.halfC,
      box.x + box.halfC,
      box.y + box.halfL,
      box.z + box.halfC,
    ];
  }
  return [
    box.x - box.halfL,
    box.y - box.halfC,
    box.z - box.halfC,
    box.x + box.halfL,
    box.y + box.halfC,
    box.z + box.halfC,
  ];
}
