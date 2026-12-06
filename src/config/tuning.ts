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
  maxAccumulator: 0.25,

  // Capsule collider (#4). Height is the full capsule, including both caps.
  playerRadius: 0.4,
  playerHeight: 1.6,
  playerTilt: 0.45,
  runBob: 0.045,
  runBobFrequency: 2.4,

  // Endless track (#3).
  startSpeed: 8,
  speedAccel: 0.1,
  maxSpeed: 20,
  chunkLength: 30,
  chunksAhead: 6,
  chunksBehind: 1,
  originStep: 1000,
  tunnelWidth: 8,
  wallThickness: 0.5,
  slabThickness: 0.4,
  stripeSpacing: 5,
  postSpacing: 10,

  // Chase camera. Values are GDD §6 / §17. Look-at Y is the player's Y.
  camOffsetX: 0,
  camOffsetY: 2.5,
  camOffsetZ: -10,
  camLookAhead: 6,
  camYSmooth: 8,
  fov: 60,
  cameraNear: 0.1,
  cameraFar: 280,
  camYMin: 2.5,
  camYMax: 5.5,

  // Test hazard: one static bar (#4).
  hitboxScale: 0.8,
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
