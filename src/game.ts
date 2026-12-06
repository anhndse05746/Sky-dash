import type { PerspectiveCamera, Scene } from 'three';
import { createChaseCamera } from './camera';
import { tuning } from './config/tuning';
import { createHazards } from './hazards';
import { consumeEdges, input } from './input';
import { consumeAccumulator } from './physics';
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
  let alpha = 1;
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

  function reset(next: Phase): void {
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
    alpha = 1;
    paused = false;
    phase = next;
    track.reset();
    track.update(player.z, origin);
    hazards.reset(runSeed);
    hazards.update(player.z, horizon());
    chase.snap(player.y, player.z);
    syncUi();
  }

  function horizon(): number {
    return player.z + (tuning.chunksAhead + 1) * tuning.chunkLength;
  }

  function rebase(): void {
    const delta = tuning.originStep;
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

    speed += tuning.speedAccel * dt;
    if (speed > tuning.maxSpeed) {
      speed = tuning.maxSpeed;
    }
    const moved = speed * dt;
    player.z += moved;
    distance += moved;

    if (player.z >= tuning.originStep) {
      rebase();
    }

    track.update(player.z, origin);
    hazards.update(player.z, horizon());

    const hitZ = hazards.hits(0, player.y, player.z);
    if (hitZ !== null) {
      // Park the capsule against the near face so it doesn't sit inside the bar.
      const front = hitZ - tuning.barDepth * 0.5 - tuning.playerRadius;
      if (player.prevZ <= front && player.z > front) {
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

  reset('title');

  return {
    tick(frameDt: number): void {
      if (input.hidden && phase === 'running') {
        paused = true;
        accumulator = 0;
      }
      if (phase === 'dead' && input.restart) {
        reset('running');
      }
      if (phase === 'title' && input.fly) {
        phase = 'running';
      }
      if (phase === 'running' && input.pause) {
        paused = !paused;
        accumulator = 0;
      }

      if (phase === 'running' && !paused) {
        accumulator = consumeAccumulator(
          accumulator,
          frameDt,
          tuning.fixedDt,
          tuning.maxAccumulator,
          step,
        );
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
      chase.update(drawY, drawZ, frameDt);
      syncUi();
      consumeEdges();
    },
  };
}
