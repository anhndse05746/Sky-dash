import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  MeshStandardMaterial,
  type Scene,
} from 'three';
import { tuning } from './config/tuning';
import { setScaledBox } from './instances';

const CHUNK_COUNT = tuning.chunksBehind + 1 + tuning.chunksAhead;
const STRIPES_PER_CHUNK = Math.floor(tuning.chunkLength / tuning.stripeSpacing);
const POSTS_PER_SIDE = Math.floor(tuning.chunkLength / tuning.postSpacing);
const POSTS_PER_CHUNK = POSTS_PER_SIDE * 2;

const SLAB_OVERLAP = 0.04;
const STRIPE_THICK = 0.03;
const STRIPE_LIFT = 0.02;
const STRIPE_DEPTH = 0.55;
const STRIPE_INSET = 0.9;
const POST_SIZE = 0.32;
const WALL_SINK = 0.05;

function laneMaterial(color: string): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 });
}

function makeMesh(
  geometry: BoxGeometry,
  material: MeshStandardMaterial,
  count: number,
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  return mesh;
}

export function createTrack(scene: Scene) {
  const box = new BoxGeometry(1, 1, 1);
  const floors = makeMesh(box, laneMaterial('#5c6770'), CHUNK_COUNT);
  const ceilings = makeMesh(box, laneMaterial('#d5dde6'), CHUNK_COUNT);
  const walls = makeMesh(box, laneMaterial('#3e4852'), CHUNK_COUNT * 2);
  const stripeMaterial = laneMaterial('#ffffff');
  stripeMaterial.polygonOffset = true;
  stripeMaterial.polygonOffsetFactor = -2;
  stripeMaterial.polygonOffsetUnits = -2;
  const stripes = makeMesh(
    box,
    stripeMaterial,
    CHUNK_COUNT * STRIPES_PER_CHUNK * 2,
  );
  const floorStripe = new Color('#e7eef5');
  const ceilingStripe = new Color('#6d7b8a');
  const posts = makeMesh(
    box,
    laneMaterial('#2c343c'),
    CHUNK_COUNT * POSTS_PER_CHUNK,
  );

  scene.add(floors, ceilings, walls, stripes, posts);

  let baseIndex = -tuning.chunksBehind;
  let shift = 0;
  let dirty = true;

  function writeAll(): void {
    const length = tuning.chunkLength + SLAB_OVERLAP;
    const half = tuning.tunnelWidth * 0.5;
    const outer = tuning.tunnelWidth + tuning.wallThickness * 2;
    const wallX = half + tuning.wallThickness * 0.5;
    const midY = (tuning.floorY + tuning.ceilingY) * 0.5;
    const span = tuning.ceilingY - tuning.floorY;
    let stripe = 0;
    let post = 0;

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const index = baseIndex + i;
      const origin = index * tuning.chunkLength - shift;
      const centerZ = origin + tuning.chunkLength * 0.5;
      setScaledBox(
        floors,
        i,
        0,
        tuning.floorY - tuning.slabThickness * 0.5,
        centerZ,
        outer,
        tuning.slabThickness,
        length,
      );
      setScaledBox(
        ceilings,
        i,
        0,
        tuning.ceilingY + tuning.slabThickness * 0.5,
        centerZ,
        outer,
        tuning.slabThickness,
        length,
      );
      const wallHeight = span + WALL_SINK;
      const wallY = midY - WALL_SINK * 0.5;
      setScaledBox(
        walls,
        i * 2,
        -wallX,
        wallY,
        centerZ,
        tuning.wallThickness,
        wallHeight,
        length,
      );
      setScaledBox(
        walls,
        i * 2 + 1,
        wallX,
        wallY,
        centerZ,
        tuning.wallThickness,
        wallHeight,
        length,
      );

      for (let s = 0; s < STRIPES_PER_CHUNK; s++) {
        const z = origin + (s + 0.5) * tuning.stripeSpacing;
        setScaledBox(
          stripes,
          stripe,
          0,
          tuning.floorY + STRIPE_LIFT + STRIPE_THICK * 0.5,
          z,
          tuning.tunnelWidth - STRIPE_INSET * 2,
          STRIPE_THICK,
          STRIPE_DEPTH,
        );
        stripes.setColorAt(stripe, floorStripe);
        stripe += 1;
        setScaledBox(
          stripes,
          stripe,
          0,
          tuning.ceilingY - STRIPE_LIFT - STRIPE_THICK * 0.5,
          z,
          tuning.tunnelWidth - STRIPE_INSET * 2,
          STRIPE_THICK,
          STRIPE_DEPTH,
        );
        stripes.setColorAt(stripe, ceilingStripe);
        stripe += 1;
      }

      for (let p = 0; p < POSTS_PER_SIDE; p++) {
        const z = origin + (p + 0.5) * tuning.postSpacing;
        // Overlap the wall slightly so the post face is not coplanar with it.
        const postX = half - POST_SIZE * 0.35;
        setScaledBox(
          posts,
          post,
          -postX,
          wallY,
          z,
          POST_SIZE,
          wallHeight,
          POST_SIZE,
        );
        post += 1;
        setScaledBox(
          posts,
          post,
          postX,
          wallY,
          z,
          POST_SIZE,
          wallHeight,
          POST_SIZE,
        );
        post += 1;
      }
    }

    floors.instanceMatrix.needsUpdate = true;
    ceilings.instanceMatrix.needsUpdate = true;
    walls.instanceMatrix.needsUpdate = true;
    stripes.instanceMatrix.needsUpdate = true;
    if (stripes.instanceColor) {
      stripes.instanceColor.needsUpdate = true;
    }
    posts.instanceMatrix.needsUpdate = true;
  }

  return {
    /** Place the pool around the player. Rewrites matrices only when the window moves. */
    update(playerZ: number, originShift: number): void {
      const absoluteZ = playerZ + originShift;
      const needed =
        Math.floor(absoluteZ / tuning.chunkLength) - tuning.chunksBehind;
      if (!dirty && needed === baseIndex && originShift === shift) {
        return;
      }
      baseIndex = needed;
      shift = originShift;
      dirty = false;
      writeAll();
    },
    reset(): void {
      dirty = true;
    },
  };
}
