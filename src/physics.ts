import { tuning } from './config/tuning';

export type VerticalBody = {
  y: number;
  vy: number;
  yMin: number;
  yMax: number;
};

/** Semi-implicit Euler. Thrust is an upward accel, so held net accel is thrust − gravity. */
export function stepVertical(
  body: VerticalBody,
  fly: boolean,
  dt: number,
): void {
  const accel = fly ? tuning.thrust - tuning.gravity : -tuning.gravity;
  body.vy += accel * dt;
  if (body.vy > tuning.maxRiseSpeed) {
    body.vy = tuning.maxRiseSpeed;
  } else if (body.vy < -tuning.maxFallSpeed) {
    body.vy = -tuning.maxFallSpeed;
  }
  body.y += body.vy * dt;
  if (body.y < body.yMin) {
    body.y = body.yMin;
    if (body.vy < 0) {
      body.vy = 0;
    }
  } else if (body.y > body.yMax) {
    body.y = body.yMax;
    if (body.vy > 0) {
      body.vy = 0;
    }
  }
}

/**
 * One spiral guard: clamp the accumulated time, then run whole steps.
 * `step` returns false when the run ends; the leftover time is dropped.
 */
export function consumeAccumulator(
  accumulator: number,
  frameDt: number,
  fixedDt: number,
  maxAccumulator: number,
  step: (dt: number) => boolean,
): number {
  let acc = Math.min(accumulator + frameDt, maxAccumulator);
  while (acc >= fixedDt) {
    const alive = step(fixedDt);
    acc -= fixedDt;
    if (!alive) {
      return 0;
    }
  }
  return acc;
}
