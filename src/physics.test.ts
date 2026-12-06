import assert from 'node:assert/strict';
import test from 'node:test';
import { tuning } from './config/tuning';
import { verticalCapsuleHitsAabb } from './collision';
import { consumeAccumulator, stepVertical, type VerticalBody } from './physics';

const yMin = tuning.floorY + tuning.playerHeight * 0.5;
const yMax = tuning.ceilingY - tuning.playerHeight * 0.5;

function body(y = yMin, vy = 0): VerticalBody {
  return { y, vy, yMin, yMax };
}

function heldFor(seconds: number): VerticalBody {
  const player = body();
  const steps = Math.round(seconds / tuning.fixedDt);
  for (let i = 0; i < steps; i++) {
    stepVertical(player, true, tuning.fixedDt);
  }
  return player;
}

test('held thrust reaches max rise speed at 0.5 s and stays inside the corridor', () => {
  const atHalf = heldFor(0.5);
  assert.ok(Math.abs(atHalf.vy - tuning.maxRiseSpeed) < 1e-9);
  const atThree = heldFor(3);
  assert.equal(atThree.y, yMax);
  assert.equal(atThree.vy, 0);
  assert.ok(atThree.y <= yMax && atThree.y >= yMin);
});

test('floor and ceiling zero vertical speed only when moving into the surface', () => {
  const intoFloor = body(yMin + 0.001, -tuning.maxFallSpeed);
  stepVertical(intoFloor, false, tuning.fixedDt);
  assert.equal(intoFloor.y, yMin);
  assert.equal(intoFloor.vy, 0);

  const offFloor = body(yMin, 0);
  stepVertical(offFloor, true, tuning.fixedDt);
  assert.ok(offFloor.y > yMin);
  assert.ok(offFloor.vy > 0);

  const intoCeiling = body(yMax - 0.001, tuning.maxRiseSpeed);
  stepVertical(intoCeiling, true, tuning.fixedDt);
  assert.equal(intoCeiling.y, yMax);
  assert.equal(intoCeiling.vy, 0);

  const offCeiling = body(yMax, -1);
  stepVertical(offCeiling, false, tuning.fixedDt);
  assert.ok(offCeiling.y < yMax);
  assert.ok(offCeiling.vy < 0);
});

test('the same held arc at 30, 60 and 144 fps', () => {
  function arc(frameDt: number): number {
    const player = body();
    let acc = 0;
    const frames = Math.round(2 / frameDt);
    for (let i = 0; i < frames; i++) {
      acc = consumeAccumulator(
        acc,
        frameDt,
        tuning.fixedDt,
        tuning.maxAccumulator,
        (dt) => {
          stepVertical(player, true, dt);
          return true;
        },
      );
    }
    return player.y;
  }

  const y30 = arc(1 / 30);
  const y60 = arc(1 / 60);
  const y144 = arc(1 / 144);
  assert.ok(Math.abs(y30 - y60) < 1e-6);
  assert.ok(Math.abs(y60 - y144) < 1e-4);
});

test('a near miss outside the 80% hitbox does not hit', () => {
  const scale = tuning.hitboxScale;
  const hx = tuning.barWidth * scale * 0.5;
  const hy = tuning.barHeight * scale * 0.5;
  const hz = tuning.barDepth * scale * 0.5;
  const barY = 4;
  const barZ = 20;
  const hit = (z: number) =>
    verticalCapsuleHitsAabb(
      0,
      barY,
      z,
      tuning.playerRadius,
      tuning.playerHeight,
      -hx,
      barY - hy,
      barZ - hz,
      hx,
      barY + hy,
      barZ + hz,
    );

  assert.equal(hit(barZ), true);
  assert.equal(hit(barZ + hz + tuning.playerRadius - 0.02), true);
  assert.equal(hit(barZ + hz + tuning.playerRadius + 0.02), false);
});
