import {
  BoxGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  type Scene,
} from 'three';
import { assets } from './config/assets';
import { tuning } from './config/tuning';
import { verticalCapsuleHitsAabb } from './collision';
import { setScaledBox } from './instances';
import {
  litMaterial,
  loadBaked,
  makeInstances,
  neonMaterial,
  warnGreybox,
} from './models';

type Hazard = {
  active: boolean;
  y: number;
  z: number;
};

function barCenterY(random: () => number): number {
  const half = tuning.barHeight * 0.5;
  const minY = tuning.floorY + half;
  const maxY = tuning.ceilingY - half;
  let y = minY + random() * (maxY - minY);
  const gapBelow = y - half - tuning.floorY;
  const gapAbove = tuning.ceilingY - (y + half);
  if (gapBelow < tuning.minVerticalGap && gapAbove < tuning.minVerticalGap) {
    y =
      gapAbove >= gapBelow
        ? tuning.ceilingY - tuning.minVerticalGap - half
        : tuning.floorY + tuning.minVerticalGap + half;
    if (y < minY) {
      y = minY;
    } else if (y > maxY) {
      y = maxY;
    }
  }
  return y;
}

export function createHazards(scene: Scene) {
  const mesh = new InstancedMesh(
    new BoxGeometry(1, 1, 1),
    new MeshStandardMaterial({
      color: '#ff3344',
      roughness: 0.48,
      metalness: 0.04,
      emissive: '#ff3344',
      emissiveIntensity: 0.18,
    }),
    tuning.hazardPool,
  );
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);

  let gateLit: InstancedMesh | null = null;
  let gateNeon: InstancedMesh | null = null;

  const pool: Hazard[] = [];
  for (let i = 0; i < tuning.hazardPool; i++) {
    pool.push({ active: false, y: 0, z: 0 });
  }

  let nextZ = tuning.minSpawnAhead;
  let rngState = 1;

  function random(): number {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function touch(): void {
    if (gateLit && gateNeon) {
      gateLit.instanceMatrix.needsUpdate = true;
      gateNeon.instanceMatrix.needsUpdate = true;
      return;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function writeOne(index: number): void {
    const hazard = pool[index];
    if (gateLit && gateNeon) {
      if (!hazard.active) {
        setScaledBox(gateLit, index, 0, -40, 0, 0.01, 0.01, 0.01);
        setScaledBox(gateNeon, index, 0, -40, 0, 0.01, 0.01, 0.01);
        return;
      }
      // Length and section are baked into the geometry. Place the root.
      setScaledBox(gateLit, index, 0, hazard.y, hazard.z, 1, 1, 1);
      setScaledBox(gateNeon, index, 0, hazard.y, hazard.z, 1, 1, 1);
      return;
    }
    if (!hazard.active) {
      setScaledBox(mesh, index, 0, -40, 0, 0.01, 0.01, 0.01);
      return;
    }
    setScaledBox(
      mesh,
      index,
      0,
      hazard.y,
      hazard.z,
      tuning.barWidth,
      tuning.barHeight,
      tuning.barDepth,
    );
  }

  function writeAll(): void {
    for (let i = 0; i < pool.length; i++) {
      writeOne(i);
    }
    touch();
  }

  function spawn(index: number): void {
    const hazard = pool[index];
    hazard.active = true;
    hazard.y = barCenterY(random);
    hazard.z = nextZ;
    const span = tuning.hazardSpacingMax - tuning.hazardSpacingMin;
    nextZ += tuning.hazardSpacingMin + random() * span;
    writeOne(index);
    touch();
  }

  function fill(horizon: number): void {
    if (nextZ >= horizon) {
      return;
    }
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].active) {
        continue;
      }
      spawn(i);
      if (nextZ >= horizon) {
        return;
      }
    }
  }

  const gateFit = new Matrix4().makeScale(
    assets.gate.scaleX,
    assets.gate.scaleY,
    assets.gate.scaleZ,
  );
  void loadBaked(assets.gate.file, assets.gate.morph, gateFit)
    .then((baked) => {
      gateLit = makeInstances(baked.lit, litMaterial, tuning.hazardPool);
      gateNeon = makeInstances(baked.neon, neonMaterial, tuning.hazardPool);
      writeAll();
      scene.add(gateLit, gateNeon);
      scene.remove(mesh);
      mesh.geometry.dispose();
      const material = mesh.material;
      if (!Array.isArray(material)) {
        material.dispose();
      }
    })
    .catch((error: unknown) => {
      warnGreybox('beam_gate', error);
    });

  return {
    reset(seed: number): void {
      // Adjacent seeds of a raw counter stay correlated for the first sample.
      let mixed = seed | 0;
      mixed = Math.imul(mixed ^ (mixed >>> 16), 0x7feb352d);
      mixed = Math.imul(mixed ^ (mixed >>> 15), 0x846ca68b);
      rngState = mixed ^ (mixed >>> 16) || 1;
      nextZ = tuning.firstHazardDistance + tuning.barDepth * 0.5;
      for (let i = 0; i < pool.length; i++) {
        pool[i].active = false;
      }
      writeAll();
    },
    update(playerZ: number, horizon: number): void {
      const behind = playerZ + tuning.cameraOffsetZ - tuning.chunkLength;
      let recycled = false;
      for (let i = 0; i < pool.length; i++) {
        const hazard = pool[i];
        if (hazard.active && hazard.z < behind) {
          hazard.active = false;
          recycled = true;
        }
      }
      if (recycled) {
        writeAll();
      }
      const earliest = playerZ + tuning.minSpawnAhead + tuning.barDepth * 0.5;
      if (nextZ < earliest) {
        nextZ = earliest;
      }
      fill(horizon);
    },
    shift(delta: number): void {
      nextZ -= delta;
      for (let i = 0; i < pool.length; i++) {
        pool[i].z -= delta;
      }
      writeAll();
    },
    /** Bar center z when the capsule overlaps that bar's hitbox, otherwise null. */
    hits(x: number, y: number, z: number): number | null {
      const scale = tuning.hazardHitboxScale;
      const hx = tuning.barWidth * scale * 0.5;
      const hy = tuning.barHeight * scale * 0.5;
      const hz = tuning.barDepth * scale * 0.5;
      for (let i = 0; i < pool.length; i++) {
        const hazard = pool[i];
        if (!hazard.active) {
          continue;
        }
        if (
          verticalCapsuleHitsAabb(
            x,
            y,
            z,
            tuning.playerRadius,
            tuning.playerHeight,
            -hx,
            hazard.y - hy,
            hazard.z - hz,
            hx,
            hazard.y + hy,
            hazard.z + hz,
          )
        ) {
          return hazard.z;
        }
      }
      return null;
    },
  };
}
