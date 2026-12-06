/**
 * Designer knobs for the M1 greybox. Gameplay reads this file only.
 * Distances are metres, acceleration is m/s², speed is m/s, angles are radians.
 */
export const tuning = {
  // Hold to rise, release to fall (#1).
  gravity: 30,
  thrust: 48,
  maxRiseSpeed: 9,
  maxFallSpeed: 14,
  floorY: 0,
  ceilingY: 8,
  fixedDt: 1 / 120,
  maxFrameDt: 0.1,

  // Capsule collider (#4). Height is the full capsule, including both caps.
  playerRadius: 0.4,
  playerHeight: 1.6,
  playerTilt: 0.45,
  runBob: 0.045,
  runBobFrequency: 2.4,

  // Endless track (#3).
  startSpeed: 8,
  speedRamp: 0.1,
  maxSpeed: 20,
  chunkLength: 30,
  chunksAhead: 6,
  chunksBehind: 1,
  rebaseDistance: 1000,
  tunnelWidth: 8,
  wallThickness: 0.5,
  slabThickness: 0.4,
  stripeSpacing: 5,
  postSpacing: 10,

  // Chase camera (#2). Y is smoothed, then clamped so the corridor stays in frame.
  cameraOffsetX: 0,
  cameraOffsetY: 2.5,
  cameraOffsetZ: -7,
  cameraLookAhead: 6,
  cameraYSmoothRate: 8,
  cameraFov: 60,
  cameraNear: 0.1,
  cameraFar: 280,
  cameraYMin: 3,
  cameraYMax: 5,
  cameraLookYMin: 1.5,
  cameraLookYMax: 6.5,

  // Test hazard: one static bar (#4).
  hazardHitboxScale: 0.8,
  minVerticalGap: 2.5,
  minSpawnAhead: 40,
  firstHazardDistance: 72,
  hazardSpacingMin: 28,
  hazardSpacingMax: 42,
  barWidth: 7.4,
  barHeight: 1.8,
  barDepth: 1,
  hazardPool: 12,
};
