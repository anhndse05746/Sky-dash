import type { PerspectiveCamera, Scene } from 'three';
import { createChaseCamera } from './camera';
import { tuning } from './config/tuning';
import { createHazards } from './hazards';
import { consumeEdges, input } from './input';
import { createPlayer, drawPlayer, stepPlayerVertical } from './player';
import { createTrack } from './track';

type Phase = 'title' | 'running' | 'dead';
type Shown = Phase | 'paused';

function required<T extends Element>(id: string): T {
  const el = document.querySelector<T>(id);
  if (!el) {
    throw new Error(`Missing ${id}`);
  }
  return el;
}

export function createGame(scene: Scene, camera: PerspectiveCamera) {
  const player = createPlayer(scene);
  const track = createTrack(scene);
  const hazards = createHazards(scene);
  const chase = createChaseCamera(camera);

  const titleEl = required<HTMLElement>('#title');
  const resultsEl = required<HTMLElement>('#results');
  const pausedEl = required<HTMLElement>('#paused');
  const distanceEl = required<HTMLElement>('#distance');

  let phase: Phase = 'title';
  let paused = false;
  let shown: Shown = 'running';
  let accumulator = 0;
  let speed = tuning.startSpeed;
  let distance = 0;
  let origin = 0;
  let runSeed = 1;

  function syncUi(): void {
    const view: Shown = paused && phase === 'running' ? 'paused' : phase;
    if (view === shown) {
      return;
    }
    shown = view;
    titleEl.hidden = view !== 'title';
    resultsEl.hidden = view !== 'dead';
    pausedEl.hidden = view !== 'paused';
  }

  function reset(): void {
    runSeed = (runSeed + 1) | 0;
    player.y = player.yMin;
    player.z = 0;
    player.prevY = player.y;
    player.prevZ = 0;
    player.vy = 0;
    speed = tuning.startSpeed;
    distance = 0;
    origin = 0;
    accumulator = 0;
    paused = false;
    phase = 'title';
    track.reset();
    track.update(player.z, origin);
    hazards.reset(runSeed);
    hazards.update(player.z, 0);
    chase.snap(player.y, player.z);
    syncUi();
  }

  function rebase(): void {
    const delta = tuning.rebaseDistance;
    origin += delta;
    player.z -= delta;
    player.prevZ -= delta;
    hazards.shift(delta);
  }

  /** @returns false when the player died this step. */
  function step(dt: number): boolean {
    player.prevY = player.y;
    player.prevZ = player.z;

    stepPlayerVertical(player, input.fly, dt);

    speed += tuning.speedRamp * dt;
    if (speed > tuning.maxSpeed) {
      speed = tuning.maxSpeed;
    }
    const moved = speed * dt;
    player.z += moved;
    distance += moved;

    if (player.z >= tuning.rebaseDistance) {
      rebase();
    }

    track.update(player.z, origin);
    hazards.update(player.z, dt);

    const hitZ = hazards.hits(0, player.y, player.z);
    if (hitZ !== null) {
      // Park the capsule against the near face so it doesn't sit inside the bar.
      const front =
        hitZ -
        tuning.barCrossSection * tuning.hazardHitboxScale * 0.5 -
        tuning.playerRadius;
      if (player.z > front) {
        distance -= player.z - front;
        player.z = front;
      }
      player.prevY = player.y;
      player.prevZ = player.z;
      phase = 'dead';
      paused = false;
      distanceEl.textContent = `${Math.floor(distance)} m`;
      return false;
    }
    return true;
  }

  reset();

  return {
    tick(frameDt: number): void {
      if (input.toggleHitboxes) {
        hazards.toggleHitboxes();
      }
      if (phase === 'dead' && input.restart) {
        reset();
      }
      if (phase === 'title' && input.fly) {
        phase = 'running';
      }
      if (phase === 'running' && input.pause) {
        paused = !paused;
        if (paused) {
          accumulator = 0;
        }
      }

      let alpha = 1;
      if (phase === 'running' && !paused) {
        accumulator += frameDt;
        let steps = 0;
        const maxSteps = Math.ceil(tuning.maxFrameDt / tuning.fixedDt);
        while (accumulator >= tuning.fixedDt && steps < maxSteps) {
          const alive = step(tuning.fixedDt);
          accumulator -= tuning.fixedDt;
          steps += 1;
          if (!alive) {
            accumulator = 0;
            break;
          }
        }
        if (steps === maxSteps) {
          accumulator = 0;
        }
        alpha = accumulator / tuning.fixedDt;
      }

      const drawY = player.prevY + (player.y - player.prevY) * alpha;
      const drawZ = player.prevZ + (player.z - player.prevZ) * alpha;
      drawPlayer(
        player,
        drawY,
        drawZ,
        phase === 'running' && !paused,
        distance,
      );
      hazards.draw(alpha);
      chase.update(drawY, drawZ, frameDt);
      syncUi();
      consumeEdges();
    },
  };
}
