import './style.css';
import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { tuning } from './config/tuning';
import { FpsMeter } from './fps';
import { createGame } from './game';

const MAX_PIXEL_RATIO = 2;
const VOID = '#070a12';
const FOG_NEAR = 45;
const FOG_FAR = 130;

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
renderer.setClearColor(VOID, 1);

const scene = new Scene();
scene.background = new Color(VOID);
scene.fog = new Fog(VOID, FOG_NEAR, FOG_FAR);

const camera = new PerspectiveCamera(
  tuning.cameraFov,
  1,
  tuning.cameraNear,
  tuning.cameraFar,
);

// Flat vertex colours. No shadows. Matches assets/STYLE.md §3.
const hemi = new HemisphereLight(0xa9bbe8, 0x2a3350, 2.6);
scene.add(hemi);

const key = new DirectionalLight(0xffffff, 2.6);
key.position.set(-2, 6, -4);
scene.add(key);

const fill = new DirectionalLight(0x9ecbff, 0.45);
fill.position.set(0, 3, 6);
scene.add(fill);

const game = createGame(scene, camera);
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

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const frameDt = Math.min((now - last) / 1000, tuning.maxFrameDt);
  last = now;
  game.tick(frameDt);
  renderer.render(scene, camera);
  fps.frame(now, renderer.info.render.calls);
});
