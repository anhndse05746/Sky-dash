import './style.css';
import {
  AmbientLight,
  BoxGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { FpsMeter } from './fps';

const MAX_PIXEL_RATIO = 2;

const canvas = document.querySelector<HTMLCanvasElement>('#view');
if (!canvas) {
  throw new Error('Missing #view canvas');
}

const fpsEl = document.querySelector<HTMLElement>('#fps');
if (!fpsEl) {
  throw new Error('Missing #fps overlay');
}

const renderer = new WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.setClearColor('#8ec5ff', 1);

const scene = new Scene();
const camera = new PerspectiveCamera(50, 1, 0.1, 100);
camera.position.set(1.8, 1.25, 2.8);
camera.lookAt(0, 0, 0);

const ambient = new AmbientLight('#ffffff', 0.4);
scene.add(ambient);

const key = new DirectionalLight('#fff6e0', 2.4);
key.position.set(4, 5, 3);
scene.add(key);

const fill = new DirectionalLight('#7eb6ff', 0.7);
fill.position.set(-4, 1.5, -2);
scene.add(fill);

const cube = new Mesh(
  new BoxGeometry(1.15, 1.15, 1.15),
  new MeshStandardMaterial({
    color: '#ff7a18',
    roughness: 0.38,
    metalness: 0.12,
  }),
);
scene.add(cube);

const fps = new FpsMeter(fpsEl);

function pixelRatio(): number {
  return Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
}

function resize(): void {
  const width = window.innerWidth;
  const height = Math.max(window.innerHeight, 1);
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

// Browser zoom fires `resize`. This catches a DPR change that does not, such as
// moving the window between monitors.
function watchPixelRatio(): void {
  const media = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  media.addEventListener(
    'change',
    () => {
      resize();
      watchPixelRatio();
    },
    { once: true },
  );
}

resize();
window.addEventListener('resize', resize);
watchPixelRatio();

renderer.setAnimationLoop((time) => {
  const seconds = time / 1000;
  cube.rotation.x = seconds * 0.65;
  cube.rotation.y = seconds * 1.05;
  renderer.render(scene, camera);
  fps.frame(time);
});
