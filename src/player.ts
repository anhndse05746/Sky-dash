import {
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Object3D,
  type Scene,
} from 'three';
import { tuning } from './config/tuning';
import { input } from './input';
import {
  disposeHierarchy,
  loadNova,
  warnGreybox,
  type NovaRig,
  type Pose,
} from './models';

const cylinderLength = tuning.playerHeight - tuning.playerRadius * 2;

const FLOOR_LIFT = 0.02;
const CLIP_FADE = 0.1;
const MAX_ANIM_DT = 0.1;

export type Player = {
  mesh: Object3D;
  y: number;
  z: number;
  prevY: number;
  prevZ: number;
  vy: number;
  yMin: number;
  yMax: number;
  rig: NovaRig | null;
};

function greyboxBody(): Mesh {
  const mesh = new Mesh(
    new CapsuleGeometry(tuning.playerRadius, cylinderLength, 4, 10),
    new MeshStandardMaterial({
      color: '#ff7a18',
      roughness: 0.42,
      metalness: 0.08,
      emissive: '#ff7a18',
      emissiveIntensity: 0.12,
    }),
  );
  const visor = new Mesh(
    new SphereGeometry(0.15, 10, 8),
    new MeshStandardMaterial({ color: '#2a160e', roughness: 0.4 }),
  );
  visor.position.set(0, 0.28, tuning.playerRadius * 0.72);
  mesh.add(visor);
  return mesh;
}

export function createPlayer(scene: Scene): Player {
  const mesh = new Group();
  const body = greyboxBody();
  mesh.add(body);

  const yMin = tuning.floorY + tuning.playerHeight * 0.5;
  const yMax = tuning.ceilingY - tuning.playerHeight * 0.5;
  mesh.position.set(0, yMin, 0);
  scene.add(mesh);

  const player: Player = {
    mesh,
    y: yMin,
    z: 0,
    prevY: yMin,
    prevZ: 0,
    vy: 0,
    yMin,
    yMax,
    rig: null,
  };

  void loadNova()
    .then((rig) => {
      mesh.remove(body);
      disposeHierarchy(body);
      mesh.add(rig.object);
      player.rig = rig;
    })
    .catch((error: unknown) => {
      warnGreybox('nova', error);
    });

  return player;
}

/** Semi-implicit Euler. Thrust is an upward accel, so held net accel is thrust − gravity. */
export function stepPlayerVertical(
  player: Player,
  fly: boolean,
  dt: number,
): void {
  const accel = fly ? tuning.thrust - tuning.gravity : -tuning.gravity;
  player.vy += accel * dt;
  if (player.vy > tuning.maxRiseSpeed) {
    player.vy = tuning.maxRiseSpeed;
  } else if (player.vy < -tuning.maxFallSpeed) {
    player.vy = -tuning.maxFallSpeed;
  }
  player.y += player.vy * dt;
  if (player.y < player.yMin) {
    player.y = player.yMin;
    if (player.vy < 0) {
      player.vy = 0;
    }
  } else if (player.y > player.yMax) {
    player.y = player.yMax;
    if (player.vy > 0) {
      player.vy = 0;
    }
  }
}

function animDt(rig: NovaRig): number {
  const now = performance.now();
  const dt =
    rig.lastMs === 0 ? 0 : Math.min((now - rig.lastMs) / 1000, MAX_ANIM_DT);
  rig.lastMs = now;
  return dt;
}

function fadeTo(rig: NovaRig, next: Pose): void {
  if (next === rig.pose) {
    return;
  }
  if (rig.from && rig.from !== next) {
    rig.actions[rig.from].stop();
  }
  const prev = rig.pose;
  const incoming = rig.actions[next];
  incoming.reset().play();
  incoming.setEffectiveWeight(0);
  const outgoing = rig.actions[prev];
  outgoing.setEffectiveWeight(1);
  if (!outgoing.isRunning()) {
    outgoing.play();
  }
  rig.from = prev;
  rig.pose = next;
  rig.fade = CLIP_FADE;
}

function stepFade(rig: NovaRig, dt: number): void {
  if (!rig.from) {
    return;
  }
  rig.fade -= dt;
  const t = rig.fade > 0 ? 1 - rig.fade / CLIP_FADE : 1;
  rig.actions[rig.from].setEffectiveWeight(1 - t);
  rig.actions[rig.pose].setEffectiveWeight(t);
  if (t === 1) {
    rig.actions[rig.from].stop();
    rig.from = null;
  }
}

function poseFor(onFloor: boolean, moving: boolean): Pose {
  if (!moving) {
    return 'idle';
  }
  if (onFloor && !input.fly) {
    return 'run';
  }
  return input.fly ? 'fly' : 'fall';
}

export function drawPlayer(
  player: Player,
  y: number,
  z: number,
  moving: boolean,
  distance: number,
): void {
  const onFloor = player.y <= player.yMin + 1e-4;
  const rig = player.rig;
  // The capsule has no clip, so it bobs and pitches. Nova's clips do that.
  const bob =
    !rig && moving && onFloor
      ? (1 - Math.cos(distance * tuning.runBobFrequency)) * 0.5 * tuning.runBob
      : 0;
  // Keep the soles off the floor so they do not z-fight the chunk.
  player.mesh.position.set(0, y + bob + FLOOR_LIFT, z);
  if (rig) {
    player.mesh.rotation.x = 0;
    const dt = animDt(rig);
    if (moving || distance === 0) {
      fadeTo(rig, poseFor(onFloor, moving));
      stepFade(rig, dt);
      rig.mixer.update(dt);
    }
    return;
  }
  const tilt =
    player.vy > 0
      ? player.vy / tuning.maxRiseSpeed
      : player.vy / tuning.maxFallSpeed;
  player.mesh.rotation.x = -tilt * tuning.playerTilt;
}
