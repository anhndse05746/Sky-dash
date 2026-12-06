import { Vector3, type PerspectiveCamera } from 'three';
import { tuning } from './config/tuning';

const lookTarget = new Vector3();

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createChaseCamera(camera: PerspectiveCamera) {
  let y = tuning.cameraYMin;

  function place(playerY: number, playerZ: number): void {
    camera.position.set(
      tuning.cameraOffsetX,
      y,
      playerZ + tuning.cameraOffsetZ,
    );
    lookTarget.set(
      0,
      clamp(playerY, tuning.cameraLookYMin, tuning.cameraLookYMax),
      playerZ + tuning.cameraLookAhead,
    );
    camera.lookAt(lookTarget);
  }

  return {
    snap(playerY: number, playerZ: number): void {
      y = clamp(
        playerY + tuning.cameraOffsetY,
        tuning.cameraYMin,
        tuning.cameraYMax,
      );
      place(playerY, playerZ);
    },
    update(playerY: number, playerZ: number, dt: number): void {
      const target = clamp(
        playerY + tuning.cameraOffsetY,
        tuning.cameraYMin,
        tuning.cameraYMax,
      );
      const blend = 1 - Math.exp(-tuning.cameraYSmoothRate * dt);
      y += (target - y) * blend;
      place(playerY, playerZ);
    },
  };
}
