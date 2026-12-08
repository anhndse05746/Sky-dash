import {
  BoxGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Scene,
} from 'three';
import {
  acceptBeamPose,
  applyBeamVariant,
  assertBeamFairGapSpec,
  chunkSeed,
  createBeamGate,
  driveBeamGate,
  placeBeamGate,
  planChunkBeams,
  type BeamGate,
  type BeamPlanConfig,
  type PlannedBeam,
  type RngState,
} from './beam';
import { verticalCapsuleHitsOrientedBox } from './collision';
import { tuning } from './config/tuning';
import { setOrientedBox } from './instances';
import {
  createScheduleCursor,
  createScheduledGroup,
  hazardStream,
  readRegistry,
  registerHazard,
  resetScheduleCursor,
  STREAM_POSE,
  takeGroups,
  validateScheduledGroup,
  writePoseBand,
  type ScheduledGroup,
  type YBand,
} from './scheduler';

// Beam Gate is the only mesh so far. Spinner and Seeker stay unregistered
// until those hazards exist; the scheduler then skips their lone spawns.
registerHazard('beam');

const CHUNK_COUNT = tuning.chunksBehind + 1 + tuning.chunksAhead;
const POOL = CHUNK_COUNT * tuning.gatesPerChunk;
const EMPTY = -1000001;

function assertTutorial(
  name: string,
  y: number,
  length: number,
  angle: number,
): void {
  const legal = acceptBeamPose(
    0,
    y,
    length * tuning.hazardHitboxScale,
    tuning.barCrossSection * tuning.hazardHitboxScale,
    angle,
    tuning.floorY,
    tuning.ceilingY,
    tuning.fairGap,
  );
  if (!legal) {
    throw new Error(`${name} fails the fair-gap rule`);
  }
}

function lerpAngle(from: number, to: number, t: number): number {
  let delta = to - from;
  if (delta > Math.PI) {
    delta -= Math.PI * 2;
  } else if (delta < -Math.PI) {
    delta += Math.PI * 2;
  }
  return from + delta * t;
}

