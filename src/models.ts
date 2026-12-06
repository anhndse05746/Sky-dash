import {
  AnimationMixer,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type AnimationAction,
  type InterleavedBufferAttribute,
  type Material,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assets } from './config/assets';

/** Shared replacements for the `sd_lit` / `sd_neon` materials in every GLB. */
export const litMaterial = new MeshLambertMaterial({ vertexColors: true });
export const neonMaterial = new MeshBasicMaterial({ vertexColors: true });

const warned = new Set<string>();

export function warnGreybox(name: string, error: unknown): void {
  if (warned.has(name)) {
    return;
  }
  warned.add(name);
  console.warn(`Sky Dash: kept the greybox mesh for ${name}.`, error);
}

export type Pose = 'idle' | 'run' | 'fly' | 'fall';

export type NovaRig = {
  object: Object3D;
  mixer: AnimationMixer;
  actions: Record<Pose, AnimationAction>;
  pose: Pose;
  from: Pose | null;
  fade: number;
  lastMs: number;
};

export type BakedPair = {
  lit: BufferGeometry;
  neon: BufferGeometry;
};

const POSES: readonly Pose[] = ['idle', 'run', 'fly', 'fall'];

function modelUrl(file: string): string {
  return `${import.meta.env.BASE_URL}${file}`;
}

function gltfLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

function firstMaterial(material: Material | Material[]): Material {
  return Array.isArray(material) ? material[0] : material;
}

function disposeMaterial(material: Material | Material[]): void {
  if (Array.isArray(material)) {
    for (const item of material) {
      if (item !== litMaterial && item !== neonMaterial) {
        item.dispose();
      }
    }
    return;
  }
  if (material !== litMaterial && material !== neonMaterial) {
    material.dispose();
  }
}

/** Drop a greybox hierarchy. Shared art materials are left alone. */
export function disposeHierarchy(root: Object3D): void {
  const geometries = new Set<BufferGeometry>();
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) {
      return;
    }
    geometries.add(obj.geometry);
    disposeMaterial(obj.material);
  });
  for (const geometry of geometries) {
    geometry.dispose();
  }
}

type AnyAttribute = BufferAttribute | InterleavedBufferAttribute;

/** Quantized glTF accessors stay normalised. Writing metres back into them overflows. */
function denormalize(attribute: AnyAttribute): AnyAttribute {
  if (!attribute.normalized) {
    return attribute;
  }
  const array = new Float32Array(attribute.count * attribute.itemSize);
  for (let i = 0; i < attribute.count; i++) {
    for (let k = 0; k < attribute.itemSize; k++) {
      array[i * attribute.itemSize + k] = attribute.getComponent(i, k);
    }
  }
  return new Float32BufferAttribute(array, attribute.itemSize);
}

function denormalizeGeometry(geometry: BufferGeometry): void {
  for (const name of Object.keys(geometry.attributes)) {
    geometry.setAttribute(name, denormalize(geometry.getAttribute(name)));
  }
  const morphs = geometry.morphAttributes;
  for (const name of Object.keys(morphs) as (keyof typeof morphs)[]) {
    const list = morphs[name];
    if (!list) {
      continue;
    }
    morphs[name] = list.map(
      (attribute) => denormalize(attribute) as BufferAttribute,
    );
  }
}

function bakeMorph(geometry: BufferGeometry, weight: number): void {
  const morph = geometry.morphAttributes.position?.[0];
  if (morph && weight !== 0) {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(
        i,
        position.getX(i) + morph.getX(i) * weight,
        position.getY(i) + morph.getY(i) * weight,
        position.getZ(i) + morph.getZ(i) * weight,
      );
    }
    const normal = geometry.getAttribute('normal');
    const morphNormal = geometry.morphAttributes.normal?.[0];
    if (normal && morphNormal) {
      for (let i = 0; i < normal.count; i++) {
        normal.setXYZ(
          i,
          normal.getX(i) + morphNormal.getX(i) * weight,
          normal.getY(i) + morphNormal.getY(i) * weight,
          normal.getZ(i) + morphNormal.getZ(i) * weight,
        );
      }
    }
  }
  geometry.morphAttributes = {};
}

/**
 * Load one GLB and bake its primitives into identity-root space.
 * Meshopt decode scale stays on the child; it is baked here, not written
 * back onto that child. `fit` is an extra root-space scale (the beam).
 */
export async function loadBaked(
  file: string,
  morph: number,
  fit: Matrix4 | null,
): Promise<BakedPair> {
  const gltf = await gltfLoader().loadAsync(modelUrl(file));
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const invert = new Matrix4().copy(root.matrixWorld).invert();
  const toRoot = new Matrix4();
  let lit: BufferGeometry | null = null;
  let neon: BufferGeometry | null = null;

  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) {
      return;
    }
    const source = firstMaterial(obj.material);
    const geometry = obj.geometry.clone();
    denormalizeGeometry(geometry);
    bakeMorph(geometry, morph);
    toRoot.copy(invert).multiply(obj.matrixWorld);
    if (fit) {
      toRoot.premultiply(fit);
    }
    geometry.applyMatrix4(toRoot);
    if (source.name === 'sd_neon') {
      neon = geometry;
    } else {
      lit = geometry;
    }
    obj.geometry.dispose();
    disposeMaterial(obj.material);
  });

  if (!lit || !neon) {
    throw new Error(`${file} is missing an sd_lit or sd_neon primitive`);
  }
  return { lit, neon };
}

export function makeInstances(
  geometry: BufferGeometry,
  material: Material,
  count: number,
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export async function loadNova(): Promise<NovaRig> {
  const gltf = await gltfLoader().loadAsync(modelUrl(assets.nova.file));
  const object = gltf.scene;
  object.scale.setScalar(assets.nova.scale);
  object.position.set(0, assets.nova.offsetY, assets.nova.offsetZ);
  object.traverse((obj) => {
    if (!(obj instanceof Mesh)) {
      return;
    }
    const source = firstMaterial(obj.material);
    obj.material = source.name === 'sd_neon' ? neonMaterial : litMaterial;
    disposeMaterial(source);
    obj.frustumCulled = false;
  });

  const mixer = new AnimationMixer(object);
  const actions = {} as Record<Pose, AnimationAction>;
  for (const name of POSES) {
    const clip = gltf.animations.find((item) => item.name === name);
    if (!clip) {
      throw new Error(`nova.glb is missing the ${name} clip`);
    }
    const action = mixer.clipAction(clip);
    action.setEffectiveWeight(name === 'idle' ? 1 : 0);
    action.play();
    if (name !== 'idle') {
      action.stop();
    }
    actions[name] = action;
  }

  return {
    object,
    mixer,
    actions,
    pose: 'idle',
    from: null,
    fade: 0,
    lastMs: 0,
  };
}
