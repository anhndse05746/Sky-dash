import {
  CapsuleGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Scene,
} from 'three';
import { tuning } from './config/tuning';

const cylinderLength = tuning.playerHeight - tuning.playerRadius * 2;

export type Player = {
  mesh: Mesh;
  y: number;
  z: number;
  prevY: number;
  prevZ: number;
  vy: number;
  yMin: number;
  yMax: number;
};

export function createPlayer(scene: Scene): Player {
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

  const yMin = tuning.floorY + tuning.playerHeight * 0.5;
  const yMax = tuning.ceilingY - tuning.playerHeight * 0.5;
  mesh.position.set(0, yMin, 0);
  scene.add(mesh);

  return { mesh, y: yMin, z: 0, prevY: yMin, prevZ: 0, vy: 0, yMin, yMax };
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

export function drawPlayer(
  player: Player,
  y: number,
  z: number,
  moving: boolean,
  distance: number,
): void {
  const onFloor = player.y <= player.yMin + 1e-4;
  const bob =
    moving && onFloor
      ? (1 - Math.cos(distance * tuning.runBobFrequency)) * 0.5 * tuning.runBob
      : 0;
  // Keep the contact point off the floor plane so the capsule does not z-fight.
  player.mesh.position.set(0, y + bob + 0.02, z);
  const tilt =
    player.vy > 0
      ? player.vy / tuning.maxRiseSpeed
      : player.vy / tuning.maxFallSpeed;
  player.mesh.rotation.x = -tilt * tuning.playerTilt;
}
