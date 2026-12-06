# Sky Dash assets (P0)

Art batch for milestone `M3: art + sound + power-up`. The game loads the meshopt GLBs in `models/`. No gameplay code lives here.

- [`STYLE.md`](STYLE.md) — locked flat-shaded low-poly style (direction A), palette, budgets, pivots
- [`CREDITS.md`](CREDITS.md) — project-owned meshes and tool licences
- [`models/`](models/) — shipping GLBs (meshopt + quantised, 104.0 KB total)
- [`previews/`](previews/) — `p0-sheet.png`, `p0-nova-anims.png`, `p0-scene.png`, `p0-stats.md`
- [`tools/`](tools/) — procedural generators. `node_modules/` and `raw/` are not committed

Uncompressed debug GLBs are not committed. Regenerate them from `tools/` (writes gitignored `../glb-uncompressed/`):

```bash
cd assets/tools
npm ci
node build_assets.mjs
node optimize.mjs
node stats.mjs
node validate.mjs
```

`node make_preview.mjs` and `node nova_anims_preview.mjs` re-render `previews/`. `node gen_docs.mjs` refreshes `STYLE.md` and `previews/p0-stats.md`. Details in [STYLE.md](STYLE.md) §7.

`docs/GDD.md` (PR #7) does not name a model path, and the Vite app has no `public/` directory. These files stay under `assets/` until the gameplay PR decides how to serve them.
