import { defineConfig } from 'vite';

// GitHub Pages project site: https://anhndse05746.github.io/Sky-dash/
export default defineConfig({
  base: '/Sky-dash/',
  build: {
    // Three's minified renderer is above Vite's default 500 kB warning.
    // CI fails on gzip via bundle-budget.json, not this warning.
    chunkSizeWarningLimit: 600,
  },
});
