import './style.css';
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { tuning } from './config/tuning';
import { FpsMeter } from './fps';
import { createGame } from './game';

const MAX_PIXEL_RATIO = 2;
const SKY = '#8ec5ff';
const FOG_NEAR = 90;
const FOG_FAR = 165;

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
renderer.setClearColor(SKY, 1);

const scene = new Scene();
scene.background = new Color(SKY);
scene.fog = new Fog(SKY, FOG_NEAR, FOG_FAR);

const camera = new PerspectiveCamera(
  tuning.cameraFov,
  1,
  tuning.cameraNear,
  tuning.cameraFar,
);

const ambient = new AmbientLight('#ffffff', 0.62);
scene.add(ambient);

const key = new DirectionalLight('#fff6e0', 1.85);
key.position.set(6, 12, 4);
scene.add(key);

const fill = new DirectionalLight('#b7d4ff', 0.7);
fill.position.set(-6, 4, -3);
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
  fps.frame(now);
});
