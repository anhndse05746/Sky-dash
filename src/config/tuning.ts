/**
 * Designer knobs. Gameplay reads this file only.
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

  // Beam Gate (#10). Hitbox is `hazardHitboxScale` of the mesh, about the center.
  hazardHitboxScale: 0.8,
  minSpawnAhead: 40,
  barCrossSection: 0.5,
  beamLengthMin: 3,
  beamLengthMax: 6,
  fairGap: 2.5,
  beamRollAttempts: 16,
  // Room for #14 to drop more than one gate in a 30 m chunk.
  gatesPerChunk: 3,
  tutorialGateA: 55,
  tutorialGateALength: 5,
  tutorialGateAY: 4,
  tutorialGateAAngle: 0,
  tutorialGateB: 120,
  tutorialGateBLength: 4.5,
  tutorialGateBY: 6.6,
  tutorialGateBAngle: Math.PI / 2,

  // Difficulty curve (#14). The tutorial ends where the scheduler starts.
  // spacing(d) = spacingStart - (spacingStart - spacingEnd) * min(d, spacingEndDistance) / spacingEndDistance
  spinnerUnlock: 150,
  seekerUnlock: 600,
  spacingStart: 25,
  spacingEnd: 12,
  spacingEndDistance: 2000,
  weightBeamPre600: 0.5,
  weightSpinnerPre600: 0.5,
  weightBeamAfter600: 0.4,
  weightSpinnerAfter600: 0.35,
  weightSeekerAfter600: 0.25,
  // Subtracted from (center gap − barCrossSection) / speed. Seconds.
  reachTimeMargin: 0.05,
};