export function createHazards(scene: Scene) {
  assertBeamFairGapSpec(
    tuning.barCrossSection * tuning.hazardHitboxScale,
    tuning.fairGap,
    tuning.floorY,
    tuning.ceilingY,
  );
  assertTutorial(
    'tutorial gate A',
    tuning.tutorialGateAY,
    tuning.tutorialGateALength,
    tuning.tutorialGateAAngle,
  );
  assertTutorial(
    'tutorial gate B',
    tuning.tutorialGateBY,
    tuning.tutorialGateBLength,
    tuning.tutorialGateBAngle,
  );
  if (tuning.tutorialGateAAngle === tuning.tutorialGateBAngle) {
    throw new Error('tutorial gates need different orientations');
  }
  if (!(tuning.spacingEnd > 0)) {
    throw new Error('spacingEnd must be positive');
  }
  if (
    Math.ceil(tuning.chunkLength / tuning.spacingEnd) > tuning.gatesPerChunk
  ) {
    throw new Error('gatesPerChunk cannot hold the spacing floor');
  }

  const visual = new MeshStandardMaterial({
    color: '#ff2ee6',
    roughness: 0.42,
    metalness: 0.05,
    emissive: '#ff2ee6',
    emissiveIntensity: 0.45,
  });
  const hitMaterial = new MeshBasicMaterial({
    color: '#5dfff8',
    wireframe: true,
  });
  hitMaterial.polygonOffset = true;
  hitMaterial.polygonOffsetFactor = -4;
  hitMaterial.polygonOffsetUnits = -4;

  const geometry = new BoxGeometry(1, 1, 1);
  const mesh = new InstancedMesh(geometry, visual, POOL);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  const hitMesh = new InstancedMesh(geometry, hitMaterial, POOL);
  hitMesh.instanceMatrix.setUsage(DynamicDrawUsage);
  hitMesh.frustumCulled = false;
  hitMesh.visible = false;
  hitMesh.renderOrder = 2;
  scene.add(mesh, hitMesh);

  const pool: BeamGate[] = [];
  for (let i = 0; i < POOL; i++) {
    pool.push(createBeamGate());
  }
  const scratch: PlannedBeam[] = [];
  for (let i = 0; i < tuning.gatesPerChunk; i++) {
    scratch.push({ x: 0, y: 0, z: 0, angle: 0, length: 0 });
  }
  const schedule = createScheduleCursor();
  const groups: ScheduledGroup[] = [];
  for (let i = 0; i < tuning.gatesPerChunk; i++) {
    groups.push(createScheduledGroup());
  }
  const prevBand: YBand = { y0: 0, y1: 0 };
  const nextBand: YBand = { y0: 0, y1: 0 };
  let prevZ = 0;
  let hasPrev = false;
  const planConfig: BeamPlanConfig = {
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

  const slotChunk = new Int32Array(CHUNK_COUNT);
  const rng: RngState = { s: 1 };
  let runSeed = 1;
  let origin = 0;
  let baseIndex = 0;
  let windowDirty = true;
  let meshDirty = true;
  let moving = false;
  let showHitboxes = false;

  function slotOf(chunkIndex: number): number {
    const wrapped = chunkIndex % CHUNK_COUNT;
    return wrapped < 0 ? wrapped + CHUNK_COUNT : wrapped;
  }

  function clearChunk(chunkIndex: number): void {
    for (let i = 0; i < POOL; i++) {
      if (pool[i].chunkIndex === chunkIndex) {
        pool[i].active = false;
      }
    }
  }

  function acquire(): BeamGate | null {
    for (let i = 0; i < POOL; i++) {
      if (!pool[i].active) {
        return pool[i];
      }
    }
    return null;
  }

  function remember(
    x: number,
    y: number,
    z: number,
    angle: number,
    length: number,
  ): void {
    if (!writePoseBand(x, y, angle, length, planConfig, prevBand)) {
      return;
    }
    prevZ = z;
    hasPrev = true;
  }

  function spawnBeam(group: ScheduledGroup, chunkIndex: number): void {
    const pose = scratch[0];
    rng.s = hazardStream(runSeed, group.index, STREAM_POSE);
    validateScheduledGroup(
      group,
      rng,
      planConfig,
      hasPrev ? prevBand : null,
      prevZ,
      pose,
      nextBand,
    );
    const gate = acquire();
    if (!gate) {
      return;
    }
    placeBeamGate(
      gate,
      chunkIndex,
      pose.x,
      pose.y,
      pose.z - origin,
      pose.angle,
      pose.length,
    );
    applyBeamVariant(gate, rng, group.variant, group.phase);
    prevBand.y0 = nextBand.y0;
    prevBand.y1 = nextBand.y1;
    prevZ = pose.z;
    hasPrev = true;
  }

  function fillChunk(chunkIndex: number): void {
    const start = chunkIndex * tuning.chunkLength;
    const end = start + tuning.chunkLength;
    // New chunks sit `chunksAhead` in front of Nova, past minSpawnAhead.
    rng.s = chunkSeed(runSeed, chunkIndex);
    const tutorials = planChunkBeams(chunkIndex, planConfig, scratch);
    for (let i = 0; i < tutorials; i++) {
      const pose = scratch[i];
      const gate = acquire();
      if (!gate) {
        return;
      }
      placeBeamGate(
        gate,
        chunkIndex,
        pose.x,
        pose.y,
        pose.z - origin,
        pose.angle,
        pose.length,
      );
      applyBeamVariant(gate, rng);
      remember(pose.x, pose.y, pose.z, pose.angle, pose.length);
    }
    const scheduled = takeGroups(
      schedule,
      start,
      end,
      runSeed,
      readRegistry(),
      groups,
    );
    for (let i = 0; i < scheduled; i++) {
      const group = groups[i];
      // Spinner and Seeker have no mesh yet. They are not registered, so
      // takeGroups does not emit them. Add a branch when one registers.
      if (group.kind === 'beam') {
        spawnBeam(group, chunkIndex);
      }
    }
  }

  function rebuild(): void {
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunkIndex = baseIndex + i;
      const slot = slotOf(chunkIndex);
      if (slotChunk[slot] === chunkIndex) {
        continue;
      }
      const previous = slotChunk[slot];
      slotChunk[slot] = chunkIndex;
      if (previous !== EMPTY) {
        clearChunk(previous);
      }
      fillChunk(chunkIndex);
    }
    meshDirty = true;
  }

  function hide(index: number): void {
    setOrientedBox(mesh, index, 0, -40, 0, 0.01, 0.01, 0.01, 0);
    setOrientedBox(hitMesh, index, 0, -40, 0, 0.01, 0.01, 0.01, 0);
  }

  return {
    reset(seed: number): void {
      runSeed = seed | 0 || 1;
      origin = 0;
      hasPrev = false;
      resetScheduleCursor(schedule);
      windowDirty = true;
      moving = false;
      for (let i = 0; i < POOL; i++) {
        pool[i].active = false;
      }
      for (let i = 0; i < CHUNK_COUNT; i++) {
        slotChunk[i] = EMPTY;
      }
    },
    /** Fixed step. Advances each gate, then recycles chunk slots that fell behind. */
    update(playerZ: number, dt: number): void {
      const needed =
        Math.floor((playerZ + origin) / tuning.chunkLength) -
        tuning.chunksBehind;
      if (windowDirty || needed !== baseIndex) {
        baseIndex = needed;
        windowDirty = false;
        rebuild();
      }
      moving = false;
      for (let i = 0; i < POOL; i++) {
        const gate = pool[i];
        if (!gate.active) {
          continue;
        }
        gate.prevX = gate.x;
        gate.prevY = gate.y;
        gate.prevZ = gate.z;
        gate.prevAngle = gate.angle;
        gate.time += dt;
        if (driveBeamGate(gate)) {
          moving = true;
        }
      }
    },
    shift(delta: number): void {
      origin += delta;
      for (let i = 0; i < POOL; i++) {
        const gate = pool[i];
        gate.z0 -= delta;
        gate.z -= delta;
        gate.prevZ -= delta;
      }
      meshDirty = true;
    },
    /** Interpolated poses. Skips the upload while every live gate is static. */
    draw(alpha: number): void {
      if (!meshDirty && !moving) {
        return;
      }
      const cross = tuning.barCrossSection;
      const scale = tuning.hazardHitboxScale;
      for (let i = 0; i < POOL; i++) {
        const gate = pool[i];
        if (!gate.active) {
          hide(i);
          continue;
        }
        const x = gate.prevX + (gate.x - gate.prevX) * alpha;
        const y = gate.prevY + (gate.y - gate.prevY) * alpha;
        const z = gate.prevZ + (gate.z - gate.prevZ) * alpha;
        const angle = lerpAngle(gate.prevAngle, gate.angle, alpha);
        setOrientedBox(mesh, i, x, y, z, gate.length, cross, cross, angle);
        setOrientedBox(
          hitMesh,
          i,
          x,
          y,
          z,
          gate.length * scale,
          cross * scale,
          cross * scale,
          angle,
        );
      }
      mesh.instanceMatrix.needsUpdate = true;
      hitMesh.instanceMatrix.needsUpdate = true;
      meshDirty = false;
    },
    toggleHitboxes(): void {
      showHitboxes = !showHitboxes;
      hitMesh.visible = showHitboxes;
      visual.transparent = showHitboxes;
      visual.opacity = showHitboxes ? 0.38 : 1;
      visual.depthWrite = !showHitboxes;
      visual.needsUpdate = true;
    },
    /** Driven-pose center z when the capsule touches that gate, else null. */
    hits(x: number, y: number, z: number): number | null {
      const halfCross = tuning.barCrossSection * tuning.hazardHitboxScale * 0.5;
      for (let i = 0; i < POOL; i++) {
        const gate = pool[i];
        if (!gate.active) {
          continue;
        }
        if (
          verticalCapsuleHitsOrientedBox(
            x,
            y,
            z,
            tuning.playerRadius,
            tuning.playerHeight,
            gate.x,
            gate.y,
            gate.z,
            gate.angle,
            gate.length * tuning.hazardHitboxScale * 0.5,
            halfCross,
          )
        ) {
          return gate.z;
        }
      }
      return null;
    },
  };
}
