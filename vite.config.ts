import { cpSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const P0_MODELS = ['nova.glb', 'conduit_chunk.glb', 'beam_gate.glb'];

/** Copy the P0 GLBs into public/ so preview and Pages serve /Sky-dash/models/. */
function shipP0Models(): Plugin {
  const copy = () => {
    const out = resolve('public/models');
    mkdirSync(out, { recursive: true });
    for (const name of P0_MODELS) {
      cpSync(resolve('assets/models', name), resolve(out, name));
    }
  };
  return {
    name: 'ship-p0-models',
    buildStart: copy,
    configureServer: copy,
  };
}

// GitHub Pages project site: https://anhndse05746.github.io/Sky-dash/
export default defineConfig({
  base: '/Sky-dash/',
  plugins: [shipP0Models()],
  build: {
    // GLTFLoader pushes the minified chunk over Vite's 500 kB warning.
    // CI fails on gzip via bundle-budget.json, not this warning.
    chunkSizeWarningLimit: 800,
  },
});
