# P0 asset stats

Generated from the shipped GLBs (`assets/models/`) by `assets/tools/stats.mjs`. Tris = indexed triangles in the file; draw calls = mesh primitives × node instances (one instance each). Uncompressed KB is the debug copy `optimize.mjs` writes to gitignored `assets/glb-uncompressed/` (not committed).

Every asset has one identity root node (the scene's only child) and `extras.skydash` on that node, not on the scene. Meshopt decode scale/translation is on a mesh child. Move `gltf.scene` or the identity root; never the scaled child.

| Asset                                 | Tris | Budget | Draw calls | Shipped KB (meshopt) | Uncompressed KB | Pivot / notes                                                                       |
| ------------------------------------- | ---: | -----: | ---------: | -------------------: | --------------: | ----------------------------------------------------------------------------------- |
| `assets/models/nova.glb`              |  946 |  ≤3000 |          2 |                 45.2 |           212.2 | identity root "nova"; capsule centre (soles y=-0.8, head ≈ +0.8; hair tips ≈ +0.88) |
| `assets/models/conduit_chunk.glb`     | 1492 |  ≤2000 |          2 |                 25.7 |           171.2 | identity root; quantize on child "shell"; floor centre at NEAR end; z 0..30         |
| `assets/models/beam_gate.glb`         |  276 |   ≤500 |          2 |                  9.3 |            39.4 | identity root; quantize + morph "length" on child "bar"; bar along X                |
| `assets/models/spinner_rod.glb`       |  132 |   ≤500 |          2 |                  5.2 |            13.5 | identity root; spin about Z; quantize on child "spinner"                            |
| `assets/models/seeker_drone.glb`      |  218 |   ≤500 |          2 |                  7.7 |            24.2 | identity root; faces -Z (eye toward Nova/camera); quantize on child "drone"         |
| `assets/models/coin.glb`              |   96 |   ≤100 |          1 |                  3.6 |             7.1 | identity root; quantize on child "disc"; faces ±Z; spin root about Y                |
| `assets/models/pull_field_pickup.glb` |  180 |   ≤300 |          2 |                  7.3 |              17 | identity root; clip "spin"; quantize on magnet/halo children                        |
| **Total**                             | 3340 |        |            |            **104.0** |           484.6 |                                                                                     |

Preview: `p0-sheet.png` (contact sheet), `p0-nova-anims.png` (Nova poses), `p0-scene.png` (chase-camera mock).
